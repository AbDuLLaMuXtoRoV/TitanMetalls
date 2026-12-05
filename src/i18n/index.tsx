import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { en } from './dictionaries/en';
import { ru } from './dictionaries/ru';
import { uz } from './dictionaries/uz';
import { fill, langFromPath, localePath, stripLang, type Dictionary, type Lang } from './types';

export { DEFAULT_LANG, LANGS, fill, isLang, langFromPath, localePath, stripLang, type Dictionary, type Lang } from './types';

export const DICTIONARIES: Record<Lang, Dictionary> = { en, ru, uz };

type PluralForms = { one: string; few: string; many: string; other: string };

interface I18nValue {
  lang: Lang;
  t: Dictionary;
  /** A site path in the active language. */
  path: (to: string) => string;
  /** The current page in another language (keeps query and hash). */
  pathIn: (lang: Lang) => string;
  formatDate: (iso: string) => string;
  plural: (forms: PluralForms, n: number) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** Reads the language from the URL prefix; must sit inside the router. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const lang = langFromPath(pathname);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nValue>(() => {
    const t = DICTIONARIES[lang];
    const rules = new Intl.PluralRules(t.meta.locale);
    const bare = stripLang(pathname);
    return {
      lang,
      t,
      path: (to) => localePath(lang, to),
      pathIn: (next) => localePath(next, bare) + search + hash,
      formatDate: (iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        return fill(t.meta.dateFormat, { d, m: t.meta.months[m - 1] ?? '', y });
      },
      plural: (forms, n) => fill(forms[rules.select(n) as keyof PluralForms] ?? forms.other, { n }),
    };
  }, [lang, pathname, search, hash]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
