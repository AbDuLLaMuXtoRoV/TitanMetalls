import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { LANGS, type Lang, type PageInfo, type TextSectionDef, type TextSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { EditorLayout, PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { incompleteLangs, TextInput, TextSections } from '../texts';
import { LangTabs, LoadError, PageHeader, Panel, Skeleton } from '../ui';

interface PageData {
  page: PageInfo;
  sections: TextSectionDef[];
}

/** The texts of one page of the website, in three languages. */
export default function PageEdit() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const { t } = useT();
  const editor = useEditor<TextSnap, PageData>({ base: '/admin/pages', id, label: t('Page') });
  const [lang, setLang] = useState<Lang>('en');
  const [query, setQuery] = useState('');
  const { snap, setSnap, info, loadError, fieldError } = editor;
  const readOnly = !can('content.write');

  if (loadError) {
    return (
      <div className="a-page">
        <LoadError message={loadError} onRetry={() => void editor.reload()} />
      </div>
    );
  }
  if (!snap || !info) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }

  const { page, sections } = info;
  const body = sections.filter((s) => !s.key.endsWith('.seo'));
  const seo = sections.filter((s) => s.key.endsWith('.seo'));
  const missing = incompleteLangs(sections, snap.strings);
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;
  const change = (path: string, l: Lang, value: string) => setSnap(produce(snap, (d) => void (d.strings[path][l] = value)));
  const errorIn = (list: TextSectionDef[]) => !!fieldError?.field && list.some((s) => s.fields.some((f) => f.path === fieldError.field));

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        back={
          <Link to="/pages" className="a-back">
            <Icon name="back" size={16} /> {t('Pages')}
          </Link>
        }
        title={t(page.label)}
        description={page.description ? t(page.description) : page.description}
      />
      <PublishBar editor={editor} previewPath={page.path ?? '/'} missing={missing} />

      {fieldError && !errorIn(sections) && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }} role="alert">
          <Icon name="alert" size={16} /> {t(fieldError.message)}
        </p>
      )}

      <EditorLayout
        main={
          <>
            <div className="a-lanehead">
              <input
                className="a-input a-lanehead__search"
                type="search"
                placeholder={t('Find a text on this page')}
                aria-label={t('Find a text on this page')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <LangTabs value={lang} onChange={setLang} complete={complete} />
            </div>
            <TextSections
              sections={body}
              strings={snap.strings}
              lang={lang}
              onChange={change}
              readOnly={readOnly}
              errorPath={fieldError?.field}
              errorMessage={fieldError ? t(fieldError.message) : undefined}
              query={query}
            />
          </>
        }
        side={
          <>
            {seo.length > 0 && (
              <Panel title={t('Search engines')} description={t('Shown in Google and Yandex results and when the page is shared. Follows the language chosen on the left.')}>
                <div className="a-stack">
                  {seo.flatMap((s) => s.fields).map((field) => (
                    <TextInput
                      key={field.path}
                      field={field}
                      strings={snap.strings}
                      lang={lang}
                      onChange={change}
                      readOnly={readOnly}
                      counterMax={field.path.endsWith('.title') ? 60 : 160}
                      rows={field.path.endsWith('.title') ? 3 : 7}
                      error={fieldError?.field === field.path ? t(fieldError.message) : undefined}
                    />
                  ))}
                </div>
              </Panel>
            )}
            <Panel title={t('How it works')}>
              <p className="a-muted">
                {t(
                  'Each text is shown in the language chosen above — remember to change all three. “Save draft” keeps your work without touching the website; “Preview” shows the draft on the real page; “Publish” puts it live. Photographs are changed under Site photographs.',
                )}
              </p>
            </Panel>
          </>
        }
      />
    </div>
  );
}
