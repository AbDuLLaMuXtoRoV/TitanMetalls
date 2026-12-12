import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from 'react';
import type { Lang, MediaRef } from '../../shared/types';
import { errorMessage, get, upload } from './api';
import { useAuth } from './auth';
import { tr, useT } from './i18n';
import { Icon } from './icons';
import { Button, cx, Empty, Modal, Skeleton, useFeedback } from './ui';

export interface MediaItem {
  id: number;
  filename: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  created_at: string;
  updated_at: string;
  source_url: string | null;
  alt: Record<Lang, string>;
  ref: MediaRef | null;
}

/* ------------------------------------------------------------------ shared media list */

let items = null as MediaItem[] | null;
let loading = null as Promise<void> | null;
/** The load error itself (not its text), so the message follows the admin language. */
let failed = null as { error: unknown } | null;
const subscribers = new Set<() => void>();
const notify = () => subscribers.forEach((fn) => fn());

export function reloadMedia(): Promise<void> {
  loading = get<{ items: MediaItem[] }>('/admin/media')
    .then((d) => {
      items = d.items;
      failed = null;
    })
    .catch((e) => {
      failed = { error: e };
    })
    .finally(() => {
      loading = null;
      notify();
    });
  return loading;
}

let snapshot: { items: MediaItem[] | null; failed: { error: unknown } | null } = { items, failed };
function getSnapshot() {
  if (snapshot.items !== items || snapshot.failed !== failed) snapshot = { items, failed };
  return snapshot;
}

/** The media library, shared by every picker and the Media page (fetched once, refreshed after changes). */
export function useMediaLibrary() {
  // Re-renders on a language switch, so the error text below is translated again.
  useT();
  const state = useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    getSnapshot,
  );
  useEffect(() => {
    if (!items && !loading) void reloadMedia();
  }, []);
  return { items: state.items, error: state.failed ? errorMessage(state.failed.error) : null, reload: reloadMedia };
}

