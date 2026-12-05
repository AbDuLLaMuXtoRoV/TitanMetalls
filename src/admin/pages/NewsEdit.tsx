import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LANGS, type Lang, type NewsSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, missingLangs, PublishBar, useEditor } from '../editor';
import { produce, slugify } from '../hooks';
import { Icon } from '../icons';
import { ImageField } from '../media';
import { LangTabs, LoadError, PageHeader, Panel, SelectField, Skeleton, TextArea, TextField, Toggle } from '../ui';

const emptyTr = () => ({ title: '', excerpt: '', body: '', metaTitle: '', metaDescription: '' });
const today = () => new Date().toISOString().slice(0, 10);
const blank = (): NewsSnap => ({
  slug: '',
  publishedOn: today(),
  category: 'update',
  author: '',
  imageId: null,
  imageFocus: '',
  isDemo: false,
  tr: { en: emptyTr(), ru: emptyTr(), uz: emptyTr() },
});

const FOCUS = [
  ['', 'Centre'],
  ['50% 20%', 'Top'],
  ['50% 80%', 'Bottom'],
  ['20% 50%', 'Left'],
  ['80% 50%', 'Right'],
] as const;

export default function NewsEdit() {
  const { id = 'new' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<NewsSnap>({ base: '/admin/news', id, blank, label: 'Article', listPath: '/news' });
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

  const set = (recipe: (d: NewsSnap) => void) => setSnap(produce(snap, recipe));
  const tr = snap.tr[lang];
  const setTr = (key: keyof NewsSnap['tr']['en'], value: string) => set((d) => void (d.tr[lang][key] = value));
  const missing = missingLangs(snap.tr, ['title', 'excerpt']);
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const err = (field: string) => (fieldError?.field === field ? fieldError.message : undefined);
  const L = lang.toUpperCase();

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        back={
          <Link to="/news" className="a-back">
            <Icon name="back" size={16} /> News
          </Link>
        }
        title={snap.tr.en.title || (editor.isNew ? 'New article' : 'Untitled article')}
        description={editor.isNew ? 'Give the article an English title and short description, then create the draft.' : `/news/${snap.slug}`}
      />
      <PublishBar editor={editor} previewPath={snap.slug ? `/news/${snap.slug}` : undefined} missing={missing} />

      <EditorLayout
        main={
          <>
            <Panel title="Article" actions={<LangTabs value={lang} onChange={setLang} complete={complete} />}>
              <div className="a-stack">
                <TextField
                  label="Title"
                  value={tr.title}
                  maxLength={200}
                  disabled={readOnly}
                  error={err(`title (${L})`)}
                  onChange={(e) => {
                    const value = e.target.value;
                    set((d) => {
                      d.tr[lang].title = value;
                      if (lang === 'en' && editor.isNew && (!d.slug || d.slug === slugify(snap.tr.en.title))) d.slug = slugify(value);
                    });
                  }}
                />
                <TextArea
                  label="Short description"
                  hint="Shown on the News page and under the article title."
                  rows={3}
                  maxLength={400}
                  value={tr.excerpt}
                  disabled={readOnly}
                  error={err(`excerpt (${L})`)}
                  onChange={(e) => setTr('excerpt', e.target.value)}
                />
                <TextArea
                  label="Body"
                  hint="Leave an empty line between paragraphs. A paragraph starting with “## ” becomes a section heading. A paragraph whose every line starts with “- ” becomes a bulleted list."
                  rows={16}
                  maxLength={20000}
                  value={tr.body}
                  disabled={readOnly}
                  error={err(`body (${L})`)}
                  onChange={(e) => setTr('body', e.target.value)}
                />
              </div>
            </Panel>

            <Panel title="Search engines" description="Leave empty to use the title and short description." actions={<LangTabs value={lang} onChange={setLang} />}>
              <div className="a-stack">
                <TextField label="Meta title" counter={{ value: tr.metaTitle, max: 60 }} maxLength={120} value={tr.metaTitle} placeholder={tr.title} disabled={readOnly} onChange={(e) => setTr('metaTitle', e.target.value)} />
                <TextArea
                  label="Meta description"
                  counter={{ value: tr.metaDescription, max: 160 }}
                  rows={3}
                  maxLength={300}
                  value={tr.metaDescription}
                  placeholder={tr.excerpt}
                  disabled={readOnly}
                  onChange={(e) => setTr('metaDescription', e.target.value)}
                />
              </div>
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Publication">
              <div className="a-stack">
                <TextField
                  label="URL slug"
                  hint="Lowercase letters, numbers and hyphens. Changing it changes the article address."
                  value={snap.slug}
                  maxLength={90}
                  disabled={readOnly}
                  error={err('slug')}
                  onChange={(e) => {
                    const v = e.target.value.toLowerCase();
                    set((d) => void (d.slug = v));
                  }}
                />
                <TextField
                  label="Publication date"
                  type="date"
                  value={snap.publishedOn}
                  disabled={readOnly}
                  error={err('publishedOn')}
                  onChange={(e) => {
                    const v = e.target.value;
                    set((d) => void (d.publishedOn = v));
                  }}
                />
                <SelectField label="Category" value={snap.category} disabled={readOnly} onChange={(e) => { const v = e.target.value as NewsSnap['category']; set((d) => void (d.category = v)); }}>
                  <option value="update">Update</option>
                  <option value="guide">Guide</option>
                </SelectField>
                <TextField label="Author" hint="Optional." value={snap.author} maxLength={120} disabled={readOnly} onChange={(e) => { const v = e.target.value; set((d) => void (d.author = v)); }} />
                <Toggle label="Sample content" hint="Marked as sample content on the website." checked={snap.isDemo} disabled={readOnly} onChange={(v) => set((d) => void (d.isDemo = v))} />
              </div>
            </Panel>
            <Panel title="Featured image">
              <div className="a-stack">
                <ImageField label="Image" value={snap.imageId} disabled={readOnly} onChange={(v) => set((d) => void (d.imageId = v))} />
                <SelectField label="Image focus" value={snap.imageFocus} disabled={readOnly} onChange={(e) => { const v = e.target.value; set((d) => void (d.imageFocus = v)); }}>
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
