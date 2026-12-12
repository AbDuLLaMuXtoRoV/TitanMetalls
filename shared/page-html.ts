/**
 * Turns a rendered page into the complete HTML document: <title>, description, canonical,
 * hreflang and Open Graph tags; plus sitemap.xml and robots.txt.
 *
 * One implementation for both producers of pages:
 *   - scripts/prerender.mjs, at build time, for static hosting;
 *   - server/render.ts, per request, when the admin panel is on.
 * Absolute URLs are written with the given origin (the literal __ORIGIN__ when the Node server
 * fills it in per request).
 */
import type { SiteOverlay } from './overlay.ts';

type Lang = 'en' | 'ru' | 'uz';

export interface HeadData {
  title: string;
  description: string;
  lang: Lang;
  path: string;
  noindex: boolean;
  image: string;
}

interface DictionaryLike {
  meta: { locale: string };
  company: { legalName: string; description: string; address: string };
}

/** What the built server entry (src/entry-server.tsx) exports. */
export interface Ssr {
  render(url: string): { html: string; head: HeadData | undefined };
  paths(): string[];
  applyContent(overlay: SiteOverlay | null): void;
  LANGS: readonly Lang[];
  DICTIONARIES: Record<Lang, DictionaryLike>;
  SITE: {
    brand: string;
    indexable: boolean;
    phone: { href: string };
    telegram: { href: string };
    telegramChannel: { href: string };
    yandexMaps: { href: string; lat: number; lon: number };
  };
  PHOTOS: Record<string, { base: string; widths: readonly number[] }>;
  LEGACY_REDIRECTS: Record<string, string>;
  localePath(lang: Lang, path: string): string;
}

export interface PageOptions {
  /** Origin for absolute URLs. */
  origin: string;
  /** File name of the main font in dist/assets, preloaded when known. */
  fontFile?: string;
  /** The homepage also preloads its hero photograph and carries the organisation data. */
  home?: boolean;
}

const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Open Graph wants language_REGION: "uz-Latn-UZ" becomes "uz_UZ". */
const ogLocale = (locale: string) => {
  const parts = locale.split('-');
  return parts.length > 1 ? `${parts[0]}_${parts.at(-1)}` : locale;
};

function headTags(ssr: Ssr, head: HeadData, lang: Lang, { origin, fontFile, home }: PageOptions): string {
  const { DICTIONARIES, LANGS, SITE, PHOTOS, localePath } = ssr;
  const t = DICTIONARIES[lang];
  const url = origin + localePath(lang, head.path);
  const robots = SITE.indexable && !head.noindex ? 'index, follow' : 'noindex, nofollow';
  const tags = [
    `<title>${esc(head.title)}</title>`,
    `<meta name="description" content="${esc(head.description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${origin}${localePath(l, head.path)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${origin}${head.path}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(SITE.brand)}" />`,
    `<meta property="og:locale" content="${ogLocale(t.meta.locale)}" />`,
    `<meta property="og:title" content="${esc(head.title)}" />`,
    `<meta property="og:description" content="${esc(head.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${origin}${esc(head.image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  if (fontFile) tags.push(`<link rel="preload" href="/assets/${fontFile}" as="font" type="font/woff2" crossorigin />`);
  if (home) {
    const hero = PHOTOS['hero-pipes'];
    if (hero) {
      const file = (w: number) => `${hero.base}-${w}.webp`;
      const main = hero.widths[1] ?? hero.widths[0];
      tags.push(
        `<link rel="preload" as="image" href="${file(main)}" imagesrcset="${hero.widths.map((w) => `${file(w)} ${w}w`).join(', ')}" imagesizes="100vw" fetchpriority="high" />`,
      );
    }
    // Organisation facts the company has confirmed — nothing more.
    const org = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE.brand,
      legalName: t.company.legalName,
      url: origin + localePath(lang, '/'),
      logo: `${origin}/favicon.svg`,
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

/**
 * The full HTML of one page. `template` is the built index.html (with its `<!--app-->` and
 * `<!--seo:start-->…<!--seo:end-->` markers). An overlay, when given, is embedded for the browser.
 */
export function pageHtml(ssr: Ssr, template: string, url: string, lang: Lang, options: PageOptions, embed?: SiteOverlay | null): string {
  const { html, head } = ssr.render(url);
  if (!head) throw new Error(`No head data for ${url} — the page must call useSeo().`);
  let out = template
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, () => headTags(ssr, head, lang, options).trimStart())
    .replace('<!--app-->', () => html);
  if (embed) {
    const json = JSON.stringify(embed).replace(/</g, '\\u003c');
    out = out.replace('</body>', () => `  <script id="__TM_CONTENT__" type="application/json">${json}</script>\n  </body>`);
  }
  return out;
}

export function sitemapXml(ssr: Ssr, origin: string): string {
  const { LANGS, localePath } = ssr;
  const urls = ssr
    .paths()
    .map((p) => {
      const alternates = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${origin}${localePath(l, p)}"/>`).join('\n');
      return LANGS.map((l) => `  <url>\n    <loc>${origin}${localePath(l, p)}</loc>\n${alternates}\n  </url>`).join('\n');
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(ssr: Ssr, origin: string): string {
  return ssr.SITE.indexable
    ? `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`
    : `# Demonstration build — not for search engines.\nUser-agent: *\nDisallow: /\n`;
}
