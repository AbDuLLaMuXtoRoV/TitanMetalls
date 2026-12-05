/**
 * Prerenders the public website after `vite build`:
 *   every page × every language → dist/<lang>/<path>.html with full HTML, title, description,
 *   canonical, hreflang and Open Graph tags; 404 pages; sitemap.xml; robots.txt; _headers;
 *   and redirects.json / _redirects for addresses from the previous site.
 *
 * Pages are written as <path>.html (dist/about.html, dist/ru/products/steel-pipes.html), which
 * static hosts such as Cloudflare Pages serve at the clean address /about, without a trailing slash.
 *
 * Absolute URLs need the public origin. For static hosting it is passed at build time
 * (SITE_ORIGIN=https://titan-metalls.pages.dev); otherwise URLs are written as __ORIGIN__ and the
 * Node server fills them in per request.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SECURITY_HEADERS } from '../shared/security.ts';

const DIST = path.resolve('dist');
const SSR = path.resolve('dist-ssr');
// Kept outside dist so it is never published.
const TEMPLATE_COPY = path.resolve('node_modules/.cache/prerender-template.html');

const { render, PATHS, LANGS, DICTIONARIES, SITE, LEGACY_REDIRECTS, localePath } = await import(
  pathToFileURL(path.join(SSR, 'entry-server.js')).href
);

// The built index.html is the template; keep a pristine copy so the script can be re-run.
const built = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (built.includes('<!--app-->')) {
  fs.mkdirSync(path.dirname(TEMPLATE_COPY), { recursive: true });
  fs.writeFileSync(TEMPLATE_COPY, built);
}
const template = fs.readFileSync(TEMPLATE_COPY, 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ORIGIN = '__ORIGIN__';
const SITE_ORIGIN = (process.env.SITE_ORIGIN ?? '').replace(/\/+$/, '');
if (SITE_ORIGIN && !/^https:\/\/[a-z0-9.-]+$/i.test(SITE_ORIGIN)) {
  throw new Error(`SITE_ORIGIN must look like https://example.com — got ${SITE_ORIGIN}`);
}

const fontFile = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /^manrope-latin-wght-normal.*\.woff2$/.test(f));

function headTags(head, lang, { home }) {
  const t = DICTIONARIES[lang];
  const url = ORIGIN + localePath(lang, head.path);
  const robots = SITE.indexable && !head.noindex ? 'index, follow' : 'noindex, nofollow';
  const tags = [
    `<title>${esc(head.title)}</title>`,
    `<meta name="description" content="${esc(head.description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${localePath(l, head.path)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${ORIGIN}${head.path}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(SITE.brand)}" />`,
    `<meta property="og:locale" content="${t.meta.locale.replace('-', '_')}" />`,
    `<meta property="og:title" content="${esc(head.title)}" />`,
    `<meta property="og:description" content="${esc(head.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${ORIGIN}${head.image}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  if (fontFile) tags.push(`<link rel="preload" href="/assets/${fontFile}" as="font" type="font/woff2" crossorigin />`);
  if (home) {
    tags.push(
      `<link rel="preload" as="image" href="/images/hero-pipes-1600.webp" imagesrcset="/images/hero-pipes-960.webp 960w, /images/hero-pipes-1600.webp 1600w, /images/hero-pipes-2400.webp 2400w" imagesizes="100vw" fetchpriority="high" />`,
    );
    // Organisation facts the company has confirmed — nothing more.
    const org = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE.brand,
      legalName: t.company.legalName,
      url: ORIGIN + localePath(lang, '/'),
      logo: `${ORIGIN}/favicon.svg`,
      telephone: SITE.phone.href.replace('tel:', ''),
      description: t.company.description,
      address: {
        '@type': 'PostalAddress',
        // The English address starts with street and district in every language's markup.
        streetAddress: DICTIONARIES.en.company.address.split(',').slice(0, 2).join(',').trim(),
        addressLocality: 'Tashkent',
        addressCountry: 'UZ',
      },
      geo: { '@type': 'GeoCoordinates', latitude: SITE.yandexMaps.lat, longitude: SITE.yandexMaps.lon },
      hasMap: SITE.yandexMaps.href,
      sameAs: [SITE.telegram.href, SITE.telegramChannel.href],
    };
    tags.push(`<script type="application/ld+json">${JSON.stringify(org).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.map((tag) => `    ${tag}`).join('\n');
}

function page(url, lang, options = {}) {
  const { html, head } = render(url);
  if (!head) throw new Error(`No head data for ${url} — the page must call useSeo().`);
  return template
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, headTags(head, lang, options).trimStart())
    .replace('<!--app-->', html);
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, SITE_ORIGIN ? content.replaceAll(ORIGIN, SITE_ORIGIN) : content);
}

let count = 0;
const sitemap = [];
for (const lang of LANGS) {
  for (const p of PATHS) {
    const url = localePath(lang, p);
    write(path.join(DIST, url === '/' ? 'index.html' : `${url.slice(1)}.html`), page(url, lang, { home: p === '/' }));
    count++;
    if (lang === 'en') sitemap.push(p);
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

const urls = sitemap
  .map((p) => {
    const alternates = LANGS.map(
      (l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${localePath(l, p)}"/>`,
    ).join('\n');
    return LANGS.map((l) => `  <url>\n    <loc>${ORIGIN}${localePath(l, p)}</loc>\n${alternates}\n  </url>`).join('\n');
  })
  .join('\n');
write(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
);
write(
  path.join(DIST, 'robots.txt'),
  SITE.indexable
    ? `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${ORIGIN}/sitemap.xml\n`
    : `# Demonstration build — not for search engines.\nUser-agent: *\nDisallow: /\n`,
);

fs.rmSync(SSR, { recursive: true, force: true });
console.log(
  `[prerender] ${count} pages, 3 × 404, sitemap, robots, _headers, ${Object.keys(redirects).length} redirects — ` +
    (SITE_ORIGIN ? `origin ${SITE_ORIGIN}` : 'origin filled in by the server'),
);
