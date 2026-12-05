import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { AVAILABILITY, GLYPHS, LANGS, type Lang, type ProductSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, missingLangs, PublishBar, useEditor } from '../editor';
import { produce, slugify, useLoad } from '../hooks';
import { Icon } from '../icons';
import { ImageField, ImagesField } from '../media';
import { Button, LangTabs, LoadError, PageHeader, Panel, SelectField, Skeleton, TextArea, TextField, Toggle } from '../ui';

const emptyTr = () => ({ name: '', short: '', description: '', material: '', applications: '', specify: '', metaTitle: '', metaDescription: '' });

const blank = (): ProductSnap => ({
  slug: '',
  categoryId: 0,
  sortOrder: 0,
  imageId: null,
  imageFocus: '',
  gallery: [],
  glyph: 'round',
  featured: false,
  price: null,
  currency: 'UZS',
  showPrice: false,
  availability: null,
  inquiryOnly: true,
  hasSizeTable: false,
  specs: [],
  tr: { en: emptyTr(), ru: emptyTr(), uz: emptyTr() },
});

const GLYPH_LABELS: Record<string, string> = {
  round: 'Round pipe',
  square: 'Square tube',
  rectangular: 'Rectangular tube',
  galvanized: 'Galvanized pipe',
  plate: 'Plate',
  sheet: 'Sheet',
  coil: 'Coil',
  elbow: 'Elbow / fitting',
  rebar: 'Rebar',
  angle: 'Angle / channel',
};
const AVAILABILITY_LABELS: Record<string, string> = { in_stock: 'In stock', on_order: 'On order', on_request: 'On request' };
const FOCUS = [
  ['', 'Centre'],
  ['50% 20%', 'Top'],
  ['50% 80%', 'Bottom'],
  ['20% 50%', 'Left'],
  ['80% 50%', 'Right'],
] as const;

