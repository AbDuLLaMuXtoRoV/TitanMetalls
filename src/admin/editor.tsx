import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { LANGS, type Lang } from '../../shared/types';
import { ApiError, errorMessage, get, post, put } from './api';
import { useAuth } from './auth';
import { useUnsavedWarning } from './hooks';
import { Icon } from './icons';
import { Button, cx, formatDateTime, LANG_LABELS, Modal, StatusBadge, timeAgo, useFeedback } from './ui';

export interface Meta {
  status?: string;
  has_changes: number;
  updated_at: string;
  updated_by_name: string | null;
  published_version_id: number | null;
}
export interface Version {
  id: number;
  version: number;
  created_at: string;
  author: string | null;
  note?: string | null;
}

/**
 * Editing state for one entity: load, local draft, dirty tracking, save / publish /
 * unpublish / archive / restore. `base` is the API path, e.g. "/admin/products" or
 * "/admin/settings" (singletons, pass `singleton`). New items use id "new".
 */
export function useEditor<T>({
  base,
  id,
  singleton,
  blank,
  label,
  listPath,
}: {
  base: string;
  id?: string;
  singleton?: boolean;
  blank?: () => T;
  /** Human name for toasts, e.g. "Product". */
  label: string;
  /** Where to go after creating (the editor route prefix, e.g. "/products"). */
  listPath?: string;
}) {
  const isNew = id === 'new';
  const url = singleton ? base : `${base}/${id}`;
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [snap, setSnap] = useState<T | null>(isNew && blank ? blank() : null);
  const [saved, setSaved] = useState<string>(isNew && blank ? JSON.stringify(blank()) : '');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'save' | 'publish' | 'status' | 'restore'>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null);

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      const data = await get<{ snap: T; meta: Meta; versions: Version[] }>(url);
      setSnap(data.snap);
      setSaved(JSON.stringify(data.snap));
      setMeta(data.meta);
      setVersions(data.versions);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [url, isNew]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = !!snap && JSON.stringify(snap) !== saved;
  useUnsavedWarning(dirty, confirm);

  const fail = (error: unknown) => {
    const message = errorMessage(error);
    setFieldError({ field: error instanceof ApiError ? error.field : undefined, message });
    toast('error', message);
  };

  /** Saves the draft. Returns false when validation failed. */
  const save = async (quiet = false): Promise<boolean> => {
    if (!snap) return false;
    setBusy('save');
    setFieldError(null);
    try {
      if (isNew) {
        const { id: newId } = await post<{ id: number }>(base, snap);
        setSaved(JSON.stringify(snap));
        toast('success', `${label} created as a draft.`);
        // The saved flag tells the unsaved-changes guard this redirect is ours.
        navigate(`${listPath}/${newId}`, { replace: true, state: { saved: true } });
        return true;
      }
      const res = await put<{ meta: Meta }>(url, snap);
      setSaved(JSON.stringify(snap));
      setMeta(res.meta);
      if (!quiet) toast('success', 'Draft saved. The live website is unchanged until you publish.');
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    if (dirty && !(await save(true))) return;
    setBusy('publish');
    try {
      const res = await post<{ meta: Meta; versions: Version[] }>(`${url}/publish`);
      setMeta(res.meta);
      setVersions(res.versions);
      toast('success', 'Published. The website is showing the new version.');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const changeStatus = async (action: 'unpublish' | 'archive') => {
    const ok = await confirm(
      action === 'unpublish'
        ? {
            title: `Unpublish this ${label.toLowerCase()}?`,
            message: 'It disappears from the website straight away. Its content is kept as a draft and can be published again.',
            confirmLabel: 'Unpublish',
            danger: true,
          }
        : {
            title: `Archive this ${label.toLowerCase()}?`,
            message: 'Archived items are removed from the website and hidden from everyday lists. You can publish them again later.',
            confirmLabel: 'Archive',
            danger: true,
          },
    );
    if (!ok) return;
    setBusy('status');
    try {
      const res = await post<{ meta: Meta }>(`${url}/${action}`);
      setMeta(res.meta);
      toast('success', action === 'unpublish' ? 'Unpublished — now a draft.' : 'Archived.');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const restore = async (version: Version) => {
    const ok = await confirm({
      title: `Restore version ${version.version}?`,
      message: dirty
        ? 'Your unsaved edits will be replaced. The restored content becomes the draft; publish it to put it live.'
        : 'The restored content becomes the draft. Publish it to put it live.',
      confirmLabel: 'Restore as draft',
    });
    if (!ok) return false;
    setBusy('restore');
    try {
      const res = await post<{ snap: T; meta: Meta }>(`${url}/versions/${version.id}/restore`);
      setSnap(res.snap);
      setSaved(JSON.stringify(res.snap));
      setMeta(res.meta);
      toast('success', `Version ${version.version} restored as a draft.`);
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const discard = async () => {
    const ok = await confirm({ title: 'Discard unsaved edits?', message: 'The form goes back to the last saved draft.', confirmLabel: 'Discard', danger: true });
    if (ok) setSnap(JSON.parse(saved) as T);
  };

  return { snap, setSnap, meta, versions, dirty, busy, loadError, reload: load, save, publish, changeStatus, restore, discard, isNew, fieldError };
}

export type EditorState<T> = ReturnType<typeof useEditor<T>>;

/* ------------------------------------------------------------------ publish bar */

/**
 * The workflow strip at the top of every editor: status, last edit, and the actions the
 * signed-in role may take. Viewers get a read-only notice instead of buttons.
 */
export function PublishBar<T>({
  editor,
  previewPath,
  canUnpublish = true,
  missing,
  writePermission = 'content.write',
  publishPermission = 'content.publish',
  singleton,
}: {
  editor: EditorState<T>;
  /** Website path to preview; omit to hide Preview. */
  previewPath?: string;
  canUnpublish?: boolean;
  /** Languages with required text missing — publishing is blocked server-side, explained here. */
  missing?: Lang[];
  writePermission?: 'content.write' | 'settings.write';
  publishPermission?: 'content.publish' | 'settings.write';
  singleton?: boolean;
}) {
  const { can } = useAuth();
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  const { meta, dirty, busy, isNew } = editor;
  const canWrite = can(writePermission);
  const canPublish = can(publishPermission);
  const status = singleton ? (meta?.published_version_id ? 'published' : 'draft') : (meta?.status ?? 'draft');
  const live = status === 'published';

  return (
    <div className="a-publishbar">
      <div className="a-publishbar__state">
        {isNew ? <span className="a-badge a-badge--draft">New — not saved</span> : <StatusBadge status={status} changes={meta?.has_changes} />}
        {dirty && <span className="a-publishbar__dirty">Unsaved edits</span>}
        {meta && !isNew && (
          <span className="a-publishbar__meta">
            Saved {timeAgo(meta.updated_at)}
            {meta.updated_by_name && ` by ${meta.updated_by_name}`}
          </span>
        )}
        {missing && missing.length > 0 && (
          <span className="a-publishbar__warn">
            <Icon name="alert" size={15} /> Missing translation: {missing.map((l) => l.toUpperCase()).join(', ')}
          </span>
        )}
      </div>

      <div className="a-publishbar__actions">
        {!canWrite ? (
          <span className="a-readonly">
            <Icon name="lock" size={15} /> Read-only for your role
          </span>
        ) : (
          <>
            {!isNew && editor.versions.length > 0 && (
              <Button size="sm" variant="ghost" icon="history" onClick={() => setHistory(true)}>
                History
              </Button>
            )}
            {dirty && !isNew && (
              <Button size="sm" variant="ghost" onClick={() => void editor.discard()}>
                Discard
              </Button>
            )}
            {previewPath && !isNew && (
              <Button size="sm" icon="eye" onClick={() => setPreview(true)}>
                Preview
              </Button>
            )}
            {canPublish && !isNew && !singleton && live && canUnpublish && (
              <Button size="sm" variant="ghost" loading={busy === 'status'} onClick={() => void editor.changeStatus('unpublish')}>
                Unpublish
              </Button>
            )}
            {canPublish && !isNew && !singleton && status !== 'archived' && canUnpublish && (
              <Button size="sm" variant="ghost" icon="archive" loading={busy === 'status'} onClick={() => void editor.changeStatus('archive')}>
                Archive
              </Button>
            )}
            <Button size="sm" loading={busy === 'save'} disabled={!dirty && !isNew} onClick={() => void editor.save()}>
              {isNew ? 'Create draft' : 'Save draft'}
            </Button>
            {canPublish && !isNew && (
              <Button
                size="sm"
                variant="primary"
                loading={busy === 'publish'}
                disabled={!dirty && live && !meta?.has_changes}
                onClick={() => void editor.publish()}
              >
                {live && !dirty && !meta?.has_changes ? 'Published' : live ? 'Publish changes' : 'Publish'}
              </Button>
            )}
          </>
        )}
      </div>

      {previewPath && <PreviewModal open={preview} path={previewPath} onClose={() => setPreview(false)} editor={editor} />}
      <HistoryModal open={history} onClose={() => setHistory(false)} editor={editor} />
    </div>
  );
}

/* ------------------------------------------------------------------ preview */

const DEVICES = [
  { key: 'desktop', label: 'Desktop', width: 1440, icon: 'desktop' },
  { key: 'tablet', label: 'Tablet', width: 820, icon: 'tablet' },
  { key: 'mobile', label: 'Mobile', width: 390, icon: 'phone' },
] as const;

/**
 * Shows the saved draft inside the real website (same components, same CSS) at desktop,
 * tablet or mobile width. Unsaved edits are saved as a draft first so the preview matches the form.
 */
export function PreviewModal<T>({ open, path, onClose, editor }: { open: boolean; path: string; onClose: () => void; editor?: EditorState<T> }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]['key']>('desktop');
  const [lang, setLang] = useState<Lang>('en');
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const width = DEVICES.find((d) => d.key === device)!.width;

  // Save pending edits first so the preview shows exactly what is in the form.
  useEffect(() => {
    if (!open) {
      setReady(false);
      return;
    }
    if (editor?.dirty) {
      void editor.save(true).then((ok) => setReady(ok));
    } else setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = stage.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, (el.clientWidth - 32) / width));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, width, ready]);

  const src = useMemo(() => `${path}${path.includes('?') ? '&' : '?'}preview=1&lang=${lang}`, [path, lang]);

  return (
    <Modal open={open} title="Preview — saved draft" onClose={onClose} size="full">
      <div className="a-preview">
        <div className="a-preview__bar">
          <div className="a-seg" role="group" aria-label="Device">
            {DEVICES.map((d) => (
              <button key={d.key} type="button" aria-pressed={device === d.key} onClick={() => setDevice(d.key)}>
                <Icon name={d.icon} size={16} /> {d.label}
              </button>
            ))}
          </div>
          <div className="a-seg" role="group" aria-label="Language">
            {LANGS.map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} title={LANG_LABELS[l]}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon="refresh" onClick={() => frame.current?.contentWindow?.postMessage('titan:refresh-preview', window.location.origin)}>
            Refresh
          </Button>
          <a className="a-btn a-btn--ghost a-btn--sm" href={src} target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={16} />
            <span>Open in new tab</span>
          </a>
        </div>
        <div className="a-preview__stage" ref={stage}>
          {!ready ? (
            <div className="a-preview__wait">
              <span className="a-spinner" /> Saving draft…
            </div>
          ) : (
            <div className={cx('a-preview__device', `is-${device}`)} style={{ width: width * scale, height: `calc(100% - 8px)` }}>
              <iframe
                ref={frame}
                title={`Preview at ${width}px`}
                src={src}
                style={{ width, height: `${100 / scale}%`, transform: `scale(${scale})` }}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ history */

function HistoryModal<T>({ open, onClose, editor }: { open: boolean; onClose: () => void; editor: EditorState<T> }) {
  const live = editor.meta?.published_version_id;
  return (
    <Modal open={open} title="Published versions" onClose={onClose}>
      <p className="a-muted">Every publish is kept. Restoring a version loads it as a draft; nothing changes on the website until you publish.</p>
      <ol className="a-versions">
        {editor.versions.map((v) => (
          <li key={v.id}>
            <div>
              <strong>Version {v.version}</strong>
              {v.id === live && <span className="a-badge a-badge--published">Live</span>}
              <span className="a-muted">
                {formatDateTime(v.created_at)}
                {v.author && ` · ${v.author}`}
              </span>
            </div>
            <Button
              size="sm"
              loading={editor.busy === 'restore'}
              onClick={() => void editor.restore(v).then((ok) => ok && onClose())}
            >
              Restore
            </Button>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

/* ------------------------------------------------------------------ editor layout */

export function EditorLayout({ main, side }: { main: ReactNode; side?: ReactNode }) {
  return (
    <div className={cx('a-editor', side ? 'has-side' : undefined)}>
      <div className="a-editor__main">{main}</div>
      {side && <aside className="a-editor__side">{side}</aside>}
    </div>
  );
}

/** Which languages are missing any of the required translated fields. */
export function missingLangs<T>(tr: Record<Lang, T>, required: (keyof T)[]): Lang[] {
  return LANGS.filter((lang) => required.some((key) => !String(tr[lang][key] ?? '').trim()));
}
