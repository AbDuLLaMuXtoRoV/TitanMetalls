import { useEffect, useRef, useState } from 'react';
import { LANGS, type Lang } from '../../../shared/types';
import { ApiError, del, errorMessage, get, put, upload } from '../api';
import { useAuth } from '../auth';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ACCEPT, DropZone, formatBytes, reloadMedia, thumbOf, uploadFiles, useMediaLibrary, type MediaItem } from '../media';
import { Button, Empty, formatDateTime, LANG_LABELS, LoadError, Modal, PageHeader, Skeleton, TextField, useFeedback } from '../ui';

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

type Use = { type: string; label: string; where: 'draft' | 'published' };

export default function Media() {
  const { t } = useT();
  const { items, error, reload } = useMediaLibrary();
  const { can } = useAuth();
  const { toast } = useFeedback();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'' | 'noalt'>('');
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const list = (items ?? []).filter((m) => {
    if (filter === 'noalt' && m.alt.en) return false;
    return !q || `${m.filename} ${m.alt.en} ${m.alt.ru} ${m.alt.uz}`.toLowerCase().includes(q.toLowerCase());
  });
  const open = items?.find((m) => m.id === openId) ?? null;
  const missingAlt = (items ?? []).filter((m) => !m.alt.en).length;

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title={t('Media library')}
        description={t('Every image used on the website. Web-optimised sizes are generated on upload; replacing a file updates it everywhere it is used.')}
      />

      {can('media.write') && (
        <div style={{ marginBottom: '1rem' }}>
          <DropZone
            busy={busy}
            onFiles={async (files) => {
              setBusy(true);
              await uploadFiles(files, toast);
              setBusy(false);
            }}
          />
        </div>
      )}

      <div className="a-toolbar">
        <input className="a-input" type="search" placeholder={t('Search by file name or alt text')} aria-label={t('Search images')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="a-input a-select" aria-label={t('Filter')} value={filter} onChange={(e) => setFilter(e.target.value as '' | 'noalt')}>
          <option value="">{t('All images')}</option>
          <option value="noalt">{t('Missing alt text ({n})', { n: missingAlt })}</option>
        </select>
        {items && (
          <span className="a-toolbar__count">
            {t('{n} of {total}', { n: list.length, total: items.length })}
          </span>
        )}
      </div>

      {error && !items ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : !items ? (
        <div className="a-panel">
          <div className="a-panel__body">
            <Skeleton rows={6} />
          </div>
        </div>
      ) : list.length === 0 ? (
        <div className="a-panel">
          <Empty
            icon="media"
            title={items.length ? t('No images match') : t('No images yet')}
            text={items.length ? t('Try another search or filter.') : t('Upload photographs to use them on products, pages and articles.')}
          />
        </div>
      ) : (
        <ul className="a-mediagrid">
          {list.map((m) => (
            <li key={m.id}>
              <button type="button" className="a-mediacard" aria-pressed={openId === m.id} onClick={() => setOpenId(m.id)}>
                {thumbOf(m) ? <img src={thumbOf(m)!} alt={m.alt.en} loading="lazy" /> : <span className="a-thumb" />}
                <span className="a-mediacard__meta">
                  <b title={m.filename}>{m.filename}</b>
                  <small>
                    {m.width} × {m.height} · {formatBytes(m.bytes)}
                  </small>
                  {!m.alt.en && <small className="a-mediacard__noalt">{t('No alt text')}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <MediaDetail item={open} onClose={() => setOpenId(null)} />
    </div>
  );
}

function MediaDetail({ item, onClose }: { item: MediaItem | null; onClose: () => void }) {
  const { t } = useT();
  const { can, user } = useAuth();
  const { toast, confirm } = useFeedback();
  const [alt, setAlt] = useState<Record<Lang, string>>({ en: '', ru: '', uz: '' });
  const [uses, setUses] = useState<Use[] | null>(null);
  const [busy, setBusy] = useState<null | 'alt' | 'replace' | 'delete'>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const writable = can('media.write');

  useEffect(() => {
    if (!item) return;
    setAlt({ ...item.alt });
    setUses(null);
    const ctrl = new AbortController();
    get<{ uses: Use[] }>(`/admin/media/${item.id}/usage`, ctrl.signal)
      .then((d) => setUses(d.uses))
      .catch(() => setUses([]));
    return () => ctrl.abort();
    // Reload only when another image is opened, not when the list refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item) return <Modal open={false} title="" onClose={onClose}>{null}</Modal>;

  const altChanged = LANGS.some((l) => alt[l] !== item.alt[l]);
  const sizes = (item.ref?.srcSet ?? '')
    .split(', ')
    .filter(Boolean)
    .map((part) => part.split(' ')[1]);

  const saveAlt = async () => {
    setBusy('alt');
    try {
      await put(`/admin/media/${item.id}`, { alt });
      await reloadMedia();
      toast('success', t('Alt text saved. It is used on the website straight away.'));
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const replace = async (file: File) => {
    const ok = await confirm({
      title: t('Replace this image?'),
      message: t('The new file is used everywhere this image appears, including on the live website. The old file is removed.'),
      confirmLabel: t('Replace image'),
    });
    if (!ok) return;
    setBusy('replace');
    const form = new FormData();
    form.append('file', file);
    try {
      await upload(`/admin/media/${item.id}/replace`, form);
      await reloadMedia();
      toast('success', t('Image replaced.'));
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (uses && uses.length) return;
    const ok = await confirm({
      title: t('Delete this image?'),
      message: t('It is not used anywhere. The file and all its generated sizes are deleted permanently.'),
      confirmLabel: t('Delete image'),
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    try {
      await del(`/admin/media/${item.id}`);
      await reloadMedia();
      toast('success', t('Image deleted.'));
      onClose();
    } catch (e) {
      if (e instanceof ApiError && Array.isArray(e.data.uses)) setUses(e.data.uses as Use[]);
      toast('error', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open
      size="lg"
      title={item.filename}
      onClose={onClose}
      footer={
        writable ? (
          <>
            <Button variant="danger" icon="trash" loading={busy === 'delete'} disabled={!uses || uses.length > 0} onClick={() => void remove()} title={uses?.length ? t('In use — remove it from those places first') : undefined} style={{ marginRight: 'auto' }}>
              {t('Delete')}
            </Button>
            <Button icon="upload" loading={busy === 'replace'} onClick={() => fileInput.current?.click()}>
              {t('Replace file')}
            </Button>
            <Button variant="primary" loading={busy === 'alt'} disabled={!altChanged} onClick={() => void saveAlt()}>
              {t('Save alt text')}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="a-mediadetail a-grid a-grid--2">
        <div className="a-stack">
          {item.ref && <img src={item.ref.src} srcSet={item.ref.srcSet} sizes="420px" alt={item.alt.en} />}
          <dl>
            <dt>{t('Original')}</dt>
            <dd>
              {item.width} × {item.height} · {formatBytes(item.bytes)} · {item.mime.replace('image/', '').toUpperCase()}
            </dd>
            <dt>{t('Web sizes')}</dt>
            <dd className="a-num">{sizes.length ? sizes.join(', ') : '—'}</dd>
            <dt>{t('Uploaded')}</dt>
            <dd>{formatDateTime(item.created_at)}</dd>
            {item.updated_at !== item.created_at && (
              <>
                <dt>{t('Updated')}</dt>
                <dd>{formatDateTime(item.updated_at)}</dd>
              </>
            )}
            {item.source_url && (
              <>
                <dt>{t('Source')}</dt>
                <dd>
                  <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="a-link">
                    {hostOf(item.source_url)}
                  </a>
                </dd>
              </>
            )}
          </dl>
        </div>
        <div className="a-stack">
          <p className="a-field__hint">{t('Alt text describes the image for screen readers and search engines. Leave it empty only for decorative images.')}</p>
          {LANGS.map((l) => (
            <TextField
              key={l}
              label={t('Alt text — {language}', { language: LANG_LABELS[l] })}
              value={alt[l]}
              maxLength={300}
              readOnly={!writable}
              onChange={(e) => {
                const v = e.target.value;
                setAlt((a) => ({ ...a, [l]: v }));
              }}
            />
          ))}
          <div>
            <p className="a-field__label" style={{ marginBottom: '0.4rem' }}>
              {t('Where it is used')}
            </p>
            {uses === null ? (
              <p className="a-muted">{t('Checking…')}</p>
            ) : uses.length === 0 ? (
              <p className="a-muted">{t('Not used anywhere — safe to delete.')}</p>
            ) : (
              <ul className="a-uses">
                {uses.map((u, i) => (
                  <li key={i}>
                    <span>
                      {t(u.type)}
                      {/* A photograph slot is named by the interface; a product by its own (user-entered) name. */}
                      {u.label && ` · ${u.type === 'Photograph' ? t(u.label) : u.label}`}
                    </span>
                    <span className={`a-badge a-badge--${u.where === 'published' ? 'published' : 'draft'}`}>{u.where === 'published' ? t('Live') : t('Draft')}</span>
                  </li>
                ))}
              </ul>
            )}
            {uses && uses.length > 0 && writable && (
              <p className="a-notice" style={{ marginTop: '0.6rem' }}>
                <Icon name="lock" size={15} /> {t('Images in use cannot be deleted. Replace the file, or remove it from these places first.')}
              </p>
            )}
          </div>
          {!writable && user && <p className="a-readonly"><Icon name="lock" size={15} /> {t('Read-only for your role')}</p>}
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void replace(file);
        }}
      />
    </Modal>
  );
}
