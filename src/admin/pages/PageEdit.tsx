import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { pageDef, PAGES, type SectionDef } from '../../../shared/pages';
import { LANGS, type Lang, type PageSnap, type SectionSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { Icon } from '../icons';
import { ImageField, ImagesField } from '../media';
import { Button, cx, LangTabs, LoadError, PageHeader, Panel, Skeleton, TextArea, TextField, Toggle } from '../ui';

const LINKS_ID = 'a-page-links';

/** Suggestions for button links: every page of the site. Any "/path", https://, tel: or mailto: is accepted. */
function LinkSuggestions() {
  return (
    <datalist id={LINKS_ID}>
      {PAGES.map((p) => (
        <option key={p.key} value={p.path}>
          {p.label}
        </option>
      ))}
      <option value="/products#">Products — catalogue anchor</option>
    </datalist>
  );
}

export default function PageEdit() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<PageSnap>({ base: '/admin/pages', id, label: 'Page' });
  const [lang, setLang] = useState<Lang>('en');
  const [open, setOpen] = useState<Set<string>>(() => new Set(['hero']));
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

  const def = pageDef(snap.key);
  if (!def) {
    return (
      <div className="a-page">
        <LoadError message={`Unknown page “${snap.key}”.`} onRetry={() => void editor.reload()} />
      </div>
    );
  }

  const set = (recipe: (d: PageSnap) => void) => setSnap(produce(snap, recipe));
  const defOf = (key: string) => def.sections.find((s) => s.key === key);

  // A language counts as complete when every visible section with a title field has a title in it.
  const titled = snap.sections.filter((s) => s.visible && defOf(s.key)?.fields.includes('title'));
  const missing = LANGS.filter((l) => titled.some((s) => !s.tr[l].title.trim()));
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;

  const toggleOpen = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const move = (index: number, dir: -1 | 1) =>
    set((d) => {
      const [s] = d.sections.splice(index, 1);
      d.sections.splice(index + dir, 0, s);
    });

  const seoTr = snap.seo.tr[lang];
  const setSeo = (key: keyof PageSnap['seo']['tr']['en'], value: string) => set((d) => void (d.seo.tr[lang][key] = value));

  return (
    <div className="a-page a-page--wide">
      <LinkSuggestions />
      <PageHeader
        back={
          <Link to="/pages" className="a-back">
            <Icon name="back" size={16} /> Pages
          </Link>
        }
        title={def.label}
        description={
          <>
            {def.path} · Sections appear on the website in this order. Hidden sections keep their content.
          </>
        }
      />
      <PublishBar editor={editor} previewPath={def.path} canUnpublish={snap.key !== 'home'} missing={missing} />

      {fieldError && !fieldError.field && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }} role="alert">
          <Icon name="alert" size={16} /> {fieldError.message}
        </p>
      )}

      <EditorLayout
        main={
          <>
            <div className="a-lanehead">
              <p className="a-muted">
                Editing <b>{lang.toUpperCase()}</b> text. Images, links and visibility are shared by all languages.
              </p>
              <LangTabs value={lang} onChange={setLang} complete={complete} />
            </div>
            <div className="a-sections">
              {snap.sections.map((section, index) => {
                const sdef = defOf(section.key);
                if (!sdef) return null;
                const locked = !!sdef.locked;
                const firstMovable = snap.sections.findIndex((s) => !defOf(s.key)?.locked);
                return (
                  <SectionCard
                    key={section.key}
                    def={sdef}
                    section={section}
                    lang={lang}
                    open={open.has(section.key)}
                    readOnly={readOnly}
                    onToggleOpen={() => toggleOpen(section.key)}
                    canMoveUp={!locked && index > firstMovable}
                    canMoveDown={!locked && index < snap.sections.length - 1}
                    onMove={(dir) => move(index, dir)}
                    onChange={(recipe) => set((d) => recipe(d.sections[index]))}
                  />
                );
              })}
            </div>
          </>
        }
        side={
          <Panel title="Search engines" description="Leave empty to use the page heading and the site defaults." actions={<LangTabs value={lang} onChange={setLang} />}>
            <div className="a-stack">
              <TextField label="Meta title" counter={{ value: seoTr.title, max: 60 }} maxLength={120} value={seoTr.title} disabled={readOnly} onChange={(e) => setSeo('title', e.target.value)} />
              <TextArea label="Meta description" counter={{ value: seoTr.description, max: 160 }} maxLength={320} rows={3} value={seoTr.description} disabled={readOnly} onChange={(e) => setSeo('description', e.target.value)} />
              <TextField label="Social sharing title" hint="Optional. Falls back to the meta title." counter={{ value: seoTr.ogTitle, max: 60 }} maxLength={120} value={seoTr.ogTitle} disabled={readOnly} onChange={(e) => setSeo('ogTitle', e.target.value)} />
              <TextArea label="Social sharing description" counter={{ value: seoTr.ogDescription, max: 160 }} maxLength={320} rows={2} value={seoTr.ogDescription} disabled={readOnly} onChange={(e) => setSeo('ogDescription', e.target.value)} />
              <ImageField label="Social sharing image" hint="Shown when the page is shared in Telegram and other apps." value={snap.seo.ogImageId} disabled={readOnly} onChange={(v) => set((d) => void (d.seo.ogImageId = v))} />
              <TextField
                label="Canonical URL"
                hint="Optional. Only set it when this content officially lives at another address."
                placeholder={def.path}
                value={snap.seo.canonical}
                disabled={readOnly}
                error={fieldError?.field === 'Canonical URL' ? fieldError.message : undefined}
                onChange={(e) => { const v = e.target.value; set((d) => void (d.seo.canonical = v)); }}
              />
              <Toggle label="Hide from search engines" hint="Adds “noindex” to this page." checked={snap.seo.noindex} disabled={readOnly} onChange={(v) => set((d) => void (d.seo.noindex = v))} />
            </div>
          </Panel>
        }
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function SectionCard({
  def,
  section,
  lang,
  open,
  readOnly,
  onToggleOpen,
  canMoveUp,
  canMoveDown,
  onMove,
  onChange,
}: {
  def: SectionDef;
  section: SectionSnap;
  lang: Lang;
  open: boolean;
  readOnly: boolean;
  onToggleOpen: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (dir: -1 | 1) => void;
  onChange: (recipe: (s: SectionSnap) => void) => void;
}) {
  const has = (f: SectionDef['fields'][number]) => def.fields.includes(f);
  const label = (f: SectionDef['fields'][number], fallback: string) => def.labels?.[f] ?? fallback;
  const tr = section.tr[lang];
  const setTr = (key: keyof SectionSnap['tr']['en'], value: string) => onChange((s) => void (s.tr[lang][key] = value));
  const bodyId = `a-section-${def.key}`;
  const itemsMax = def.itemsMax ?? 8;
  const imagesMax = def.imagesMax ?? 1;
  const summary = section.tr.en.title || def.hint || '';

  return (
    <section className={cx('a-section', !section.visible && 'is-hidden')}>
      <header className="a-section__head">
        <button type="button" className="a-section__toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggleOpen}>
          <Icon name="chevron" size={16} />
          <span style={{ minWidth: 0 }}>
            <span className="a-section__title">
              {def.label}
              {def.locked && ' · always first'}
              {!section.visible && ' · hidden'}
            </span>
            {summary && (
              <span className="a-section__hint" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {summary}
              </span>
            )}
          </span>
        </button>
        {!readOnly && !def.locked && (
          <>
            <Toggle label={<span className="a-muted" style={{ fontWeight: 550 }}>{section.visible ? 'Visible' : 'Hidden'}</span>} checked={section.visible} onChange={(v) => onChange((s) => void (s.visible = v))} />
            <span className="a-order">
              <button type="button" aria-label={`Move ${def.label} up`} disabled={!canMoveUp} onClick={() => onMove(-1)}>
                <Icon name="up" size={15} />
              </button>
              <button type="button" aria-label={`Move ${def.label} down`} disabled={!canMoveDown} onClick={() => onMove(1)}>
                <Icon name="down" size={15} />
              </button>
            </span>
          </>
        )}
      </header>

      {open && (
        <div className="a-section__body" id={bodyId}>
          {def.hint && (
            <p className="a-notice">
              <Icon name="alert" size={15} /> {def.hint}
            </p>
          )}
          {!section.visible && <p className="a-muted">Hidden on the website — the content is kept. Use the switch in the header to show it again.</p>}
          {def.fields.length === 0 && <p className="a-muted">This section has no editable text. Use the visibility switch and order buttons above.</p>}

          {(has('title') || has('subtitle')) && (
            <div className={cx('a-grid', has('title') && has('subtitle') && 'a-grid--2')}>
              {has('title') && <TextArea label={label('title', 'Heading')} rows={2} maxLength={300} value={tr.title} disabled={readOnly} onChange={(e) => setTr('title', e.target.value)} />}
              {has('subtitle') && <TextArea label={label('subtitle', 'Subheading')} rows={2} maxLength={300} value={tr.subtitle} disabled={readOnly} onChange={(e) => setTr('subtitle', e.target.value)} />}
            </div>
          )}
          {has('body') && (
            <TextArea label={label('body', 'Text')} hint="Separate paragraphs with an empty line." rows={4} maxLength={4000} value={tr.body} disabled={readOnly} onChange={(e) => setTr('body', e.target.value)} />
          )}

          {has('cta') && (
            <div className="a-grid a-grid--2">
              <TextField label={`${label('cta', 'Button')} — text`} maxLength={60} value={tr.ctaLabel} disabled={readOnly} onChange={(e) => setTr('ctaLabel', e.target.value)} />
              <TextField
                label={`${label('cta', 'Button')} — link`}
                hint="A page such as /contacts, or https://, tel:, mailto:"
                list={LINKS_ID}
                value={section.ctaHref}
                disabled={readOnly}
                onChange={(e) => { const v = e.target.value; onChange((s) => void (s.ctaHref = v)); }}
              />
            </div>
          )}
          {has('cta2') && (
            <div className="a-grid a-grid--2">
              <TextField label={`${label('cta2', 'Second button')} — text`} maxLength={60} value={tr.cta2Label} disabled={readOnly} onChange={(e) => setTr('cta2Label', e.target.value)} />
              <TextField
                label={`${label('cta2', 'Second button')} — link`}
                list={LINKS_ID}
                value={section.cta2Href}
                disabled={readOnly}
                onChange={(e) => { const v = e.target.value; onChange((s) => void (s.cta2Href = v)); }}
              />
            </div>
          )}

          {has('images') &&
            (imagesMax === 1 ? (
              <ImageField
                label={def.imagesLabel ?? 'Image'}
                value={section.images[0] ?? null}
                disabled={readOnly}
                onChange={(v) => onChange((s) => void (s.images = v ? [v] : []))}
              />
            ) : (
              <ImagesField label={def.imagesLabel ?? 'Images'} value={section.images} max={imagesMax} disabled={readOnly} onChange={(v) => onChange((s) => void (s.images = v))} />
            ))}

          {has('items') && (
            <div className="a-field">
              <div className="a-field__top">
                <span className="a-field__label">
                  {def.itemsLabel ?? 'Items'} · {lang.toUpperCase()}
                </span>
                <span className="a-field__count">
                  {section.items.length}/{itemsMax}
                </span>
              </div>
              <div className="a-repeat">
                {section.items.map((item, i) => (
                  <div key={i} className="a-repeat__item">
                    <div className="a-repeat__head">
                      <span>Item {i + 1}</span>
                      {!readOnly && (
                        <span className="a-order">
                          <button type="button" aria-label="Move item up" disabled={i === 0} onClick={() => onChange((s) => void s.items.splice(i - 1, 0, s.items.splice(i, 1)[0]))}>
                            <Icon name="up" size={15} />
                          </button>
                          <button type="button" aria-label="Move item down" disabled={i === section.items.length - 1} onClick={() => onChange((s) => void s.items.splice(i + 1, 0, s.items.splice(i, 1)[0]))}>
                            <Icon name="down" size={15} />
                          </button>
                          <button type="button" aria-label="Remove item" onClick={() => onChange((s) => void s.items.splice(i, 1))}>
                            <Icon name="trash" size={15} />
                          </button>
                        </span>
                      )}
                    </div>
                    <TextField label="Title" maxLength={160} value={item.tr[lang].title} disabled={readOnly} onChange={(e) => { const v = e.target.value; onChange((s) => void (s.items[i].tr[lang].title = v)); }} />
                    <TextArea label="Text" rows={2} maxLength={800} value={item.tr[lang].text} disabled={readOnly} onChange={(e) => { const v = e.target.value; onChange((s) => void (s.items[i].tr[lang].text = v)); }} />
                  </div>
                ))}
              </div>
              {!readOnly && section.items.length < itemsMax && (
                <div>
                  <Button
                    size="sm"
                    icon="plus"
                    onClick={() => onChange((s) => void s.items.push({ tr: { en: { title: '', text: '' }, ru: { title: '', text: '' }, uz: { title: '', text: '' } } }))}
                  >
                    Add item
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
