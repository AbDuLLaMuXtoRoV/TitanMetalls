import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LANGS, type Lang, type ProductOptions, type ProductSnap, type ProductText } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, PublishBar, useEditor } from '../editor';
import { produce, slugify, useLoad } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { ImageField } from '../media';
import { LangTabs, LoadError, PageHeader, Panel, SelectField, Skeleton, TextArea, TextField, Toggle } from '../ui';

const EMPTY_TEXT: ProductText = { name: '', short: '', lead: '', body: '', keywords: '', imageAlt: '' };

const blank = (): ProductSnap => ({
  slug: '',
  group: 'pipeline',
  uses: [],
  params: [],
  glyph: 'pipe',
  focus: '',
  imageId: null,
  hidden: false,
  tr: { en: { ...EMPTY_TEXT }, ru: { ...EMPTY_TEXT }, uz: { ...EMPTY_TEXT } },
});

const REQUIRED: (keyof ProductText)[] = ['name', 'short', 'lead', 'body'];

/** One product category of the catalogue: its texts, photograph and where it belongs. */
export default function ProductEdit() {
  const { t } = useT();
  const { id = '' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<ProductSnap, { options: ProductOptions; original: string | null }>({ base: '/admin/products', id, blank, label: t('Product'), listPath: '/products' });
  // A new product has no server record yet, so the choices come from the list endpoint.
  const list = useLoad<{ options: ProductOptions }>(editor.isNew ? '/admin/products' : null);
  const [lang, setLang] = useState<Lang>('en');
  const { snap, setSnap, loadError, fieldError } = editor;
  const options = editor.info?.options ?? list.data?.options;
  const readOnly = !can('content.write');

  if (loadError || list.error) {
    return (
      <div className="a-page">
        <LoadError message={loadError ?? list.error ?? ''} onRetry={() => (loadError ? void editor.reload() : list.reload())} />
      </div>
    );
  }
  if (!snap || !options) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }

  const set = (recipe: (d: ProductSnap) => void) => setSnap(produce(snap, recipe));
  const tr = snap.tr[lang];
  const setTr = (key: keyof ProductText, value: string) => set((d) => void (d.tr[lang][key] = value));
  const missing = LANGS.filter((l) => REQUIRED.some((key) => !snap.tr[l][key].trim()));
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const err = (field: string) => (fieldError?.field === field ? t(fieldError.message) : undefined);
  const trErr = (key: keyof ProductText) => err(`tr.${lang}.${key}`);
  const known = fieldError?.field && (['slug', 'group', 'focus'].includes(fieldError.field) || fieldError.field.startsWith(`tr.${lang}.`));

  // Checked values keep the order they were chosen in: it is the order shown on the product page.
  const toggle = (list: 'uses' | 'params', key: string, on: boolean) =>
    set((d) => {
      d[list] = on ? [...d[list].filter((k) => k !== key), key] : d[list].filter((k) => k !== key);
    });

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        back={
          <Link to="/products" className="a-back">
            <Icon name="back" size={16} /> {t('Products')}
          </Link>
        }
        title={snap.tr.en.name || (editor.isNew ? t('New product') : t('Untitled product'))}
        description={editor.isNew ? t('Enter at least the English name, then create the draft. It appears on the website only after you publish it.') : `/products/${snap.slug}`}
      />
      <PublishBar editor={editor} previewPath={editor.isNew || snap.hidden ? undefined : `/products/${snap.slug}`} missing={missing} />

      {fieldError && !known && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }} role="alert">
          <Icon name="alert" size={16} /> {t(fieldError.message)}
        </p>
      )}

      <EditorLayout
        main={
          <>
            <Panel title={t('Texts')} description={t('Shown on the product page, on catalogue cards and in search.')} actions={<LangTabs value={lang} onChange={setLang} complete={complete} />}>
              <div className="a-stack">
                <TextField
                  label={t('Name')}
                  value={tr.name}
                  maxLength={120}
                  disabled={readOnly}
                  error={trErr('name')}
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => {
                      d.tr[lang].name = value;
                      if (lang === 'en' && editor.isNew && (!d.slug || d.slug === slugify(snap.tr.en.name))) d.slug = slugify(value).slice(0, 60);
                    });
                  }}
                />
                <TextArea label={t('Short description')} hint={t('One sentence for catalogue cards.')} rows={2} maxLength={300} value={tr.short} disabled={readOnly} error={trErr('short')} onChange={(e) => setTr('short', e.target.value)} />
                <TextArea label={t('Intro text')} hint={t('The first lines of the product page.')} rows={2} maxLength={400} value={tr.lead} disabled={readOnly} error={trErr('lead')} onChange={(e) => setTr('lead', e.target.value)} />
                <TextArea label={t('Description')} hint={t('Separate paragraphs with an empty line.')} rows={7} maxLength={6000} value={tr.body} disabled={readOnly} error={trErr('body')} onChange={(e) => setTr('body', e.target.value)} />
                <TextField label={t('Search words')} hint={t('Extra words the catalogue search should find this product by, separated by spaces.')} maxLength={300} value={tr.keywords} disabled={readOnly} error={trErr('keywords')} onChange={(e) => setTr('keywords', e.target.value)} />
                <TextField label={t('Photograph description')} hint={t('Read aloud by screen readers; describe what is in the photograph.')} maxLength={300} value={tr.imageAlt} disabled={readOnly} error={trErr('imageAlt')} onChange={(e) => setTr('imageAlt', e.target.value)} />
              </div>
            </Panel>

            <Panel title={t('Specifications to request')} description={t('The fields listed on the product page under “Include these in your request”. Their names are edited under Pages → Product pages.')}>
              <div className="a-checks">
                {options.params.map((p) => (
                  <label key={p.key} className="a-check">
                    <input type="checkbox" checked={snap.params.includes(p.key)} disabled={readOnly} onChange={(e) => toggle('params', p.key, e.target.checked)} />
                    <span>{t(p.label)}</span>
                  </label>
                ))}
              </div>
              {snap.params.length > 0 && (
                <p className="a-field__hint" style={{ marginTop: '0.75rem' }}>
                  {t('Shown in this order: {list}.', {
                    list: snap.params
                      .map((k) => {
                        const label = options.params.find((p) => p.key === k)?.label;
                        return label ? t(label) : k;
                      })
                      .join(', '),
                  })}
                </p>
              )}
            </Panel>

            <Panel title={t('Where it is used')} description={t('The product is listed under these industries, and they appear on its page.')}>
              <div className="a-checks">
                {options.uses.map((u) => (
                  <label key={u.key} className="a-check">
                    <input type="checkbox" checked={snap.uses.includes(u.key)} disabled={readOnly} onChange={(e) => toggle('uses', u.key, e.target.checked)} />
                    <span>{t(u.label)}</span>
                  </label>
                ))}
              </div>
            </Panel>
          </>
        }
        side={
          <>
            <Panel title={t('On the website')}>
              <div className="a-stack">
                <Toggle
                  label={t('Show in the catalogue')}
                  hint={snap.hidden ? t('Hidden: after publishing, the product and its page are off the website.') : t('Visible to visitors once published.')}
                  checked={!snap.hidden}
                  disabled={readOnly}
                  onChange={(on) => set((d) => void (d.hidden = !on))}
                />
                {editor.isNew ? (
                  <TextField
                    label={t('Address')}
                    hint={t('The page will be {path}. It cannot be changed later.', { path: `/products/${snap.slug || '…'}` })}
                    value={snap.slug}
                    maxLength={60}
                    error={err('slug')}
                    onChange={(e) => {
                      const value = e.target.value.toLowerCase();
                      set((d) => void (d.slug = value));
                    }}
                  />
                ) : (
                  <p className="a-muted" style={{ margin: 0 }}>
                    {t('Address:')} <span className="a-mono">/products/{snap.slug}</span>
                  </p>
                )}
                <SelectField label={t('Product group')} value={snap.group} disabled={readOnly} error={err('group')} onChange={(e) => { const value = e.target.value; set((d) => void (d.group = value)); }}>
                  {options.groups.map((g) => (
                    <option key={g.key} value={g.key}>
                      {t(g.label)}
                    </option>
                  ))}
                </SelectField>
                <SelectField label={t('Outline drawing')} hint={t('The small technical drawing shown with the product.')} value={snap.glyph} disabled={readOnly} onChange={(e) => { const value = e.target.value; set((d) => void (d.glyph = value)); }}>
                  {options.glyphs.map((g) => (
                    <option key={g} value={g}>
                      {t(g.charAt(0).toUpperCase() + g.slice(1))}
                    </option>
                  ))}
                </SelectField>
              </div>
            </Panel>

            <Panel title={t('Photograph')}>
              <div className="a-stack">
                <ImageField
                  label={t('Product photograph')}
                  hint={t('Upright or landscape, at least 1600 px on the long side.')}
                  original={editor.info?.original}
                  value={snap.imageId}
                  disabled={readOnly}
                  onChange={(v) => set((d) => void (d.imageId = v))}
                />
                <TextField
                  label={t('Focus point')}
                  hint={t('Which part stays in view when the photograph is cropped: across and down, for example 50% 40%. Empty means the centre.')}
                  placeholder="50% 50%"
                  value={snap.focus}
                  maxLength={20}
                  disabled={readOnly}
                  error={err('focus')}
                  onChange={(e) => { const value = e.target.value; set((d) => void (d.focus = value)); }}
                />
              </div>
            </Panel>
          </>
        }
      />
    </div>
  );
}
