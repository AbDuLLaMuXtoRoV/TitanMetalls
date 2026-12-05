/**
 * Server entry used only at build time by scripts/prerender.mjs: renders a URL to HTML and
 * reports the head data the page declared through useSeo().
 */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import App, { STATIC_PATHS } from './App';
import { CATEGORIES, LEGACY_REDIRECTS } from './data/catalog';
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

export const PATHS = [...STATIC_PATHS, ...CATEGORIES.map((c) => `/products/${c.slug}`)];
export { DICTIONARIES, LANGS, LEGACY_REDIRECTS, SITE, localePath };