export function thumbOf(item: MediaItem | undefined | null): string | null {
  if (!item?.ref) return null;
  return item.ref.srcSet.split(', ')[0]?.split(' ')[0] ?? item.ref.src;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ------------------------------------------------------------------ upload */

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';

/** Uploads files; returns the ids created. Errors for individual files are reported as toasts. */
export async function uploadFiles(files: File[], toast: (k: 'success' | 'error', t: string) => void): Promise<number[]> {
  if (!files.length) return [];
  const form = new FormData();
  files.forEach((f) => form.append('file', f));
  try {
    const res = await upload<{ created: number[]; failed: { name: string; error: string }[] }>('/admin/media', form);
    res.failed.forEach((f) => toast('error', `${f.name}: ${tr(f.error)}`));
    if (res.created.length) toast('success', tr('{n} {n|image|images} uploaded.', { n: res.created.length }));
    await reloadMedia();
    return res.created;
  } catch (error) {
    const data = (error as { data?: { failed?: { name: string; error: string }[] } }).data;
    if (data?.failed?.length) data.failed.forEach((f) => toast('error', `${f.name}: ${tr(f.error)}`));
    else toast('error', errorMessage(error));
    return [];
  }
}

export function DropZone({ onFiles, busy, compact }: { onFiles: (files: File[]) => void; busy?: boolean; compact?: boolean }) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  // One sentence with the “choose files” button inside it, wherever the language puts it.
  const [beforeLink, afterLink = ''] = t('Drag images here, or {link}').split('{link}');
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (files.length) onFiles(files);
  };
  return (
    <div
      className={cx('a-drop', over && 'is-over', compact && 'a-drop--compact')}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      {busy ? <span className="a-spinner" /> : <Icon name="upload" size={22} />}
      <p>
        {busy ? (
          t('Uploading and generating sizes…')
        ) : (
          <>
            {beforeLink}
            <button type="button" className="a-link" onClick={() => input.current?.click()}>
              {t('choose files')}
            </button>
            {afterLink}
          </>
        )}
      </p>
      {!compact && <small>{t('JPEG, PNG, WebP or AVIF · up to 15 MB · at least 200 × 200 px. Web sizes are generated automatically.')}</small>}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ picker */

export function MediaPicker({
  open,
  onClose,
  onPick,
  multiple,
  selected = [],
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ids: number[]) => void;
  multiple?: boolean;
  selected?: number[];
}) {
  const { t } = useT();
  const { items: library, error, reload } = useMediaLibrary();
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setChosen([]);
      setQ('');
    }
  }, [open]);

  const list = (library ?? []).filter((m) => !q || `${m.filename} ${m.alt.en}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: number) => {
    if (!multiple) {
      onPick([id]);
      onClose();
      return;
    }
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={multiple ? t('Choose images') : t('Choose an image')}
      size="lg"
      footer={
        multiple ? (
          <>
            <Button onClick={onClose}>{t('Cancel')}</Button>
            <Button
              variant="primary"
              disabled={!chosen.length}
              onClick={() => {
                onPick(chosen);
                onClose();
              }}
            >
              {chosen.length ? t('Add {n} {n|image|images}', { n: chosen.length }) : t('Add images')}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="a-picker">
        <div className="a-picker__tools">
          <input className="a-input" type="search" placeholder={t('Search by file name or alt text')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {can('media.write') && (
          <DropZone
            compact
            busy={busy}
            onFiles={async (files) => {
              setBusy(true);
              const ids = await uploadFiles(files, toast);
              setBusy(false);
              if (ids.length && !multiple) {
                onPick([ids[0]]);
                onClose();
              } else if (ids.length) setChosen((c) => [...c, ...ids]);
            }}
          />
        )}
        {error ? (
          <p className="a-error-text">
            {error}{' '}
            <button type="button" className="a-link" onClick={() => void reload()}>
              {t('Retry')}
            </button>
          </p>
        ) : !library ? (
          <Skeleton rows={4} />
        ) : list.length === 0 ? (
          <Empty icon="media" title={q ? t('No images match your search') : t('The library is empty')} text={q ? undefined : t('Upload an image to use it here.')} />
        ) : (
          <ul className="a-picker__grid">
            {list.map((m) => {
              const isChosen = chosen.includes(m.id);
              const inUse = selected.includes(m.id);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className={cx('a-picker__item', isChosen && 'is-chosen', inUse && 'is-used')}
                    aria-pressed={multiple ? isChosen : undefined}
                    onClick={() => toggle(m.id)}
                    title={m.filename}
                  >
                    {thumbOf(m) && <img src={thumbOf(m)!} alt="" loading="lazy" />}
                    <span className="a-picker__name">{m.alt.en || m.filename}</span>
                    {isChosen && (
                      <span className="a-picker__check">
                        <Icon name="check" size={14} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ fields */

function useMediaMap() {
  const { items: library } = useMediaLibrary();
  return new Map((library ?? []).map((m) => [m.id, m]));
}

/** A single image slot (product photo, logo, hero background…). */
export function ImageField({
  label,
  hint,
  value,
  onChange,
  disabled,
  original,
}: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (id: number | null) => void;
  disabled?: boolean;
  /** Address of the built-in photograph used while nothing is chosen. */
  original?: string | null;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const map = useMediaMap();
  const item = value ? map.get(value) : undefined;
  return (
    <div className="a-field">
      <div className="a-field__top">
        <span className="a-field__label">{label}</span>
      </div>
      <div className="a-imagefield">
        <div className="a-imagefield__thumb">
          {item && thumbOf(item) ? <img src={thumbOf(item)!} alt="" /> : !value && original ? <img src={original} alt="" /> : <Icon name="media" size={24} />}
        </div>
        <div className="a-imagefield__info">
          {value && !item && map.size > 0 ? (
            <p className="a-error-text">{t('This image was deleted from the library.')}</p>
          ) : (
            <p>{item ? item.alt.en || item.filename : original ? t('Original photograph') : t('No image selected')}</p>
          )}
          {item && (
            <small className="a-muted">
              {item.width} × {item.height}
            </small>
          )}
          {!disabled && (
            <div className="a-row">
              <Button size="sm" onClick={() => setOpen(true)}>
                {value ? t('Change') : original ? t('Replace') : t('Choose image')}
              </Button>
              {value && (
                <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
                  {original ? t('Use original') : t('Remove')}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      {hint && <p className="a-field__hint">{hint}</p>}
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={([id]) => onChange(id)} selected={value ? [value] : []} />
    </div>
  );
}

/** An ordered set of images (gallery, section photographs). */
export function ImagesField({
  label,
  hint,
  value,
  onChange,
  max = 12,
  disabled,
}: {
  label: string;
  hint?: string;
  value: number[];
  onChange: (ids: number[]) => void;
  max?: number;
  disabled?: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const map = useMediaMap();
  const move =(from: number, to: number) => {
    const next = [...value];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  return (
    <div className="a-field">
      <div className="a-field__top">
        <span className="a-field__label">{label}</span>
        <span className="a-field__count">
          {value.length}/{max}
        </span>
      </div>
      {value.length > 0 && (
        <ul className="a-images">
          {value.map((id, i) => {
            const item = map.get(id);
            return (
              <li key={`${id}-${i}`} className="a-images__item">
                {item && thumbOf(item) ? <img src={thumbOf(item)!} alt={item.alt.en} /> : <span className="a-images__missing">{t('Missing')}</span>}
                {!disabled && (
                  <div className="a-images__tools">
                    <button type="button" aria-label={t('Move earlier')} disabled={i === 0} onClick={() => move(i, i - 1)}>
                      <Icon name="back" size={14} />
                    </button>
                    <button type="button" aria-label={t('Move later')} disabled={i === value.length - 1} onClick={() => move(i, i + 1)}>
                      <Icon name="chevron" size={14} />
                    </button>
                    <button type="button" aria-label={t('Remove image')} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!disabled && value.length < max && (
        <Button size="sm" icon="plus" onClick={() => setOpen(true)}>
          {t('Add images')}
        </Button>
      )}
      {hint && <p className="a-field__hint">{hint}</p>}
      <MediaPicker
        open={open}
        multiple
        onClose={() => setOpen(false)}
        selected={value}
        onPick={(ids) => onChange([...value, ...ids].slice(0, max))}
      />
    </div>
  );
}
