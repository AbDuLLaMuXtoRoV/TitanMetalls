import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LANGS, type CategorySnap, type Lang } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, missingLangs, PublishBar, useEditor } from '../editor';
import { produce, slugify } from '../hooks';
import { Icon } from '../icons';
import { ImageField } from '../media';
import { LangTabs, LoadError, PageHeader, Panel, Skeleton, TextArea, TextField } from '../ui';

const blank = (): CategorySnap => ({
  slug: '',
  sortOrder: 0,
  imageId: null,
  tr: { en: { name: '', description: '' }, ru: { name: '', description: '' }, uz: { name: '', description: '' } },
});

export default function CategoryEdit() {
  const { id = 'new' } = useParams();
  const { can } = useAuth();
  const editor = useEditor<CategorySnap>({ base: '/admin/categories', id, blank, label: 'Category', listPath: '/categories' });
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
        <Skeleton rows={8} />
      </div>
    );
  }

  const set = (recipe: (d: CategorySnap) => void) => setSnap(produce(snap, recipe));
  const tr = snap.tr[lang];
  const missing = missingLangs(snap.tr, ['name']);
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const err = (field: string) => (fieldError?.field === field ? fieldError.message : undefined);

  return (
    <div className="a-page">
      <PageHeader
        back={
          <Link to="/categories" className="a-back">
            <Icon name="back" size={16} /> Categories
          </Link>
        }
        title={snap.tr.en.name || (editor.isNew ? 'New category' : 'Untitled category')}
        description={editor.isNew ? 'Name the category in English at least, then create the draft.' : `/products?group=${snap.slug}`}
      />
      <PublishBar editor={editor} previewPath={snap.slug ? `/products?group=${snap.slug}` : undefined} missing={missing} />

      <EditorLayout
        main={
          <Panel title="Content" description="The name is the catalogue filter label on the website." actions={<LangTabs value={lang} onChange={setLang} complete={complete} />}>
            <div className="a-stack">
              <TextField
                label="Category name"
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
              <TextArea
                label="Description"
                hint="Optional. A short internal or public description of what belongs in this group."
                rows={3}
                maxLength={1000}
                value={tr.description}
                disabled={readOnly}
                onChange={(e) => {
                  const value = e.target.value;
                  set((d) => void (d.tr[lang].description = value));
                }}
              />
            </div>
          </Panel>
        }
        side={
          <Panel title="Organisation">
            <div className="a-stack">
              <TextField
                label="URL slug"
                hint="Used in catalogue links: /products?group=slug. Lowercase letters, numbers and hyphens."
                value={snap.slug}
                maxLength={90}
                disabled={readOnly}
                error={err('slug')}
                onChange={(e) => {
                  const v = e.target.value.toLowerCase();
                  set((d) => void (d.slug = v));
                }}
              />
              <ImageField label="Image" hint="Optional." value={snap.imageId} disabled={readOnly} onChange={(v) => set((d) => void (d.imageId = v))} />
            </div>
          </Panel>
        }
      />
    </div>
  );
}
