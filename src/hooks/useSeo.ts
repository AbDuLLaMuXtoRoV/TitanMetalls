import { createContext, useContext, useEffect } from 'react';
import { photoUrl } from '../data/photos';
import { SITE } from '../data/site';
import { LANGS, localePath, stripLang, useI18n, type Lang } from '../i18n';

export interface HeadData {
  title: string;
  description: string;
  lang: Lang;
  /** Site path without the language prefix ("/products/steel-pipes"). */
  path: string;
  noindex: boolean;
  /** Absolute path of the social preview image. */
  image: string;
}

/**
 * During prerendering the page writes its head data here (effects never run on the server);
 * the prerender script turns it into <title>, meta, canonical and hreflang tags.
 */
export const HeadCollector = createContext<{ head?: HeadData } | null>(null);

interface SeoInput {
  title: string;
  description: string;
  /** The title is complete as given (homepage) — no company-name suffix. */
  raw?: boolean;
  noindex?: boolean;
  image?: string;
}

export function fullTitle(title: string, raw?: boolean): string {
  return raw ? title : `${title} — ${SITE.brand}`;
}

function setMeta(selector: string, attr: 'content' | 'href', value: string) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

/** Keeps the document head in step with client-side navigation; the first response already carries it. */
export function useSeo({ title, description, raw, noindex = false, image = photoUrl('hero-pipes', 1600) }: SeoInput) {
  const { lang } = useI18n();
  const collector = useContext(HeadCollector);
  const titleText = fullTitle(title, raw);

  if (collector && typeof window === 'undefined') {
    // The path is filled in by the prerender script, which knows the URL it rendered.
    collector.head = { title: titleText, description, lang, path: '', noindex, image };
  }

  useEffect(() => {
    const origin = window.location.origin;
    const bare = stripLang(window.location.pathname);
    document.title = titleText;
    setMeta('meta[name="description"]', 'content', description);
    setMeta('meta[property="og:title"]', 'content', titleText);
    setMeta('meta[property="og:description"]', 'content', description);
    setMeta('meta[property="og:url"]', 'content', origin + localePath(lang, bare));
    setMeta('meta[property="og:image"]', 'content', origin + image);
    setMeta('meta[name="robots"]', 'content', SITE.indexable && !noindex ? 'index, follow' : 'noindex, nofollow');
    setMeta('link[rel="canonical"]', 'href', origin + localePath(lang, bare));
    for (const l of LANGS) setMeta(`link[rel="alternate"][hreflang="${l}"]`, 'href', origin + localePath(l, bare));
    setMeta('link[rel="alternate"][hreflang="x-default"]', 'href', origin + bare);
  }, [titleText, description, lang, noindex, image]);
}
