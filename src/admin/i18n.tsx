/**
 * Admin interface language: English, Russian or Uzbek (Latin, amended 2026 alphabet).
 *
 * Every English text in the admin is its own key: `t('Save draft')`. The Russian and Uzbek
 * dictionaries in ./locales map those English texts to translations. Texts that come from the
 * server (page and section names, field labels, error messages) are passed through `t()` too, so
 * the server stays English and the translation happens here.
 *
 * - Values: `t('Saved {time} by {name}', { time, name })`.
 * - Plurals: `{n|text|texts}`; each language lists its own forms in the order of
 *   Intl.PluralRules categories (English one/other, Russian one/few/many, Uzbek one/other).
 * - Server texts with values inside (“Phone: enter the number…”) are matched against the keys
 *   that contain {placeholders}; the values found are translated too when they are known texts.
 * - Field labels such as “Step 2 · Heading” are translated part by part.
 *
 * A text with no translation is shown in English and recorded in `window.__adminI18nMisses`.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { RU } from './locales/ru';
import { UZ } from './locales/uz';

export type AdminLang = 'en' | 'ru' | 'uz';
export const ADMIN_LANGS: { code: AdminLang; short: string; name: string }[] = [
  { code: 'en', short: 'EN', name: 'English' },
  { code: 'ru', short: 'RU', name: 'Русский' },
  { code: 'uz', short: 'UZ', name: 'Oʻzbekcha' },
];

type Vars = Record<string, string | number | null | undefined>;

const DICTS: Record<Exclude<AdminLang, 'en'>, Record<string, string>> = { ru: RU, uz: UZ };
const LOCALES: Record<AdminLang, string> = { en: 'en-GB', ru: 'ru-RU', uz: 'uz-Latn-UZ' };
const PLURAL_ORDER: Record<AdminLang, Intl.LDMLPluralRule[]> = { en: ['one', 'other'], ru: ['one', 'few', 'many'], uz: ['one', 'other'] };
const STORAGE_KEY = 'titan-admin-lang';

function initialLang(): AdminLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ru' || saved === 'uz') return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = typeof navigator === 'undefined' ? '' : navigator.language.toLowerCase();
  if (nav.startsWith('ru')) return 'ru';
  if (nav.startsWith('uz')) return 'uz';
  return 'en';
}

let current: AdminLang = initialLang();

/** The language in use, for code outside React components. */
export function adminLang(): AdminLang {
  return current;
}

/** Locale for Intl date and number formatting in the current language. */
export function adminLocale(): string {
  return LOCALES[current];
}

/* ---------------------------------------------------------------- matching */

