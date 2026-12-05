import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { SiteBundle, SiteContent } from '../shared/types.ts';
import { DIST_DIR } from './config.ts';
import { publishedContent } from './content.ts';

let template = { mtime: 0, html: '' };

function indexTemplate(): string {
  const file = path.join(DIST_DIR, 'index.html');
  const stat = fs.statSync(file);
  if (stat.mtimeMs !== template.mtime) template = { mtime: stat.mtimeMs, html: fs.readFileSync(file, 'utf8') };
  return template.html;
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Seo {
  status: number;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  image: string | null;
  canonical: string;
  noindex: boolean;
}

const ROUTE_PAGES: Record<string, string> = {
  '/': 'home',
  '/about': 'about',
  '/products': 'products',
  '/industries': 'industries',
  '/why-us': 'why',
  '/news': 'news',
  '/contacts': 'contacts',
};

/** Resolves status and meta tags for a public path, in the site's default language. */
export function seoFor(pathname: string, bundle: SiteBundle, origin: string): Seo {
  const s = bundle.settings;
  const suffix = (title: string) => (title ? `${title} — ${s.companyName}` : s.companyName);
  const clean = pathname.replace(/\/+$/, '') || '/';
  const base: Seo = {
    status: 200,
    title: s.seoTitle || s.companyName,
    description: s.seoDescription,
    ogTitle: '',
    ogDescription: '',
    image: null,
    canonical: `${origin}${clean}`,
    noindex: !s.indexing,
  };
  const pageKey = ROUTE_PAGES[clean];
  if (pageKey) {
    const page = bundle.pages[pageKey];
    if (!page) return { ...base, status: 404, title: suffix('404'), noindex: true };
    const title = pageKey === 'home' ? page.seo.title || base.title : suffix(page.seo.title);
    return {
      ...base,
      title,
      description: page.seo.description || base.description,
      ogTitle: page.seo.ogTitle || title,
      ogDescription: page.seo.ogDescription || page.seo.description || base.description,
      image: page.seo.ogImage?.src ?? page.sections[0]?.images[0]?.src ?? null,
      canonical: page.seo.canonical || base.canonical,
      noindex: base.noindex || page.seo.noindex,
    };
  }
  const product = /^\/products\/([^/]+)$/.exec(clean);
  if (product) {
    const p = bundle.products.find((x) => x.slug === product[1]);
    if (!p || !bundle.pages.products) return { ...base, status: 404, title: suffix('404'), noindex: true };
    return { ...base, title: suffix(p.seo.title || p.name), description: p.seo.description || p.short, image: p.image?.src ?? null };
  }
  const article = /^\/news\/([^/]+)$/.exec(clean);
  if (article) {
    const a = bundle.articles.find((x) => x.slug === article[1]);
    if (!a || !bundle.pages.news) return { ...base, status: 404, title: suffix('404'), noindex: true };
    return { ...base, title: suffix(a.seo.title || a.title), description: a.seo.description || a.excerpt, image: a.image?.src ?? null };
  }
  return { ...base, status: 404, title: suffix('404'), noindex: true };
}

let payload = { version: -1, json: '', gz: Buffer.alloc(0) };

/** The published content as JSON (and gzip), cached per content version. */
export function contentPayload(): { version: number; json: string; gz: Buffer } {
  const content: SiteContent = publishedContent();
  if (payload.version !== content.version) {
    const json = JSON.stringify(content);
    payload = { version: content.version, json, gz: zlib.gzipSync(json) };
  }
  return payload;
}

export function renderPublicPage(pathname: string, origin: string): { status: number; html: string } {
  const content = publishedContent();
  const bundle = content.bundles[content.bundles.en.settings.defaultLanguage] ?? content.bundles.en;
  const seo = seoFor(pathname, bundle, origin);
  const meta = [
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${seo.noindex ? 'noindex, nofollow' : 'index, follow'}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(bundle.settings.companyName)}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.ogTitle || seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.ogDescription || seo.description)}" />`,
    seo.image ? `<meta property="og:image" content="${escapeHtml(origin + seo.image)}" />` : '',
    bundle.settings.favicon ? `<link rel="icon" href="${escapeHtml(bundle.settings.favicon.srcSet.split(' ')[0])}" />` : `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
  ].filter(Boolean);
  const data = contentPayload().json.replace(/</g, '\\u003c');
  let html = indexTemplate()
    .replace(/<html lang="[^"]*"/, `<html lang="${bundle.lang}"`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(seo.title)}</title>`)
    // Drop the build's static meta tags; the per-route set below replaces them.
    .replace(/\s*<meta (name="(description|robots)"|property="og:[^"]+")[\s\S]*?\/>/g, '')
    .replace(/\s*<link rel="icon"[^>]*>/, '');
  html = html.replace('</head>', `    ${meta.join('\n    ')}\n    <script id="__TM_CONTENT__" type="application/json">${data}</script>\n  </head>`);
  return { status: seo.status, html };
}

export function robotsTxt(): string {
  const indexing = publishedContent().bundles.en.settings.indexing;
  return indexing ? 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n' : 'User-agent: *\nDisallow: /\n';
}
