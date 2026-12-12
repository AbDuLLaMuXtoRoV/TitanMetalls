/**
 * Lays content published through the admin panel over the website's built-in content.
 *
 * The site's components read the dictionaries, company facts, catalogue and photographs as plain
 * imported data. Published changes arrive as one overlay (shared/overlay.ts) and are written into
 * that data here, once, before anything renders:
 *   - in the browser, from the copy embedded in the page (main.tsx);
 *   - on the server, before each page is rendered (entry-server.tsx).
 * Without an overlay — static hosting, or nothing published yet — the built-in content is used as is.
 */
import { emptyOverlay, parseMapsUrl, phoneHref, type SiteOverlay } from '../shared/overlay';
import { CATEGORIES, GROUPS, USES, type Category } from './data/catalog';
import { PHOTOS } from './data/photos';
import { SITE } from './data/site';
import { DICTIONARIES, LANGS } from './i18n';
import { resetSearch } from './lib/search';

/** The built-in content, kept so a new overlay always starts from it. */
const BASE = structuredClone({ dictionaries: DICTIONARIES, site: SITE, categories: CATEGORIES, photos: PHOTOS });

const GLYPHS = new Set(BASE.categories.map((c) => c.glyph));
const PARAMS = new Set(Object.keys(BASE.dictionaries.en.params));

/** Writes `value` at a dotted path, only where the built-in content already has a text there. */
function setText(root: unknown, path: string, value: string): void {
  const parts = path.split('.');
  let node = root as Record<string, unknown> | undefined;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = node?.[parts[i]];
    if (!next || typeof next !== 'object') return;
    node = next as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (node && typeof node[last] === 'string') node[last] = value;
}

function handle(value: string): { handle: string; href: string } {
  const name = value.replace(/^@/, '');
  return { handle: `@${name}`, href: `https://t.me/${name}` };
}

export function applyContent(overlay: SiteOverlay | null | undefined): void {
  const o = overlay ?? emptyOverlay();

  /* texts */
  for (const lang of LANGS) {
    const dictionary = structuredClone(BASE.dictionaries[lang]);
    for (const [path, value] of Object.entries(o.strings[lang] ?? {})) setText(dictionary, path, value);
    DICTIONARIES[lang] = dictionary;
  }

  /* company facts */
  Object.assign(SITE, structuredClone(BASE.site));
  const s = o.site;
  if (s.phone) SITE.phone = { display: s.phone, href: phoneHref(s.phone) };
  if (s.jobsPhone) SITE.jobsPhone = { display: s.jobsPhone, href: phoneHref(s.jobsPhone) };
  if (s.email !== undefined) SITE.email = s.email;
  if (s.telegram) SITE.telegram = handle(s.telegram);
  if (s.telegramChannel) SITE.telegramChannel = handle(s.telegramChannel);
  if (s.taxId !== undefined) SITE.taxId = s.taxId;
  if (s.priceListDate) SITE.priceListDate = s.priceListDate;
  if (typeof s.yearsOnMarket === 'number') SITE.yearsOnMarket = s.yearsOnMarket;
  if (typeof s.indexable === 'boolean') SITE.indexable = s.indexable;
  const maps = s.mapsUrl ? parseMapsUrl(s.mapsUrl) : null;
  if (maps && s.mapsUrl) SITE.yandexMaps = { ...SITE.yandexMaps, ...maps, href: s.mapsUrl };
  if (typeof s.mapsLat === 'number') SITE.yandexMaps.lat = s.mapsLat;
  if (typeof s.mapsLon === 'number') SITE.yandexMaps.lon = s.mapsLon;

  /* photographs */
  for (const key of Object.keys(PHOTOS)) delete PHOTOS[key];
  Object.assign(PHOTOS, structuredClone(BASE.photos), o.photos);

  /* catalogue */
  const bySlug = new Map<string, Category>(BASE.categories.map((c) => [c.slug, { ...c }]));
  for (const p of Object.values(o.products)) {
    const builtIn = bySlug.get(p.slug);
    const image = `cat-${p.slug}`;
    if (!PHOTOS[image]) continue; // a category without a photograph cannot be shown
    bySlug.set(p.slug, {
      slug: p.slug,
      group: (GROUPS as string[]).includes(p.group) ? (p.group as Category['group']) : (builtIn?.group ?? 'pipeline'),
      image,
      focus: p.focus || undefined,
      glyph: GLYPHS.has(p.glyph as Category['glyph']) ? (p.glyph as Category['glyph']) : (builtIn?.glyph ?? 'pipe'),
      uses: p.uses.filter((u) => (USES as string[]).includes(u)) as Category['uses'],
      params: p.params.filter((k) => PARAMS.has(k)) as Category['params'],
      sizeTable: builtIn?.sizeTable,
    });
    for (const lang of LANGS) {
      const t = p.tr[lang];
      const dictionary = DICTIONARIES[lang] as unknown as { products: Record<string, unknown>; images: Record<string, string> };
      dictionary.products[p.slug] = { name: t.name, short: t.short, lead: t.lead, body: t.body, keywords: t.keywords };
      if (t.imageAlt) dictionary.images[image] = t.imageAlt;
    }
  }
  const order = o.order ?? BASE.categories.map((c) => c.slug);
  CATEGORIES.length = 0;
  for (const slug of order) {
    const category = bySlug.get(slug);
    if (category) CATEGORIES.push(category);
  }

  resetSearch();
}

/** The overlay the server embedded in this page, if any. */
export function embeddedContent(): SiteOverlay | null {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById('__TM_CONTENT__');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as SiteOverlay;
  } catch {
    return null;
  }
}