export default function ProductEdit() {
  const { id = 'new' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<ProductSnap>({ base: '/admin/products', id, blank, label: 'Product', listPath: '/products' });
  const categories = useLoad<{ items: { id: number; name: string | null; status: string }[] }>('/admin/categories');
  const [lang, setLang] = useState<Lang>('en');
  const { snap, setSnap, loadError, fieldError } = editor;
  const readOnly = !can('content.write');

  if (loadError) {
    return (
      <div className="a-page">
        <LoadError message={loadError} onRetry={() => void editor.reload()} />
      </div>
    );
  }
  if (!snap) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }

  const set = (recipe: (d: ProductSnap) => void) => setSnap(produce(snap, recipe));
  const tr = snap.tr[lang];
  const setTr = (key: keyof ProductSnap['tr']['en'], value: string) => set((d) => void (d.tr[lang][key] = value));
  const missing = missingLangs(snap.tr, ['name', 'short']);
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const err = (field: string) => (fieldError?.field === field ? fieldError.message : undefined);
  const categoryList = categories.data?.items ?? [];
  const chosenCategory = categoryList.find((c) => c.id === snap.categoryId);

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        back={
          <Link to="/products" className="a-back">
            <Icon name="back" size={16} /> Products
          </Link>
        }
        title={snap.tr.en.name || (editor.isNew ? 'New product' : 'Untitled product')}
        description={editor.isNew ? 'Fill in at least the English name, short description and category, then create the draft.' : `/products/${snap.slug}`}
      />
      <PublishBar editor={editor} previewPath={snap.slug ? `/products/${snap.slug}` : undefined} missing={missing} />

      {chosenCategory && chosenCategory.status !== 'published' && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }}>
          <Icon name="alert" size={16} /> The category “{chosenCategory.name}” is not published, so this product cannot appear on the website until it is.
        </p>
      )}

      <EditorLayout
        main={
          <>
            <Panel title="Content" description="Text shown on the product page and in the catalogue." actions={<LangTabs value={lang} onChange={setLang} complete={complete} />}>
              <div className="a-stack">
                <TextField
                  label="Product name"
                  value={tr.name}
                  maxLength={120}
                  disabled={readOnly}
                  error={err('name')}
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => {
                      d.tr[lang].name = value;
                      if (lang === 'en' && editor.isNew && (!d.slug || d.slug === slugify(snap.tr.en.name))) d.slug = slugify(value);
                    });
                  }}
                />
                <TextArea label="Short description" hint="One or two sentences for catalogue cards and search results." rows={2} maxLength={300} value={tr.short} disabled={readOnly} onChange={(e) => setTr('short', e.target.value)} />
                <TextArea label="Full description" hint="Separate paragraphs with an empty line." rows={6} value={tr.description} disabled={readOnly} onChange={(e) => setTr('description', e.target.value)} />
                <TextArea label="Material information" rows={3} value={tr.material} disabled={readOnly} onChange={(e) => setTr('material', e.target.value)} />
                <div className="a-grid a-grid--2">
                  <TextArea label="Typical applications" hint="One per line." rows={5} value={tr.applications} disabled={readOnly} onChange={(e) => setTr('applications', e.target.value)} />
                  <TextArea label="“To prepare a proposal, specify”" hint="One per line. Shown when the product has no size table." rows={5} value={tr.specify} disabled={readOnly} onChange={(e) => setTr('specify', e.target.value)} />
                </div>
              </div>
            </Panel>

            <Panel
              title="Technical specifications"
              description="Leave a value empty to show “On request” on the website."
              actions={
                !readOnly && (
                  <Button size="sm" icon="plus" onClick={() => set((d) => void d.specs.push({ tr: { en: { label: '', value: null }, ru: { label: '', value: null }, uz: { label: '', value: null } } }))}>
                    Add row
                  </Button>
                )
              }
            >
              {snap.specs.length === 0 ? (
                <p className="a-muted">No specification rows yet.</p>
              ) : (
                <div className="a-repeat">
                  {snap.specs.map((spec, i) => (
                    <div key={i} className="a-repeat__item">
                      <div className="a-repeat__head">
                        <span>
                          Row {i + 1} · {lang.toUpperCase()}
                        </span>
                        {!readOnly && (
                          <span className="a-order">
                            <button type="button" aria-label="Move row up" disabled={i === 0} onClick={() => set((d) => void d.specs.splice(i - 1, 0, d.specs.splice(i, 1)[0]))}>
                              <Icon name="up" size={15} />
                            </button>
                            <button type="button" aria-label="Move row down" disabled={i === snap.specs.length - 1} onClick={() => set((d) => void d.specs.splice(i + 1, 0, d.specs.splice(i, 1)[0]))}>
                              <Icon name="down" size={15} />
                            </button>
                            <button type="button" aria-label="Remove row" onClick={() => set((d) => void d.specs.splice(i, 1))}>
                              <Icon name="trash" size={15} />
                            </button>
                          </span>
                        )}
                      </div>
                      <div className="a-grid a-grid--2">
                        <TextField label="Label" value={spec.tr[lang].label} disabled={readOnly} onChange={(e) => { const v = e.target.value; set((d) => void (d.specs[i].tr[lang].label = v)); }} />
                        <TextField
                          label="Value"
                          placeholder="On request"
                          value={spec.tr[lang].value ?? ''}
                          disabled={readOnly}
                          onChange={(e) => { const v = e.target.value; set((d) => void (d.specs[i].tr[lang].value = v === '' ? null : v)); }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="Images">
              <div className="a-stack">
                <div className="a-grid a-grid--2">
                  <ImageField label="Main image" hint="Used on the product page, catalogue cards and when shared." value={snap.imageId} disabled={readOnly} onChange={(v) => set((d) => void (d.imageId = v))} />
                  <SelectField label="Image focus" hint="Which part of the photo stays visible when it is cropped." value={snap.imageFocus} disabled={readOnly} onChange={(e) => { const v = e.target.value; set((d) => void (d.imageFocus = v)); }}>
                    {FOCUS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                    {!FOCUS.some(([value]) => value === snap.imageFocus) && <option value={snap.imageFocus}>Custom ({snap.imageFocus})</option>}
                  </SelectField>
                </div>
                <ImagesField label="Gallery" hint="Extra photos shown as thumbnails under the main image." value={snap.gallery} max={12} disabled={readOnly} onChange={(v) => set((d) => void (d.gallery = v))} />
              </div>
            </Panel>

            <Panel title="Search engines" description="Leave empty to use the product name and short description." actions={<LangTabs value={lang} onChange={setLang} />}>
              <div className="a-stack">
                <TextField label="Meta title" counter={{ value: tr.metaTitle, max: 60 }} maxLength={120} value={tr.metaTitle} disabled={readOnly} placeholder={tr.name} onChange={(e) => setTr('metaTitle', e.target.value)} />
                <TextArea label="Meta description" counter={{ value: tr.metaDescription, max: 160 }} rows={3} maxLength={300} value={tr.metaDescription} disabled={readOnly} placeholder={tr.short} onChange={(e) => setTr('metaDescription', e.target.value)} />
              </div>
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Organisation">
              <div className="a-stack">
                <SelectField label="Category" value={snap.categoryId || ''} disabled={readOnly} error={err('categoryId')} onChange={(e) => { const v = Number(e.target.value); set((d) => void (d.categoryId = v)); }}>
                  <option value="" disabled>
                    {categories.loading ? 'Loading…' : 'Choose a category'}
                  </option>
                  {categoryList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.status !== 'published' ? ` (${c.status})` : ''}
                    </option>
                  ))}
                </SelectField>
                <TextField
                  label="URL slug"
                  hint="Lowercase letters, numbers and hyphens. Changing it changes the page address."
                  value={snap.slug}
                  maxLength={80}
                  disabled={readOnly}
                  error={err('slug')}
                  onChange={(e) => { const v = e.target.value.toLowerCase(); set((d) => void (d.slug = v)); }}
                />
                <SelectField label="Section drawing" value={snap.glyph} disabled={readOnly} onChange={(e) => { const v = e.target.value as ProductSnap['glyph']; set((d) => void (d.glyph = v)); }}>
                  {GLYPHS.map((g) => (
                    <option key={g} value={g}>
                      {GLYPH_LABELS[g]}
                    </option>
                  ))}
                </SelectField>
                <Toggle label="Show on homepage" hint="Listed in the homepage product overview." checked={snap.featured} disabled={readOnly} onChange={(v) => set((d) => void (d.featured = v))} />
                <Toggle label="Has the pipe size table" hint="Shows the interactive selector with the price-list sizes." checked={snap.hasSizeTable} disabled={readOnly} onChange={(v) => set((d) => void (d.hasSizeTable = v))} />
              </div>
            </Panel>

            <Panel title="Commercial">
              <div className="a-stack">
                <div className="a-grid a-grid--2">
                  <TextField
                    label="Price"
                    inputMode="decimal"
                    value={snap.price ?? ''}
                    disabled={readOnly}
                    error={err('price')}
                    onChange={(e) => {
                      const raw = e.target.value.replace(',', '.').replace(/[^\d.]/g, '');
                      set((d) => void (d.price = raw === '' ? null : Number(raw)));
                    }}
                  />
                  <TextField label="Currency" value={snap.currency} maxLength={8} disabled={readOnly} onChange={(e) => { const v = e.target.value.toUpperCase(); set((d) => void (d.currency = v)); }} />
                </div>
                <Toggle label="Show price on the website" hint={snap.price === null ? 'Enter a price first.' : 'Marked as indicative.'} checked={snap.showPrice} disabled={readOnly || snap.price === null} onChange={(v) => set((d) => void (d.showPrice = v))} />
                <SelectField
                  label="Availability"
                  value={snap.availability ?? ''}
                  disabled={readOnly}
                  onChange={(e) => { const v = e.target.value; set((d) => void (d.availability = v ? (v as ProductSnap['availability']) : null)); }}
                >
                  <option value="">Not shown</option>
                  {AVAILABILITY.map((a) => (
                    <option key={a} value={a}>
                      {AVAILABILITY_LABELS[a]}
                    </option>
                  ))}
                </SelectField>
                <Toggle label="Quote requests only" hint="The main button reads “Request a quote” instead of “Place an order”." checked={snap.inquiryOnly} disabled={readOnly} onChange={(v) => set((d) => void (d.inquiryOnly = v))} />
              </div>
            </Panel>
          </>
        }
      />
    </div>
  );
}
