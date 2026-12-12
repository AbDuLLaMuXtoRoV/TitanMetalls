/**
 * Renders the public pages on the server, from the built-in content plus whatever is published in
 * the admin panel. Used only when the admin panel is on; otherwise the server sends the files
 * prerendered at build time.
 *
 * The renderer is the site's own server entry, built by `npm run build` into dist-ssr
 * (src/entry-server.tsx), together with the page template. If that build is missing the server
 * falls back to the prerendered files and says so in the log.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isEmptyOverlay, type SiteOverlay } from '../shared/overlay.ts';
import { pageHtml, robotsTxt, sitemapXml, type Ssr } from '../shared/page-html.ts';
import { ADMIN_ENABLED, ADMIN_KEY, ROOT } from './config.ts';
import { draftOverlay, publishedOverlay } from './site-docs.ts';

type Lang = 'en' | 'ru' | 'uz';
const ORIGIN = '__ORIGIN__';
const SSR_DIR = path.join(ROOT, 'dist-ssr');

interface Renderer {
  ssr: Ssr;
  template: string;
  fontFile?: string;
}

async function load(): Promise<Renderer | null> {
  if (!ADMIN_ENABLED) return null;
  try {
    const ssr = (await import(pathToFileURL(path.join(SSR_DIR, 'entry-server.js')).href)) as Ssr;
    const template = fs.readFileSync(path.join(SSR_DIR, 'template.html'), 'utf8');
    const build = JSON.parse(fs.readFileSync(path.join(SSR_DIR, 'build.json'), 'utf8')) as { fontFile?: string | null };
    if (typeof ssr.render !== 'function' || typeof ssr.applyContent !== 'function') throw new Error('dist-ssr is from an older build');
    return { ssr, template, fontFile: build.fontFile ?? undefined };
  } catch (error) {
    console.error(`[render] ${(error as Error).message}`);
    console.error('[render] Pages are served as built; edits published in the admin panel will not show. Run `npm run build` and restart.');
    return null;
  }
}

const renderer = await load();

/** True when pages are rendered from published content (the admin panel is on and the build is present). */
export const liveRendering = renderer !== null;

/** Which overlay the renderer's content currently reflects: a published version number, or 'draft'. */
let applied: number | 'draft' | null = null;

function use(overlay: SiteOverlay): Ssr {
  const { ssr } = renderer!;
  const tag = overlay.preview ? 'draft' : overlay.version;
  // A draft is assembled fresh on every preview, so it is always applied again.
  if (applied !== tag || tag === 'draft') {
    ssr.applyContent(overlay);
    applied = tag;
  }
  return ssr;
}

function langOf(pathname: string): Lang {
  const first = pathname.split('/')[1];
  return first === 'ru' || first === 'uz' ? first : 'en';
}

function build(pathname: string, overlay: SiteOverlay): { status: 200 | 404; html: string } {
  const { template, fontFile } = renderer!;
  const ssr = use(overlay);
  const lang = langOf(pathname);
  const bare = lang === 'en' ? pathname : pathname.slice(lang.length + 1) || '/';
  const known = ssr.paths().includes(bare);
  const url = known ? pathname : ssr.localePath(lang, '/404');
  const embed = isEmptyOverlay(overlay) ? null : overlay;
  const html = pageHtml(ssr, template, url, lang, { origin: ORIGIN, fontFile, home: known && bare === '/' }, embed);
  return { status: known ? 200 : 404, html };
}

let cacheVersion = -1;
const cache = new Map<string, { status: 200 | 404; html: string }>();

/** A page of the live website. Absolute URLs are written as __ORIGIN__ for the caller to fill in. */
export function renderPage(pathname: string): { status: 200 | 404; html: string } {
  const overlay = publishedOverlay();
  if (cacheVersion !== overlay.version) {
    cache.clear();
    cacheVersion = overlay.version;
  }
  let page = cache.get(pathname);
  if (!page) {
    page = build(pathname, overlay);
    // Unknown addresses all get the same page; remember only real ones so the cache stays small.
    if (page.status === 200) cache.set(pathname, page);
  }
  return page;
}

/** The same page from the saved drafts — for signed-in editors only (the caller checks). */
export function renderPreview(pathname: string): { status: 200 | 404; html: string } {
  return build(pathname, draftOverlay());
}

export function renderSitemap(): string {
  return sitemapXml(use(publishedOverlay()), ORIGIN);
}

export function renderRobots(): string {
  const text = robotsTxt(use(publishedOverlay()), ORIGIN);
  // Behind a private link the panel answers "not found" anyway; naming it here would only point at it.
  return ADMIN_KEY ? text.replace('Disallow: /admin\n', '') : text;
}
