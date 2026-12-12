/**
 * Server entry: renders a URL to HTML and reports the head data the page declared through useSeo().
 * Used at build time by scripts/prerender.mjs and, when the admin panel is on, by the Node server
 * (server/render.ts), which first lays the published content over the built-in content.
 */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import App, { STATIC_PATHS } from './App';
import { applyContent } from './content';
import { CATEGORIES, LEGACY_REDIRECTS } from './data/catalog';
import { PHOTOS } from './data/photos';
import { SITE } from './data/site';
import { HeadCollector, type HeadData } from './hooks/useSeo';
import { DICTIONARIES, I18nProvider, LANGS, localePath, stripLang } from './i18n';

export function render(url: string): { html: string; head: HeadData | undefined } {
  const collector: { head?: HeadData } = {};
  const html = renderToString(
    <StrictMode>
      <HeadCollector value={collector}>
        <StaticRouter location={url}>
          <I18nProvider>
            <App />
          </I18nProvider>
        </StaticRouter>
      </HeadCollector>
    </StrictMode>,
  );
  if (collector.head) collector.head.path = stripLang(new URL(url, 'http://x').pathname);
  return { html, head: collector.head };
}

/** Every page of the site, without language prefix — for the catalogue as it stands now. */
export const paths = (): string[] => [...STATIC_PATHS, ...CATEGORIES.map((c) => `/products/${c.slug}`)];
export { applyContent, DICTIONARIES, LANGS, LEGACY_REDIRECTS, PHOTOS, SITE, localePath };
