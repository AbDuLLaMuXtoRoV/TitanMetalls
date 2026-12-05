import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LANGS, type IndustrySnap, type Lang } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, missingLangs, PublishBar, useEditor } from '../editor';
import { produce, slugify, useLoad } from '../hooks';
import { Icon } from '../icons';
import { ImageField } from '../media';
import { LangTabs, LoadError, PageHeader, Panel, SelectField, Skeleton, StatusBadge, TextArea, TextField } from '../ui';

const emptyTr = () => ({ name: '', lead: '', text: '' });
const blank = (): IndustrySnap => ({
  slug: '',
  sortOrder: 0,
  imageId: null,
  imageFocus: '',
  ratio: '4 / 3',
  productIds: [],
  tr: { en: emptyTr(), ru: emptyTr(), uz: emptyTr() },
});

const RATIOS = [
  ['4 / 3', 'Landscape 4:3'],
  ['3 / 2', 'Landscape 3:2'],
  ['16 / 10', 'Wide 16:10'],
  ['1 / 1', 'Square'],
  ['4 / 5', 'Portrait 4:5'],
] as const;
const FOCUS = [
  ['', 'Centre'],
  ['50% 20%', 'Top'],
  ['50% 80%', 'Bottom'],
  ['20% 50%', 'Left'],
  ['80% 50%', 'Right'],
] as const;
const MAX_PRODUCTS = 12;

export default function IndustryEdit() {
  const { id = 'new' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<IndustrySnap>({ base: '/admin/industries', id, blank, label: 'Industry', listPath: '/industries' });
  const products = useLoad<{ items: { id: number; name: string | null; slug: string; status: string }[] }>('/admin/products');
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

  const set = (recipe: (d: IndustrySnap) => void) => setSnap(produce(snap, recipe));
  const tr = snap.tr[lang];
  const setTr = (key: keyof IndustrySnap['tr']['en'], value: string) => set((d) => void (d.tr[lang][key] = value));
  const missing = missingLangs(snap.tr, ['name']);
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const err = (field: string) => (fieldError?.field === field ? fieldError.message : undefined);
  const productList = products.data?.items ?? [];
  const full = snap.productIds.length >= MAX_PRODUCTS;

  const toggleProduct = (pid: number, on: boolean) =>
    set((d) => {
      d.productIds = on ? [...d.productIds, pid] : d.productIds.filter((x) => x !== pid);
    });

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        back={
          <Link to="/industries" className="a-back">
            <Icon name="back" size={16} /> Industries
          </Link>
        }
        title={snap.tr.en.name || (editor.isNew ? 'New industry' : 'Untitled industry')}
        description={editor.isNew ? 'Name the industry in English at least, then create the draft.' : `/industries#${snap.slug}`}
      />
      <PublishBar editor={editor} previewPath="/industries" missing={missing} />

      <EditorLayout
        main={
          <>
            <Panel title="Content" actions={<LangTabs value={lang} onChange={setLang} complete={complete} />}>
              <div className="a-stack">
                <TextField
                  label="Industry name"
                  value={tr.name}
                  maxLength={120}
                  disabled={readOnly}
                  error={err(`name (${lang.toUpperCase()})`)}
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => {
                      d.tr[lang].name = value;
                      if (lang === 'en' && editor.isNew && (!d.slug || d.slug === slugify(snap.tr.en.name))) d.slug = slugify(value);
                    });
                  }}
                />
                <TextArea label="Lead" hint="One sentence. Also used as the caption on the homepage." rows={2} maxLength={300} value={tr.lead} disabled={readOnly} onChange={(e) => setTr('lead', e.target.value)} />
                <TextArea label="Text" rows={5} maxLength={2000} value={tr.text} disabled={readOnly} onChange={(e) => setTr('text', e.target.value)} />
              </div>
            </Panel>

            <Panel
              title="Typical products"
              description={`Linked products are listed under the industry and on each product page. Up to ${MAX_PRODUCTS}; only published products appear on the website.`}
            >
              {products.error ? (
                <p className="a-error-text">{products.error}</p>
              ) : !products.data ? (
                <Skeleton rows={4} />
              ) : productList.length === 0 ? (
                <p className="a-muted">There are no products yet.</p>
              ) : (
                <ul className="a-stack" style={{ gap: '0.5rem' }}>
                  {productList.map((p) => {
                    const checked = snap.productIds.includes(p.id);
                    return (
                      <li key={p.id} className="a-row" style={{ justifyContent: 'space-between' }}>
                        <label className="a-check">
                          <input type="checkbox" checked={checked} disabled={readOnly || (!checked && full)} onChange={(e) => toggleProduct(p.id, e.target.checked)} />
                          <span>{p.name || p.slug}</span>
                        </label>
                        <StatusBadge status={p.status} />
                      </li>
                    );
                  })}
                </ul>
              )}
              {err('productIds') && <p className="a-field__error">{err('productIds')}</p>}
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Organisation">
              <TextField
                label="URL slug"
                hint="The anchor on the Industries page: /industries#slug."
                value={snap.slug}
                maxLength={90}
                disabled={readOnly}
                error={err('slug')}
                onChange={(e) => {
                  const v = e.target.value.toLowerCase();
                  set((d) => void (d.slug = v));
                }}
              />
            </Panel>
            <Panel title="Image">
              <div className="a-stack">
                <ImageField label="Photograph" value={snap.imageId} disabled={readOnly} onChange={(v) => set((d) => void (d.imageId = v))} />
                <SelectField label="Shape on the Industries page" value={snap.ratio} disabled={readOnly} error={err('ratio')} onChange={(e) => { const v = e.target.value; set((d) => void (d.ratio = v)); }}>
                  {RATIOS.some(([value]) => value === snap.ratio) ? null : <option value={snap.ratio}>{snap.ratio}</option>}
                  {RATIOS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectField>
                <SelectField label="Image focus" hint="Which part of the photo stays visible when it is cropped." value={snap.imageFocus} disabled={readOnly} onChange={(e) => { const v = e.target.value; set((d) => void (d.imageFocus = v)); }}>
                  {FOCUS.some(([value]) => value === snap.imageFocus) ? null : <option value={snap.imageFocus}>{snap.imageFocus}</option>}
                  {FOCUS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectField>
              </div>
            </Panel>
          </>
        }
      />
    </div>
  );
}
