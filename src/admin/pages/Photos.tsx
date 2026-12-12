import { useState } from 'react';
import { type Lang, type PhotoSlot, type PhotosSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { MediaPicker, thumbOf, useMediaLibrary } from '../media';
import { Button, LangTabs, LoadError, PageHeader, Skeleton, TextArea } from '../ui';

/**
 * The photographs placed in fixed spots of the website (page headers, the stock section, the
 * industry tiles). Each can be replaced with an image from the media library; product photographs
 * are changed on the product itself.
 */
export default function Photos() {
  const { t } = useT();
  const { can } = useAuth();
  const editor = useEditor<PhotosSnap, { slots: PhotoSlot[] }>({ base: '/admin/photos', singleton: true, label: t('Photographs') });
  const { items: library } = useMediaLibrary();
  const [lang, setLang] = useState<Lang>('en');
  const [picking, setPicking] = useState<string | null>(null);
  const { snap, setSnap, loadError, fieldError } = editor;
  const readOnly = !can('content.write');

  if (loadError) {
    return (
      <div className="a-page">
        <LoadError message={loadError} onRetry={() => void editor.reload()} />
      </div>
    );
  }
  if (!snap || !editor.info) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }

  const slots = editor.info.slots;
  const media = new Map((library ?? []).map((m) => [m.id, m]));
  const replaced = slots.filter((s) => snap.images[s.key]).length;

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title={t('Site photographs')}
        description={t('The photographs in fixed places of the website. Replace one with an image from the media library, or go back to the original at any time. Product photographs are changed under Products.')}
        actions={<LangTabs value={lang} onChange={setLang} />}
      />
      <PublishBar editor={editor} previewPath="/" />

      {fieldError && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }} role="alert">
          <Icon name="alert" size={16} /> {t(fieldError.message)}
        </p>
      )}

      <p className="a-muted" style={{ margin: '0 0 1rem' }}>
        {replaced === 0
          ? t('{n} {n|photograph|photographs} · all original', { n: slots.length })
          : t('{n} {n|photograph|photographs} · {replaced} replaced', { n: slots.length, replaced })}
      </p>

      <ul className="a-slots">
        {slots.map((slot) => {
          const id = snap.images[slot.key];
          const item = id ? media.get(id) : undefined;
          const missing = !!id && !item && library !== null;
          const src = item ? thumbOf(item) : id ? null : slot.original.src;
          const path = `images.${slot.key}`;
          return (
            <li key={slot.key} className="a-slot">
              <div className="a-slot__image">
                {src ? <img src={src} alt="" loading="lazy" /> : <Icon name="media" size={28} />}
                {id ? <span className="a-badge a-badge--changes">{t('Replaced')}</span> : null}
              </div>
              <div className="a-slot__body">
                <h3>{t(slot.label)}</h3>
                {missing ? (
                  <p className="a-error-text">{t('The chosen image was deleted from the library. Choose another one or use the original.')}</p>
                ) : (
                  <p className="a-muted">
                    {item ? `${item.filename} · ${item.width} × ${item.height}` : `${t('Original photograph')} · ${slot.original.width} × ${slot.original.height}`}
                  </p>
                )}
                {!readOnly && (
                  <div className="a-row">
                    <Button size="sm" onClick={() => setPicking(slot.key)}>
                      {id ? t('Change') : t('Replace')}
                    </Button>
                    {id ? (
                      <Button size="sm" variant="ghost" onClick={() => setSnap(produce(snap, (d) => void (d.images[slot.key] = null)))}>
                        {t('Use original')}
                      </Button>
                    ) : null}
                  </div>
                )}
                <TextArea
                  label={t('Description')}
                  hint={t('Read aloud by screen readers and shown when the photograph cannot load.')}
                  rows={2}
                  maxLength={300}
                  value={snap.strings[path]?.[lang] ?? ''}
                  disabled={readOnly}
                  error={fieldError?.field === path ? t(fieldError.message) : undefined}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSnap(
                      produce(snap, (d) => {
                        d.strings[path] = { ...(d.strings[path] ?? { en: '', ru: '', uz: '' }), [lang]: value };
                      }),
                    );
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <MediaPicker
        open={picking !== null}
        onClose={() => setPicking(null)}
        selected={picking && snap.images[picking] ? [snap.images[picking]!] : []}
        onPick={([id]) => {
          const key = picking;
          if (key && id) setSnap(produce(snap, (d) => void (d.images[key] = id)));
        }}
      />
    </div>
  );
}
