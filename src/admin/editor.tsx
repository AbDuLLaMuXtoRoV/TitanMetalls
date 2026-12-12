import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { LANGS, type DocMeta, type Lang } from '../../shared/types';
import { ApiError, errorMessage, get, post, put } from './api';
import { useAuth } from './auth';
import { useUnsavedWarning } from './hooks';
import { msg, useT } from './i18n';
import { Icon } from './icons';
import { Button, cx, formatDateTime, LANG_LABELS, Modal, StatusBadge, timeAgo, useFeedback } from './ui';

export type Meta = DocMeta;
export interface Version {
  id: number;
  version: number;
  created_at: string;
  author: string | null;
  note?: string | null;
}

/**
 * Editing state for one document: load, local draft, dirty tracking, save / publish / restore.
 * `base` is the API path, e.g. "/admin/products" or "/admin/settings" (one of a kind: pass
 * `singleton`). New items use id "new". `info` is everything else the server sent with the
 * document (field definitions, choices).
 */
export function useEditor<T, I = Record<string, unknown>>({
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
  /** Human name for toasts, in English (translated here), e.g. "Product". */
  label: string;
  /** Where to go after creating (the editor route prefix, e.g. "/products"). */
  listPath?: string;
}) {
  const isNew = id === 'new';
  const url = singleton ? base : `${base}/${id}`;
  const { t } = useT();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [snap, setSnap] = useState<T | null>(isNew && blank ? blank() : null);
  const [saved, setSaved] = useState<string>(isNew && blank ? JSON.stringify(blank()) : '');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [info, setInfo] = useState<I | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'save' | 'publish' | 'restore'>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null);

  const load = useCallback(async () => {
    if (isNew) return;
    try {
      const data = await get<{ snap: T; meta: Meta; versions: Version[] } & I>(url);
      setInfo(data);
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
        const { id: newId } = await post<{ id: number | string }>(base, snap);
        setSaved(JSON.stringify(snap));
        toast('success', t('{label} created as a draft.', { label }));
        // The saved flag tells the unsaved-changes guard this redirect is ours.
        navigate(`${listPath}/${newId}`, { replace: true, state: { saved: true } });
        return true;
      }
      const res = await put<{ meta: Meta }>(url, snap);
      setSaved(JSON.stringify(snap));
      setMeta(res.meta);
      if (!quiet) toast('success', t('Draft saved. The live website is unchanged until you publish.'));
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
      toast('success', t('Published. The website is showing the new version.'));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const restore = async (version: Version) => {
    const ok = await confirm({
      title: t('Restore version {n}?', { n: version.version }),
      message: dirty
        ? t('Your unsaved edits will be replaced. The restored content becomes the draft; publish it to put it live.')
        : t('The restored content becomes the draft. Publish it to put it live.'),
      confirmLabel: t('Restore as draft'),
    });
    if (!ok) return false;
    setBusy('restore');
    try {
      const res = await post<{ snap: T; meta: Meta }>(`${url}/versions/${version.id}/restore`);
      setSnap(res.snap);
      setSaved(JSON.stringify(res.snap));
      setMeta(res.meta);
      toast('success', t('Version {n} restored as a draft.', { n: version.version }));
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const discard = async () => {
    const ok = await confirm({ title: t('Discard unsaved edits?'), message: t('The form goes back to the last saved draft.'), confirmLabel: t('Discard'), danger: true });
    if (ok) setSnap(JSON.parse(saved) as T);
  };

  return { snap, setSnap, meta, info, versions, dirty, busy, loadError, reload: load, save, publish, restore, discard, isNew, fieldError };
}

export type EditorState<T, I = Record<string, unknown>> = ReturnType<typeof useEditor<T, I>>;

/* ------------------------------------------------------------------ publish bar */

/**
 * The workflow strip at the top of every editor: status, last edit, and the actions the
 * signed-in role may take. Viewers get a read-only notice instead of buttons.
 */
export function PublishBar<T, I>({
  editor,
  previewPath,
  missing,
  writePermission = 'content.write',
  publishPermission = 'content.publish',
}: {
  editor: EditorState<T, I>;
  /** Website path to preview; omit to hide Preview. */
  previewPath?: string;
  /** Languages with required text missing — publishing is blocked server-side, explained here. */
  missing?: Lang[];
  writePermission?: 'content.write' | 'settings.write';
  publishPermission?: 'content.publish' | 'settings.write';
}) {
  const { can } = useAuth();
  const { t } = useT();
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  const { meta, dirty, busy, isNew } = editor;
  const canWrite = can(writePermission);
  const canPublish = can(publishPermission);
  const status = meta?.status ?? 'draft';
  const live = status === 'published';

  return (
    <div className="a-publishbar">
      <div className="a-publishbar__state">
        {isNew ? <span className="a-badge a-badge--draft">{t('New — not saved')}</span> : <StatusBadge status={status} changes={meta?.has_changes} />}
        {dirty && <span className="a-publishbar__dirty">{t('Unsaved edits')}</span>}
        {meta && !isNew && (
          <span className="a-publishbar__meta">
            {meta.updated_at
              ? meta.updated_by_name
                ? t('Saved {time} by {name}', { time: timeAgo(meta.updated_at), name: meta.updated_by_name })
                : t('Saved {time}', { time: timeAgo(meta.updated_at) })
              : t('Original content — not edited yet')}
          </span>
        )}
        {missing && missing.length > 0 && (
          <span className="a-publishbar__warn">
            <Icon name="alert" size={15} /> {t('Missing translation: {langs}', { langs: missing.map((l) => l.toUpperCase()).join(', ') })}
          </span>
        )}
      </div>

      <div className="a-publishbar__actions">
        {!canWrite ? (
          <span className="a-readonly">
            <Icon name="lock" size={15} /> {t('Read-only for your role')}
          </span>
        ) : (
          <>
            {!isNew && editor.versions.length > 0 && (
              <Button size="sm" variant="ghost" icon="history" onClick={() => setHistory(true)}>
                {t('History')}
              </Button>
            )}
            {dirty && !isNew && (
              <Button size="sm" variant="ghost" onClick={() => void editor.discard()}>
                {t('Discard')}
              </Button>
            )}
            {previewPath && !isNew && (
              <Button size="sm" icon="eye" onClick={() => setPreview(true)}>
                {t('Preview')}
              </Button>
            )}
            <Button size="sm" loading={busy === 'save'} disabled={!dirty && !isNew} onClick={() => void editor.save()}>
              {isNew ? t('Create draft') : t('Save draft')}
            </Button>
            {canPublish && !isNew && (
              <Button
                size="sm"
                variant="primary"
                loading={busy === 'publish'}
                disabled={!dirty && live && !meta?.has_changes}
                onClick={() => void editor.publish()}
              >
                {live && !dirty && !meta?.has_changes ? t('Published') : live ? t('Publish changes') : t('Publish')}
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
  { key: 'desktop', label: msg('Desktop'), width: 1440, icon: 'desktop' },
  { key: 'tablet', label: msg('Tablet'), width: 820, icon: 'tablet' },
  { key: 'mobile', label: msg('Mobile'), width: 390, icon: 'phone' },
] as const;

/**
 * Shows the saved draft inside the real website (same components, same CSS) at desktop,
 * tablet or mobile width. Unsaved edits are saved as a draft first so the preview matches the form.
 */
export function PreviewModal<T, I>({ open, path, onClose, editor }: { open: boolean; path: string; onClose: () => void; editor?: EditorState<T, I> }) {
  const { t } = useT();
  const [device, setDevice] = useState<(typeof DEVICES)[number]['key']>('desktop');
  const [lang, setLang] = useState<Lang>('en');
  const [ready, setReady] = useState(false);
  const [round, setRound] = useState(0);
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

  // Russian and Uzbek pages live under /ru and /uz; English has no prefix.
  const src = useMemo(() => {
    const [pathname, query] = path.split('?');
    const localized = lang === 'en' ? pathname : pathname === '/' ? `/${lang}` : `/${lang}${pathname}`;
    return `${localized}?${query ? `${query}&` : ''}preview=1`;
  }, [path, lang]);

  return (
    <Modal open={open} title={t('Preview — saved draft')} onClose={onClose} size="full">
      <div className="a-preview">
        <div className="a-preview__bar">
          <div className="a-seg" role="group" aria-label={t('Device')}>
            {DEVICES.map((d) => (
              <button key={d.key} type="button" aria-pressed={device === d.key} onClick={() => setDevice(d.key)}>
                <Icon name={d.icon} size={16} /> {t(d.label)}
              </button>
            ))}
          </div>
          <div className="a-seg" role="group" aria-label={t('Language')}>
            {LANGS.map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} title={LANG_LABELS[l]}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" icon="refresh" onClick={() => setRound((n) => n + 1)}>
            {t('Refresh')}
          </Button>
          <a className="a-btn a-btn--ghost a-btn--sm" href={src} target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={16} />
            <span>{t('Open in new tab')}</span>
          </a>
        </div>
        <div className="a-preview__stage" ref={stage}>
          {!ready ? (
            <div className="a-preview__wait">
              <span className="a-spinner" /> {t('Saving draft…')}
            </div>
          ) : (
            <div className={cx('a-preview__device', `is-${device}`)} style={{ width: width * scale, height: `calc(100% - 8px)` }}>
              <iframe
                key={round}
                title={t('Preview at {width}px', { width })}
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

function HistoryModal<T, I>({ open, onClose, editor }: { open: boolean; onClose: () => void; editor: EditorState<T, I> }) {
  const { t } = useT();
  const live = editor.meta?.published_version_id;
  return (
    <Modal open={open} title={t('Published versions')} onClose={onClose}>
      <p className="a-muted">{t('Every publish is kept. Restoring a version loads it as a draft; nothing changes on the website until you publish.')}</p>
      <ol className="a-versions">
        {editor.versions.map((v) => (
          <li key={v.id}>
            <div>
              <strong>{t('Version {n}', { n: v.version })}</strong>
              {v.id === live && <span className="a-badge a-badge--published">{t('Live')}</span>}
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
              {t('Restore')}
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
