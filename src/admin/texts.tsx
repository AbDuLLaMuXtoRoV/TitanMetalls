import { useState } from 'react';
import { LANGS, type Lang, type Localized, type TextFieldDef, type TextSectionDef } from '../../shared/types';
import { useT } from './i18n';
import { Icon } from './icons';
import { cx, TextArea } from './ui';

type Strings = Record<string, Localized<string>>;

/** Languages in which any of these texts is empty although the website has a text there. */
export function incompleteLangs(sections: TextSectionDef[], strings: Strings): Lang[] {
  return LANGS.filter((lang) => sections.some((s) => s.fields.some((f) => f.default[lang] && !(strings[f.path]?.[lang] ?? '').trim())));
}

const isEdited = (field: TextFieldDef, strings: Strings, lang: Lang) => (strings[field.path]?.[lang] ?? '') !== field.default[lang];

/** How many texts of a section differ from the website's original wording, in any language. */
export function editedCount(section: TextSectionDef, strings: Strings): number {
  return section.fields.filter((f) => LANGS.some((l) => isEdited(f, strings, l))).length;
}

/**
 * One text of the website in the chosen language. Shows when it differs from the original
 * wording and lets the editor bring the original back.
 */
export function TextInput({
  field,
  strings,
  lang,
  onChange,
  readOnly,
  error,
  counterMax,
  rows,
}: {
  field: TextFieldDef;
  strings: Strings;
  lang: Lang;
  onChange: (path: string, lang: Lang, value: string) => void;
  readOnly?: boolean;
  error?: string;
  /** Recommended length, shown as a counter (search-engine fields). */
  counterMax?: number;
  /** Height in lines, when the field sits in a narrower column than its text was measured for. */
  rows?: number;
}) {
  const { t } = useT();
  const value = strings[field.path]?.[lang] ?? '';
  const original = field.default[lang];
  const edited = value !== original;
  // The language has no such text on the website (a shorter list than in English): nothing to edit.
  if (!original && !value) return null;
  const tokens = [...original.matchAll(/\{(\w+)\}/g)].map((m) => `{${m[1]}}`);
  return (
    <TextArea
      label={
        <>
          {t(field.label)}
          {edited && <span className="a-edited">{t('edited')}</span>}
        </>
      }
      rows={rows ?? field.rows}
      maxLength={field.max}
      value={value}
      disabled={readOnly}
      error={error}
      counter={counterMax ? { value, max: counterMax } : undefined}
      hint={
        (tokens.length > 0 || (edited && !readOnly)) && (
          <>
            {tokens.length > 0 && <>{t('Keep {tokens} — the website fills it in.', { tokens: [...new Set(tokens)].join(', ') })} </>}
            {edited && !readOnly && (
              <button type="button" className="a-linkbtn" onClick={() => onChange(field.path, lang, original)}>
                {t('Original text')}
              </button>
            )}
          </>
        )
      }
      onChange={(e) => onChange(field.path, lang, e.target.value)}
    />
  );
}

/**
 * The texts of a page, grouped the way they appear on it. Sections open and close; a search
 * narrows the list to the texts that mention a word.
 */
export function TextSections({
  sections,
  strings,
  lang,
  onChange,
  readOnly,
  errorPath,
  errorMessage,
  query = '',
}: {
  sections: TextSectionDef[];
  strings: Strings;
  lang: Lang;
  onChange: (path: string, lang: Lang, value: string) => void;
  readOnly?: boolean;
  errorPath?: string;
  errorMessage?: string;
  query?: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState<Set<string>>(() => new Set(sections.length ? [sections[0].key] : []));
  const q = query.trim().toLowerCase();
  const match = (field: TextFieldDef) =>
    !q || field.label.toLowerCase().includes(q) || t(field.label).toLowerCase().includes(q) || LANGS.some((l) => (strings[field.path]?.[l] ?? '').toLowerCase().includes(q));

  const visible = sections.map((section) => ({ section, fields: section.fields.filter(match) })).filter((s) => s.fields.length > 0);
  if (visible.length === 0) return <p className="a-muted">{t('No text on this page matches “{query}”.', { query })}</p>;

  return (
    <div className="a-sections">
      {visible.map(({ section, fields }) => {
        const holdsError = !!errorPath && section.fields.some((f) => f.path === errorPath);
        const isOpen = !!q || holdsError || open.has(section.key);
        const edited = editedCount(section, strings);
        const bodyId = `a-texts-${section.key.replace(/\W/g, '-')}`;
        const first = strings[section.fields[0].path]?.[lang] ?? '';
        return (
          <section key={section.key} className="a-section">
            <header className="a-section__head">
              <button
                type="button"
                className="a-section__toggle"
                aria-expanded={isOpen}
                aria-controls={bodyId}
                onClick={() =>
                  setOpen((current) => {
                    const next = new Set(current);
                    if (next.has(section.key)) next.delete(section.key);
                    else next.add(section.key);
                    return next;
                  })
                }
              >
                <Icon name="chevron" size={16} />
                <span style={{ minWidth: 0 }}>
                  <span className="a-section__title">{t(section.label)}</span>
                  <span className="a-section__hint" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {first}
                  </span>
                </span>
              </button>
              <span className={cx('a-muted', 'a-section__count')}>
                {t('{n} {n|text|texts}', { n: section.fields.length })}
                {edited > 0 && ` · ${t('{n} edited', { n: edited })}`}
              </span>
            </header>
            {isOpen && (
              <div className="a-section__body" id={bodyId}>
                {fields.map((field) => (
                  <TextInput
                    key={field.path}
                    field={field}
                    strings={strings}
                    lang={lang}
                    onChange={onChange}
                    readOnly={readOnly}
                    error={errorPath === field.path ? errorMessage : undefined}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