interface Template {
  re: RegExp;
  names: string[];
  translation: string;
}
const templates = new Map<AdminLang, Template[]>();

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Keys with {placeholders}, compiled once per language for matching texts sent by the server. */
function templatesFor(lang: Exclude<AdminLang, 'en'>): Template[] {
  let list = templates.get(lang);
  if (list) return list;
  list = [];
  for (const [key, translation] of Object.entries(DICTS[lang])) {
    if (!/\{\w+\}/.test(key)) continue;
    const names: string[] = [];
    // Plural markers in the English key ({n|a|b}) cannot be matched back from finished text; skip those keys.
    if (/\{\w+\|/.test(key)) continue;
    const source = key
      .split(/(\{\w+\})/)
      .map((part) => {
        const m = part.match(/^\{(\w+)\}$/);
        if (!m) return escapeRe(part);
        names.push(m[1]);
        return m[1] === 'n' ? '(-?\\d+(?:[.,]\\d+)?)' : '(.+?)';
      })
      .join('');
    list.push({ re: new RegExp(`^${source}$`, 's'), names, translation });
  }
  // Longer, more specific keys first.
  list.sort((a, b) => b.re.source.length - a.re.source.length);
  templates.set(lang, list);
  return list;
}

const misses = new Set<string>();
function recordMiss(text: string) {
  if (misses.has(text)) return;
  misses.add(text);
  if (typeof window !== 'undefined') (window as unknown as { __adminI18nMisses?: string[] }).__adminI18nMisses = [...misses];
}

function lookup(lang: Exclude<AdminLang, 'en'>, text: string, depth = 0): string | undefined {
  const dict = DICTS[lang];
  const exact = dict[text];
  if (exact !== undefined) return exact;
  if (depth > 3 || !text.trim()) return undefined;
  // “Step 2 · Heading”: translate each part.
  if (text.includes(' · ')) {
    const parts = text.split(' · ').map((p) => lookup(lang, p, depth + 1));
    if (parts.every((p) => p !== undefined)) return parts.join(' · ');
  }
  for (const tpl of templatesFor(lang)) {
    const m = text.match(tpl.re);
    if (!m) continue;
    const values: Record<string, string> = {};
    tpl.names.forEach((name, i) => {
      const raw = m[i + 1];
      values[name] = lookup(lang, raw, depth + 1) ?? raw;
    });
    return tpl.translation.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
  }
  return undefined;
}

const translatedValues = new Map<AdminLang, Set<string>>();
function isTranslated(lang: Exclude<AdminLang, 'en'>, text: string): boolean {
  let values = translatedValues.get(lang);
  if (!values) {
    values = new Set(Object.values(DICTS[lang]));
    translatedValues.set(lang, values);
  }
  if (values.has(text)) return true;
  // Filled-in Russian text has Cyrillic letters and no English words.
  return lang === 'ru' && /[а-яё]/i.test(text) && !/[a-z]{3,}/i.test(text.replace(/TITAN METALLS|Telegram|\S+@\S+/g, ''));
}

function fill(lang: AdminLang, text: string, vars?: Vars): string {
  return text.replace(/\{(\w+)(?:\|([^}]*))?\}/g, (all, name: string, forms?: string) => {
    const value = vars?.[name];
    if (forms !== undefined) {
      const n = Number(value);
      const options = forms.split('|');
      const category = new Intl.PluralRules(LOCALES[lang]).select(Number.isFinite(n) ? n : 0);
      const index = PLURAL_ORDER[lang].indexOf(category);
      return options[index >= 0 ? index : options.length - 1] ?? options[options.length - 1] ?? '';
    }
    if (value === undefined || value === null) return all;
    return String(value);
  });
}

/** Translates an English admin text into the given language; values fill {placeholders}. */
export function translate(lang: AdminLang, text: string, vars?: Vars): string {
  if (lang === 'en') return fill(lang, text, vars);
  const found = lookup(lang, text);
  if (found === undefined) {
    // Text that was already translated (an error message translated when it was created) stays as it is.
    if (isTranslated(lang, text)) return fill(lang, text, vars);
    recordMiss(text);
    return fill('en', text, vars);
  }
  return fill(lang, found, vars);
}

/**
 * Marks an English text kept in a constant or map and translated later with `t(value)`.
 * It returns the text unchanged; it only lets the key check find it.
 */
export const msg = (text: string): string => text;

/** Translation for code outside components (API errors, helpers). Components use `useT()`. */
export function tr(text: string, vars?: Vars): string {
  return translate(current, text, vars);
}

/* ---------------------------------------------------------------- React */

type TFn = (text: string, vars?: Vars) => string;
interface I18nValue {
  lang: AdminLang;
  setLang: (lang: AdminLang) => void;
  t: TFn;
}

const I18nContext = createContext<I18nValue>({ lang: current, setLang: () => {}, t: (text, vars) => translate(current, text, vars) });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AdminLang>(current);
  const setLang = useCallback((next: AdminLang) => {
    current = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
    document.documentElement.lang = next;
    setLangState(next);
  }, []);
  const value = useMemo<I18nValue>(() => {
    current = lang;
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    return { lang, setLang, t: (text, vars) => translate(lang, text, vars) };
  }, [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** `const { t, lang } = useT();` — re-renders the component when the language changes. */
export function useT(): I18nValue {
  return useContext(I18nContext);
}

/** EN / RU / UZ switch for the admin interface (not the website content). */
export function LangSwitch({ className }: { className?: string }) {
  const { lang, setLang, t } = useT();
  return (
    <div className={`a-seg a-langswitch${className ? ` ${className}` : ''}`} role="group" aria-label={t('Admin panel language')}>
      {ADMIN_LANGS.map((l) => (
        <button key={l.code} type="button" aria-pressed={lang === l.code} title={l.name} lang={l.code} onClick={() => setLang(l.code)}>
          {l.short}
        </button>
      ))}
    </div>
  );
}
