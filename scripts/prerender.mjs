/**
 * Prerenders the public website after `vite build`:
 *   every page × every language → dist/<lang>/<path>.html with full HTML, title, description,
 *   canonical, hreflang and Open Graph tags; 404 pages; sitemap.xml; robots.txt; _headers;
 *   and redirects.json / _redirects for addresses from the previous site.
 *
 * Pages are written as <path>.html (dist/about.html, dist/ru/products/steel-pipes.html), which
 * static hosts such as Cloudflare Pages serve at the clean address /about, without a trailing slash.
 *
 * The HTML documents themselves are assembled by shared/page-html.ts (also used by the Node server).
 *
 * Absolute URLs need the public origin. For static hosting it is passed at build time
 * (SITE_ORIGIN=https://titan-metalls.pages.dev); otherwise URLs are written as __ORIGIN__ and the
 * Node server fills them in per request.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pageHtml, robotsTxt, sitemapXml } from '../shared/page-html.ts';
import { SECURITY_HEADERS } from '../shared/security.ts';

const DIST = path.resolve('dist');
const SSR = path.resolve('dist-ssr');
// Kept outside dist so it is never published.
const TEMPLATE_COPY = path.resolve('node_modules/.cache/prerender-template.html');

const ssr = await import(pathToFileURL(path.join(SSR, 'entry-server.js')).href);
const { LANGS, LEGACY_REDIRECTS, localePath } = ssr;
const PATHS = ssr.paths();

// The built index.html is the template; keep a pristine copy so the script can be re-run.
const built = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (built.includes('<!--app-->')) {
  fs.mkdirSync(path.dirname(TEMPLATE_COPY), { recursive: true });
  fs.writeFileSync(TEMPLATE_COPY, built);
}
const template = fs.readFileSync(TEMPLATE_COPY, 'utf8');

const ORIGIN = '__ORIGIN__';
const SITE_ORIGIN = (process.env.SITE_ORIGIN ?? '').replace(/\/+$/, '');
if (SITE_ORIGIN && !/^https:\/\/[a-z0-9.-]+$/i.test(SITE_ORIGIN)) {
  throw new Error(`SITE_ORIGIN must look like https://example.com — got ${SITE_ORIGIN}`);
}

const fontFile = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /^manrope-latin-wght-normal.*\.woff2$/.test(f));

const page = (url, lang, options = {}) => pageHtml(ssr, template, url, lang, { origin: ORIGIN, fontFile, ...options });

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, SITE_ORIGIN ? content.replaceAll(ORIGIN, SITE_ORIGIN) : content);
}

let count = 0;
for (const lang of LANGS) {
  for (const p of PATHS) {
    const url = localePath(lang, p);
    write(path.join(DIST, url === '/' ? 'index.html' : `${url.slice(1)}.html`), page(url, lang, { home: p === '/' }));
    count++;
  }
  const notFound = page(localePath(lang, '/404'), lang);
  write(path.join(DIST, lang === 'en' ? '404.html' : `${lang}/404.html`), notFound);
}

// Old addresses → new pages, in every language.
const redirects = {};
for (const [from, to] of Object.entries(LEGACY_REDIRECTS)) {
  for (const lang of LANGS) redirects[localePath(lang, from)] = localePath(lang, to);
}
write(path.join(DIST, 'redirects.json'), JSON.stringify(redirects, null, 2));
// The same rules for static hosts that read a _redirects file (Cloudflare Pages, Netlify).
// Unknown addresses need no rule: Cloudflare Pages serves the nearest 404.html (ru/404.html for /ru/…).
write(path.join(DIST, '_redirects'), Object.entries(redirects).map(([from, to]) => `${from}  ${to}  301`).join('\n') + '\n');

// Security headers for static hosting — the same list the Node server sends.
write(
  path.join(DIST, '_headers'),
  [
    '/*',
    ...Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`),
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '/images/*',
    '  Cache-Control: public, max-age=604800',
    '',
  ].join('\n'),
);

write(path.join(DIST, 'sitemap.xml'), sitemapXml(ssr, ORIGIN));
write(path.join(DIST, 'robots.txt'), robotsTxt(ssr, ORIGIN));

// The server entry and the page template stay in dist-ssr (never published): when the admin panel
// is on, the Node server renders pages with them so published edits show without a rebuild.
fs.writeFileSync(path.join(SSR, 'template.html'), template);
fs.writeFileSync(path.join(SSR, 'build.json'), JSON.stringify({ fontFile: fontFile ?? null }));

console.log(
  `[prerender] ${count} pages, 3 × 404, sitemap, robots, _headers, ${Object.keys(redirects).length} redirects — ` +
    (SITE_ORIGIN ? `origin ${SITE_ORIGIN}` : 'origin filled in by the server'),
);
