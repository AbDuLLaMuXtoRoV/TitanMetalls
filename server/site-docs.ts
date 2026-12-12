/**
 * The website's editable content.
 *
 * The public website ships with complete built-in content: the dictionaries (every text, in three
 * languages), the company facts, the catalogue and the photographs. The admin panel edits that
 * content as documents — a page's texts, a product category, the site photographs, the company
 * settings — and this module:
 *   - describes each document (its fields, labels and built-in values);
 *   - validates what the admin sends, and stores only what differs from the built-in content;
 *   - keeps a draft and a published copy of each document, with a history of publishes;
 *   - merges the documents into the overlay the website lays over its built-in content
 *     (shared/overlay.ts) — the published one for visitors, the draft one for previews.
 */
import { emptyOverlay, parseMapsUrl, type OverlayPhoto, type OverlayProduct, type OverlaySite, type SiteOverlay } from '../shared/overlay.ts';
import {
  LANGS,
  SLUG_RE,
  paragraphs,
  type DocMeta,
  type Localized,
  type PageInfo,
  type PhotoSlot,
  type PhotosSnap,
  type ProductOptions,
  type ProductSnap,
  type Lang,
  type ProductText,
  type SettingsSnap,
  type SettingsValues,
  type TextFieldDef,
  type TextSectionDef,
  type TextSnap,
} from '../shared/types.ts';
import { CATEGORIES, GROUPS, USES } from '../src/data/catalog.ts';
import { IMAGES } from '../src/data/images.ts';
import { SITE } from '../src/data/site.ts';
import { en } from '../src/i18n/dictionaries/en.ts';
import { ru } from '../src/i18n/dictionaries/ru.ts';
import { uz } from '../src/i18n/dictionaries/uz.ts';
import { all, get, meta, now, run, setMeta, tx } from './db.ts';
import { broadcast } from './events.ts';
import { mediaRefs } from './media.ts';

export class ValidationError extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

/* ================================================================== built-in content */

function flatten(node: unknown, prefix: string, out: Record<string, string>): Record<string, string> {
  if (typeof node === 'string') out[prefix] = node;
  else if (Array.isArray(node)) node.forEach((value, i) => flatten(value, `${prefix}.${i}`, out));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) flatten(value, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

/** Every built-in text by dictionary path ("home.why.items.0.title"), per language. */
const TEXT: Localized<Record<string, string>> = { en: flatten(en, '', {}), ru: flatten(ru, '', {}), uz: flatten(uz, '', {}) };

const BUILT_IN = new Map(CATEGORIES.map((c) => [c.slug, c]));
const DEFAULT_ORDER = CATEGORIES.map((c) => c.slug);
const PARAM_KEYS = Object.keys(en.params);
const GLYPHS = [...new Set(CATEGORIES.map((c) => c.glyph))];

/* ================================================================== text documents */

interface TextDocDef extends PageInfo {
  /** Dictionary paths that belong to this document, by prefix. */
  prefixes: string[];
}

export const PAGE_DOCS: TextDocDef[] = [
  { key: 'home', label: 'Homepage', path: '/', prefixes: ['home.', 'fx.stats.', 'fx.chart.'], description: 'Hero, company introduction, product range, figures, size chart, delivery and process blocks.' },
  { key: 'about', label: 'About Us', path: '/about', prefixes: ['about.'], description: 'Who the company is, its experience, approach and legal details.' },
  { key: 'catalogue', label: 'Product catalogue', path: '/products', prefixes: ['catalog.', 'groups.'], description: 'The catalogue page: heading, search, filters and product groups. Each product is edited under Products.' },
  { key: 'product-page', label: 'Product pages — shared texts', path: '/products/steel-pipes', prefixes: ['product.', 'selector.', 'params.'], description: 'Labels used on every product page, the pipe selector and the names of specifications.' },
  { key: 'delivery', label: 'Delivery', path: '/delivery', prefixes: ['delivery.', 'map.'], description: 'How delivery works, questions and answers, and the map of Uzbekistan.' },
  { key: 'industries', label: 'Industries', path: '/industries', prefixes: ['industries.', 'uses.'], description: 'Where the products are used, with a text for each industry.' },
  { key: 'contacts', label: 'Contacts', path: '/contacts', prefixes: ['contacts.'], description: 'Texts of the contacts page. Phone, Telegram and the map are under Company settings.' },
  { key: 'vacancies', label: 'Vacancies', path: '/vacancies', prefixes: ['vacancies.'], description: 'The page for people looking for work. The phone number for job enquiries is under Company settings.' },
  { key: 'quote', label: 'Request a quote', path: '/quote', prefixes: ['quote.'], description: 'The request form: labels, hints, error messages and the confirmation.' },
  { key: 'not-found', label: 'Page not found', path: '/page-not-found', prefixes: ['notFound.'], description: 'Shown when an address does not exist.' },
  { key: 'shared', label: 'Menu, footer and buttons', path: null, prefixes: ['nav.', 'common.', 'footer.', 'fx.view', 'fx.open', 'fx.scroll'], description: 'Texts that appear on every page: the menu, the footer and the wording of buttons.' },
];

const SETTINGS_PREFIXES = ['company.'];
const PHOTO_ALT_PREFIX = 'images.';

/** Tops whose texts make one section; the others split into a section per sub-block. */
const WHOLE: Record<string, string> = {
  groups: 'Product groups',
  uses: 'Industries',
  params: 'Specification names',
  map: 'Map of Uzbekistan',
  selector: 'Pipe selector',
  product: 'Product page labels',
  common: 'Buttons and small labels',
  nav: 'Menu',
  footer: 'Footer',
  contacts: 'Contacts page',
  notFound: 'Page not found',
  company: 'Company texts',
  fx: 'Interface hints',
  'fx.stats': 'The range in figures',
  'fx.chart': 'Pipe size chart',
};
const MAIN: Record<string, string> = { about: 'Page heading', catalog: 'Catalogue page', delivery: 'Page heading', industries: 'Page heading', quote: 'Request form', vacancies: 'Page heading' };
const SECTION: Record<string, string> = {
  hero: 'Hero',
  about: 'Company introduction',
  range: 'Product range',
  why: 'Why choose us',
  delivery: 'Delivery',
  process: 'Steps',
  cta: 'Closing call to action',
  intro: 'What we do',
  experience: 'Experience',
  approach: 'Approach',
  industries: 'Industries',
  details: 'Company details',
  nationwide: 'Nationwide delivery',
  faq: 'Questions and answers',
  contact: 'Contact block',
  categories: 'Category count wording',
  units: 'Units',
  errors: 'Error messages',
  success: 'After the request is sent',
  requestText: 'Request text for Telegram',
  aside: 'Side column',
};
const WORD: Record<string, string> = {
  title: 'Heading',
  text: 'Text',
  lead: 'Intro text',
  line1: 'Line 1',
  line2: 'Line 2',
  q: 'Question',
  a: 'Answer',
  cta: 'Button',
  link: 'Link text',
  more: 'Second link',
};
const SINGULAR: Record<string, string> = { items: 'Item', steps: 'Step', next: 'Step', text: 'Paragraph', body: 'Paragraph' };

function humanize(key: string): string {
  const words = key
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function fieldLabel(segments: string[]): string {
  const parts: string[] = [];
  segments.forEach((segment, i) => {
    if (/^\d+$/.test(segment)) return;
    const next = segments[i + 1];
    if (next !== undefined && /^\d+$/.test(next)) parts.push(`${SINGULAR[segment] ?? humanize(segment)} ${Number(next) + 1}`);
    else parts.push(WORD[segment] ?? humanize(segment));
  });
  return parts.join(' · ');
}

function sectionsFor(prefixes: string[]): TextSectionDef[] {
  const sections: TextSectionDef[] = [];
  const paths = prefixes.flatMap((prefix) => Object.keys(TEXT.en).filter((p) => p.startsWith(prefix)));
  for (const path of [...new Set(paths)]) {
    const segments = path.split('.');
    const top = segments[0] === 'fx' && (segments[1] === 'stats' || segments[1] === 'chart') ? `fx.${segments[1]}` : segments[0];
    const rest = segments.slice(top.split('.').length);
    let key: string;
    let label: string;
    let fieldSegments: string[];
    const seo = rest[0] === 'seo';
    if (seo) {
      key = `${top}.seo`;
      label = 'Search engines';
      fieldSegments = rest.slice(1);
    } else if (top in WHOLE) {
      key = top;
      label = WHOLE[top];
      fieldSegments = rest;
    } else if (rest.length === 1) {
      key = `${top}.main`;
      label = MAIN[top] ?? 'General';
      fieldSegments = rest;
    } else {
      key = `${top}.${rest[0]}`;
      label = SECTION[rest[0]] ?? humanize(rest[0]);
      fieldSegments = rest.slice(1);
    }
    const defaults = { en: TEXT.en[path] ?? '', ru: TEXT.ru[path] ?? '', uz: TEXT.uz[path] ?? '' };
    const longest = Math.max(...LANGS.map((l) => defaults[l].length));
    const field: TextFieldDef = {
      path,
      label: seo ? (fieldSegments[0] === 'title' ? 'Page title' : 'Description') : fieldLabel(fieldSegments),
      rows: longest <= 60 ? 1 : longest <= 150 ? 2 : longest <= 300 ? 3 : 5,
      max: seo ? (fieldSegments[0] === 'title' ? 120 : 320) : 2000,
      placeholders: [...new Set([...defaults.en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))],
      default: defaults,
    };
    let section = sections.find((s) => s.key === key);
    if (!section) sections.push((section = { key, label, fields: [] }));
    section.fields.push(field);
  }
  return sections;
}

const sectionCache = new Map<string, TextSectionDef[]>();
function cachedSections(key: string, prefixes: string[]): TextSectionDef[] {
  let sections = sectionCache.get(key);
  if (!sections) sectionCache.set(key, (sections = sectionsFor(prefixes)));
  return sections;
}

export function pageDoc(key: string): TextDocDef | undefined {
  return PAGE_DOCS.find((d) => d.key === key);
}
export const pageSections = (def: TextDocDef) => cachedSections(`page:${def.key}`, def.prefixes);
export const settingsSections = () => cachedSections('settings', SETTINGS_PREFIXES);

/* ================================================================== storage */

type StoredStrings = Record<string, Partial<Localized<string>>>;

/** What a document keeps in the database: only what differs from the built-in content. */
interface StoredDoc {
  strings?: StoredStrings;
  images?: Record<string, number>;
  site?: OverlaySite;
  /** A category added in the admin: stored whole. (Built-in categories saved before 2026-12-10 also used this.) */
  product?: ProductSnap;
  /** One of the nine built-in categories: only what differs from its built-in content. */
  changes?: ProductChanges;
}

/** Edits to a built-in category. Unedited fields follow the built-in content, so updates to it still reach the site. */
type ProductChanges = Partial<Omit<ProductSnap, 'slug' | 'tr'>> & { tr?: Partial<Record<Lang, Partial<ProductText>>> };

interface DocRow {
  key: string;
  draft: string;
  published: string | null;
  published_version_id: number | null;
  has_changes: number;
  updated_at: string;
  updated_by_name: string | null;
}

/** JSON with sorted keys and without empty objects, so equal content always compares equal. */
function stable(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v).sort()) {
        const inner = norm((v as Record<string, unknown>)[key]);
        if (inner === undefined || (inner && typeof inner === 'object' && !Array.isArray(inner) && Object.keys(inner).length === 0)) continue;
        out[key] = inner;
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(value) ?? {});
}

function parse(json: string | null | undefined): StoredDoc {
  if (!json) return {};
  try {
    const value = JSON.parse(json) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as StoredDoc) : {};
  } catch {
    return {};
  }
}

function rowOf(key: string): DocRow | undefined {
  return get<DocRow>(
    'SELECT d.key, d.draft, d.published, d.published_version_id, d.has_changes, d.updated_at, u.name AS updated_by_name FROM site_docs d LEFT JOIN users u ON u.id = d.updated_by WHERE d.key = ?',
    key,
  );
}

type Mode = 'published' | 'draft';

/** A document's stored content; null when it has none in this mode (never edited, or not yet published). */
function stored(key: string, mode: Mode): StoredDoc | null {
  const row = rowOf(key);
  if (!row) return null;
  if (mode === 'draft') return parse(row.draft);
  return row.published === null ? null : parse(row.published);
}

const productKey = (slug: string) => `product:${slug}`;
const isBuiltInDoc = (key: string) => !key.startsWith('product:') || BUILT_IN.has(key.slice('product:'.length));

/** What the website shows for a document that has never been published: the built-in content. */
function baseline(key: string): StoredDoc | null {
  if (!key.startsWith('product:')) return {};
  // A built-in category with no changes is stored as nothing; a new category has no baseline.
  return BUILT_IN.has(key.slice('product:'.length)) ? {} : null;
}

export function docMeta(key: string): DocMeta {
  const row = rowOf(key);
  const live = isBuiltInDoc(key) || (row?.published ?? null) !== null;
  return {
    status: live ? 'published' : 'draft',
    has_changes: row?.has_changes ?? 0,
    updated_at: row?.updated_at ?? '',
    updated_by_name: row?.updated_by_name ?? null,
    published_version_id: row?.published_version_id ?? null,
  };
}

function saveDraft(key: string, doc: StoredDoc, userId: number | null): void {
  const row = rowOf(key);
  const live = row?.published != null ? parse(row.published) : baseline(key);
  const changed = live === null || stable(doc) !== stable(live) ? 1 : 0;
  run(
    `INSERT INTO site_docs (key, draft, has_changes, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET draft = excluded.draft, has_changes = excluded.has_changes, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    key, stable(doc), changed, now(), userId,
  );
}

export function docVersions(key: string) {
  return all<{ id: number; version: number; created_at: string; author: string | null }>(
    `SELECT v.id, v.version, v.created_at, u.name AS author FROM content_versions v LEFT JOIN users u ON u.id = v.created_by
      WHERE v.entity_type = ? AND v.entity_id = 0 ORDER BY v.version DESC LIMIT 30`,
    `doc:${key}`,
  );
}

function publish(key: string, userId: number | null): void {
  tx(() => {
    const draft = stored(key, 'draft') ?? baseline(key) ?? {};
    const type = `doc:${key}`;
    const version = (get<{ v: number }>('SELECT COALESCE(MAX(version), 0) AS v FROM content_versions WHERE entity_type = ? AND entity_id = 0', type)?.v ?? 0) + 1;
    const versionId = run('INSERT INTO content_versions (entity_type, entity_id, version, data, created_by) VALUES (?, 0, ?, ?, ?)', type, version, stable(draft), userId).lastId;
    run(
      `INSERT INTO site_docs (key, draft, published, published_version_id, has_changes, updated_at, updated_by) VALUES (?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(key) DO UPDATE SET published = excluded.published, published_version_id = excluded.published_version_id, has_changes = 0,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      key, stable(draft), stable(draft), versionId, now(), userId,
    );
  });
  contentChanged();
}

function versionData(key: string, versionId: number): { doc: StoredDoc; version: number } {
  const row = get<{ data: string; version: number }>('SELECT data, version FROM content_versions WHERE id = ? AND entity_type = ? AND entity_id = 0', versionId, `doc:${key}`);
  if (!row) throw new ValidationError('Version not found.');
  return { doc: parse(row.data), version: row.version };
}

/* ------------------------------------------------------------------ activity, versions of the whole site */

export function logActivity(userId: number | null, action: string, entityType: string, entityId: number | null, label: string): void {
  run('INSERT INTO activity_logs (user_id, action, entity_type, entity_id, entity_label) VALUES (?, ?, ?, ?, ?)', userId, action, entityType, entityId, label.slice(0, 200));
}

let cache: SiteOverlay | null = null;

export function contentVersion(): number {
  return Number(meta('content_version') ?? '1');
}

/** Called after anything public changes: drop the cache and tell open admin screens. */
export function contentChanged(): void {
  const version = contentVersion() + 1;
  setMeta('content_version', String(version));
  cache = null;
  broadcast('admin', 'content', { version });
}

/* ================================================================== validation helpers */

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function text(value: unknown, max: number, label: string, field?: string): string {
  if (value == null) return '';
  if (typeof value !== 'string') throw new ValidationError(`${label} must be text.`, field);
  const clean = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (clean.length > max) throw new ValidationError(`${label} is too long (${clean.length} characters, the limit is ${max}).`, field);
  return clean;
}

function mediaId(value: unknown, label: string): number | null {
  if (value == null || value === '' || value === 0) return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0 || !get('SELECT id FROM media WHERE id = ?', id)) {
    throw new ValidationError(`The image chosen for ${label} is no longer in the media library.`);
  }
  return id;
}

/** Effective value of every field: what is stored, otherwise the built-in text. */
function stringsSnap(sections: TextSectionDef[], doc: StoredDoc | null): Record<string, Localized<string>> {
  const out: Record<string, Localized<string>> = {};
  for (const section of sections) {
    for (const field of section.fields) {
      const saved = doc?.strings?.[field.path];
      out[field.path] = { en: saved?.en ?? field.default.en, ru: saved?.ru ?? field.default.ru, uz: saved?.uz ?? field.default.uz };
    }
  }
  return out;
}

/** Checks submitted texts against their fields and keeps only those that differ from the built-in text. */
function validateStrings(sections: TextSectionDef[], input: unknown): StoredStrings {
  const source = record(input);
  const out: StoredStrings = {};
  for (const section of sections) {
    for (const field of section.fields) {
      const entry = record(source[field.path]);
      for (const lang of LANGS) {
        if (entry[lang] === undefined) continue;
        const original = field.default[lang];
        const where = `“${section.label} — ${field.label}” (${lang.toUpperCase()})`;
        const typed = text(entry[lang], field.max, where, field.path);
        // A few built-in texts start or end with a space because the website joins them to a neighbour: keep it.
        const value = typed && original ? (original.match(/^\s*/)?.[0] ?? '') + typed + (original.match(/\s*$/)?.[0] ?? '') : typed;
        if (!value && original) throw new ValidationError(`${where} cannot be empty. Use “Original text” to bring the built-in wording back.`, field.path);
        for (const [, name] of original.matchAll(/\{(\w+)\}/g)) {
          if (!value.includes(`{${name}}`)) throw new ValidationError(`${where} must keep {${name}} — the website replaces it with a value.`, field.path);
        }
        if (value !== original) (out[field.path] ??= {})[lang] = value;
      }
    }
  }
  return out;
}

/* ================================================================== pages */

export function pageSnap(def: TextDocDef): TextSnap {
  return { strings: stringsSnap(pageSections(def), stored(`page:${def.key}`, 'draft')) };
}

export function savePage(def: TextDocDef, input: unknown, userId: number | null): void {
  saveDraft(`page:${def.key}`, { strings: validateStrings(pageSections(def), record(input).strings) }, userId);
}

export function pageList() {
  return PAGE_DOCS.map((def) => {
    const m = docMeta(`page:${def.key}`);
    const doc = stored(`page:${def.key}`, 'draft');
    return {
      key: def.key,
      name: def.label,
      description: def.description,
      path: def.path,
      status: m.status,
      has_changes: m.has_changes,
      updated_at: m.updated_at,
      fields: pageSections(def).reduce((n, s) => n + s.fields.length, 0),
      edited: Object.keys(doc?.strings ?? {}).length,
    };
  });
}

/* ================================================================== photographs */

const USE_LABEL = Object.fromEntries(USES.map((u) => [u, en.uses[u].name]));

/** The photographs used by the pages (category photographs belong to their products). */
const PHOTO_SLOTS: [string, string][] = [
  ['hero-pipes', 'Homepage — hero background (shown where the 3D scene cannot run, and in link previews)'],
  ['stock-racks', 'Homepage — “Why choose us” block'],
  ['about-hero', 'About Us — top of the page'],
  ['pipes-dark', 'About Us — experience block'],
  ['yard-pipes', 'About Us and Delivery — yard photograph'],
  ['industries-hero', 'Industries — top of the page (also on About Us)'],
  ['delivery-hero', 'Delivery — top of the page'],
  ...USES.map((u): [string, string] => [`use-${u}`, `Industries — ${USE_LABEL[u]}`]),
];

function photoSlots(): PhotoSlot[] {
  const images = IMAGES as Record<string, { widths: readonly number[]; width: number; height: number }>;
  return PHOTO_SLOTS.filter(([key]) => images[key]).map(([key, label]) => ({
    key,
    label,
    original: { src: `/images/${key}-${images[key].widths[0]}.webp`, width: images[key].width, height: images[key].height },
  }));
}

function photoAltSections(): TextSectionDef[] {
  return [
    {
      key: 'images',
      label: 'Photograph',
      fields: photoSlots().map((slot) => {
        const path = `${PHOTO_ALT_PREFIX}${slot.key}`;
        return { path, label: 'Description', rows: 1, max: 300, placeholders: [], default: { en: TEXT.en[path] ?? '', ru: TEXT.ru[path] ?? '', uz: TEXT.uz[path] ?? '' } };
      }),
    },
  ];
}

export function photosDoc() {
  const doc = stored('photos', 'draft');
  const slots = photoSlots();
  const snap: PhotosSnap = {
    images: Object.fromEntries(slots.map((s) => [s.key, doc?.images?.[s.key] ?? null])),
    strings: stringsSnap(photoAltSections(), doc),
  };
  return { snap, slots };
}

export function savePhotos(input: unknown, userId: number | null): void {
  const source = record(input);
  const images: Record<string, number> = {};
  const chosen = record(source.images);
  for (const slot of photoSlots()) {
    const id = mediaId(chosen[slot.key], `“${slot.label}”`);
    if (id) images[slot.key] = id;
  }
  saveDraft('photos', { images, strings: validateStrings(photoAltSections(), source.strings) }, userId);
}

/* ================================================================== company settings */

const SITE_DEFAULTS: SettingsValues = {
  phone: SITE.phone.display,
  jobsPhone: SITE.jobsPhone.display,
  email: SITE.email,
  telegram: SITE.telegram.handle,
  telegramChannel: SITE.telegramChannel.handle,
  taxId: SITE.taxId,
  priceListDate: SITE.priceListDate,
  yearsOnMarket: String(SITE.yearsOnMarket),
  mapsUrl: SITE.yandexMaps.href,
  mapsLat: String(SITE.yandexMaps.lat),
  mapsLon: String(SITE.yandexMaps.lon),
  indexing: SITE.indexable,
};

export function settingsSnap(): SettingsSnap {
  const doc = stored('settings', 'draft');
  const s = doc?.site ?? {};
  return {
    values: {
      phone: s.phone ?? SITE_DEFAULTS.phone,
      jobsPhone: s.jobsPhone ?? SITE_DEFAULTS.jobsPhone,
      email: s.email ?? SITE_DEFAULTS.email,
      telegram: s.telegram ?? SITE_DEFAULTS.telegram,
      telegramChannel: s.telegramChannel ?? SITE_DEFAULTS.telegramChannel,
      taxId: s.taxId ?? SITE_DEFAULTS.taxId,
      priceListDate: s.priceListDate ?? SITE_DEFAULTS.priceListDate,
      yearsOnMarket: String(s.yearsOnMarket ?? SITE_DEFAULTS.yearsOnMarket),
      mapsUrl: s.mapsUrl ?? SITE_DEFAULTS.mapsUrl,
      mapsLat: String(s.mapsLat ?? SITE_DEFAULTS.mapsLat),
      mapsLon: String(s.mapsLon ?? SITE_DEFAULTS.mapsLon),
      indexing: s.indexable ?? SITE_DEFAULTS.indexing,
    },
    strings: stringsSnap(settingsSections(), doc),
  };
}

function telegramHandle(value: string, label: string, field: string): string {
  const name = value.replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/+$/, '');
  if (!/^[A-Za-z0-9_]{4,64}$/.test(name)) throw new ValidationError(`${label}: enter the username, for example @titan_metalls.`, field);
  return `@${name}`;
}

function coordinate(value: unknown, min: number, max: number, label: string, field: string): number {
  const n = Number(String(value ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) throw new ValidationError(`${label} must be a number between ${min} and ${max}.`, field);
  return Math.round(n * 1e6) / 1e6;
}

function phoneNumber(value: unknown, label: string, field: string): string {
  const phone = text(value, 30, label, field);
  if (!/^\+?[\d\s()-]{7,24}$/.test(phone) || phone.replace(/\D/g, '').length < 9) throw new ValidationError(`${label}: enter the number with its country code, for example +998 77 188 70 79.`, field);
  return phone;
}

export function saveSettings(input: unknown, userId: number | null): void {
  const source = record(input);
  const v = record(source.values);
  const phone = phoneNumber(v.phone, 'Phone', 'phone');
  const jobsPhone = phoneNumber(v.jobsPhone, 'Phone for job enquiries', 'jobsPhone');
  const email = text(v.email, 160, 'Email', 'email');
  if (!email) throw new ValidationError('Email cannot be empty.', 'email');
  const taxId = text(v.taxId, 20, 'TIN', 'taxId');
  if (!/^\d{5,20}$/.test(taxId)) throw new ValidationError('The TIN contains digits only.', 'taxId');
  const priceListDate = text(v.priceListDate, 10, 'Price list date', 'priceListDate');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(priceListDate) || Number.isNaN(Date.parse(priceListDate))) throw new ValidationError('Choose the date the price list is valid from.', 'priceListDate');
  const years = Number(v.yearsOnMarket);
  if (!Number.isInteger(years) || years < 1 || years > 150) throw new ValidationError('Years on the market must be a whole number.', 'yearsOnMarket');
  const mapsUrl = text(v.mapsUrl, 400, 'Yandex Maps link', 'mapsUrl');
  if (!parseMapsUrl(mapsUrl)) throw new ValidationError('Paste the link of the company’s Yandex Maps listing, like https://yandex.uz/maps/org/titan_metalls/4837796595/', 'mapsUrl');

  const values: Required<OverlaySite> = {
    phone,
    jobsPhone,
    email,
    telegram: telegramHandle(text(v.telegram, 100, 'Telegram', 'telegram'), 'Telegram', 'telegram'),
    telegramChannel: telegramHandle(text(v.telegramChannel, 100, 'Telegram channel', 'telegramChannel'), 'Telegram channel', 'telegramChannel'),
    taxId,
    priceListDate,
    yearsOnMarket: years,
    mapsUrl,
    mapsLat: coordinate(v.mapsLat, -90, 90, 'Latitude', 'mapsLat'),
    mapsLon: coordinate(v.mapsLon, -180, 180, 'Longitude', 'mapsLon'),
    indexable: v.indexing === true,
  };
  const builtIn: Required<OverlaySite> = {
    phone: SITE_DEFAULTS.phone,
    jobsPhone: SITE_DEFAULTS.jobsPhone,
    email: SITE_DEFAULTS.email,
    telegram: SITE_DEFAULTS.telegram,
    telegramChannel: SITE_DEFAULTS.telegramChannel,
    taxId: SITE_DEFAULTS.taxId,
    priceListDate: SITE_DEFAULTS.priceListDate,
    yearsOnMarket: SITE.yearsOnMarket,
    mapsUrl: SITE_DEFAULTS.mapsUrl,
    mapsLat: SITE.yandexMaps.lat,
    mapsLon: SITE.yandexMaps.lon,
    indexable: SITE.indexable,
  };
  const site: Record<string, unknown> = {};
  for (const key of Object.keys(values) as (keyof OverlaySite)[]) if (values[key] !== builtIn[key]) site[key] = values[key];
  saveDraft('settings', { site: site as OverlaySite, strings: validateStrings(settingsSections(), source.strings) }, userId);
}

/* ================================================================== products (catalogue categories) */

const PRODUCT_TEXT: (keyof ProductText)[] = ['name', 'short', 'lead', 'body', 'keywords', 'imageAlt'];
const PRODUCT_LIMITS: Record<keyof ProductText, number> = { name: 120, short: 300, lead: 400, body: 6000, keywords: 300, imageAlt: 300 };
const PRODUCT_LABELS: Record<keyof ProductText, string> = { name: 'Name', short: 'Short description', lead: 'Intro text', body: 'Description', keywords: 'Search words', imageAlt: 'Photograph description' };

function defaultProduct(slug: string): ProductSnap | null {
  const c = BUILT_IN.get(slug);
  if (!c) return null;
  const tr = {} as Localized<ProductText>;
  for (const lang of LANGS) {
    const at = (key: string) => TEXT[lang][`products.${slug}.${key}`] ?? '';
    const body = Object.keys(TEXT[lang])
      .filter((p) => p.startsWith(`products.${slug}.body.`))
      .map((p) => TEXT[lang][p])
      .join('\n\n');
    tr[lang] = { name: at('name'), short: at('short'), lead: at('lead'), body, keywords: at('keywords'), imageAlt: TEXT[lang][`images.cat-${slug}`] ?? '' };
  }
  return { slug, group: c.group, uses: [...c.uses], params: [...c.params], glyph: c.glyph, focus: c.focus ?? '', imageId: null, hidden: false, tr };
}

function customSlugs(): string[] {
  return all<{ key: string }>("SELECT key FROM site_docs WHERE key LIKE 'product:%' ORDER BY created_at, key")
    .map((r) => r.key.slice('product:'.length))
    .filter((slug) => !BUILT_IN.has(slug));
}

/** Every category the admin knows, in catalogue order. New categories go to the end. */
export function catalogOrder(): string[] {
  const known = [...DEFAULT_ORDER, ...customSlugs()];
  let saved: unknown = [];
  try {
    saved = JSON.parse(meta('catalog_order') ?? '[]');
  } catch {
    /* fall back to the built-in order */
  }
  const order = (Array.isArray(saved) ? saved : []).filter((s): s is string => typeof s === 'string' && known.includes(s));
  return [...new Set([...order, ...known])];
}

/** The built-in photograph of one of the original categories, shown in the editor while no replacement is chosen. */
export function productOriginalPhoto(slug: string): string | null {
  return BUILT_IN.has(slug) ? `/images/cat-${slug}-640.webp` : null;
}

export function productExists(slug: string): boolean {
  return BUILT_IN.has(slug) || !!rowOf(productKey(slug));
}

const SNAP_FIELDS = ['group', 'uses', 'params', 'glyph', 'focus', 'imageId', 'hidden'] as const;

/** How a category is kept in a document: whole for a new category, as changes for a built-in one. */
function encodeProduct(snap: ProductSnap): StoredDoc {
  const base = defaultProduct(snap.slug);
  if (!base) return { product: snap };
  const changes: ProductChanges = {};
  for (const field of SNAP_FIELDS) {
    if (stable(snap[field]) !== stable(base[field])) (changes as Record<string, unknown>)[field] = snap[field];
  }
  for (const lang of LANGS) {
    for (const key of PRODUCT_TEXT) {
      if (snap.tr[lang][key] !== base.tr[lang][key]) ((changes.tr ??= {})[lang] ??= {})[key] = snap.tr[lang][key];
    }
  }
  return { changes };
}

/** The category a document describes: built-in content with its changes laid over, or the stored category. */
function decodeProduct(slug: string, doc: StoredDoc): ProductSnap | null {
  if (doc.product) return doc.product;
  const base = defaultProduct(slug);
  if (!base) return null;
  const c = doc.changes ?? {};
  const snap: ProductSnap = { ...base, ...Object.fromEntries(SNAP_FIELDS.filter((f) => c[f] !== undefined).map((f) => [f, c[f]])) };
  snap.tr = Object.fromEntries(LANGS.map((lang) => [lang, { ...base.tr[lang], ...(c.tr?.[lang] ?? {}) }])) as Localized<ProductText>;
  return snap;
}

export function productSnap(slug: string, mode: Mode = 'draft'): ProductSnap | null {
  const doc = stored(productKey(slug), mode);
  if (doc) return decodeProduct(slug, doc);
  return mode === 'draft' || BUILT_IN.has(slug) ? defaultProduct(slug) : null;
}

export function productOptions(): ProductOptions {
  return {
    groups: GROUPS.map((key) => ({ key, label: en.groups[key].name })),
    uses: USES.map((key) => ({ key, label: en.uses[key].name })),
    params: PARAM_KEYS.map((key) => ({ key, label: (en.params as Record<string, string>)[key] })),
    glyphs: GLYPHS,
  };
}

function pick(value: unknown, allowed: readonly string[], max: number): string[] {
  const list = Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string' && allowed.includes(x)) : [];
  return [...new Set(list)].slice(0, max);
}

function validateProduct(input: unknown, slug: string): ProductSnap {
  const v = record(input);
  const group = typeof v.group === 'string' && (GROUPS as string[]).includes(v.group) ? v.group : '';
  if (!group) throw new ValidationError('Choose a product group.', 'group');
  const focus = text(v.focus, 20, 'Photograph focus', 'focus');
  if (focus && !/^\d{1,3}% \d{1,3}%$/.test(focus)) throw new ValidationError('Photograph focus looks like “50% 40%” (across, down), or leave it empty for the centre.', 'focus');
  const trIn = record(v.tr);
  const tr = {} as Localized<ProductText>;
  for (const lang of LANGS) {
    const entry = record(trIn[lang]);
    const row = {} as ProductText;
    for (const key of PRODUCT_TEXT) row[key] = text(entry[key], PRODUCT_LIMITS[key], `${PRODUCT_LABELS[key]} (${lang.toUpperCase()})`, `tr.${lang}.${key}`);
    tr[lang] = row;
  }
  return {
    slug,
    group,
    uses: pick(v.uses, USES, USES.length),
    params: pick(v.params, PARAM_KEYS, PARAM_KEYS.length),
    glyph: typeof v.glyph === 'string' && (GLYPHS as string[]).includes(v.glyph) ? v.glyph : (BUILT_IN.get(slug)?.glyph ?? GLYPHS[0]),
    focus,
    imageId: mediaId(v.imageId, 'the product photograph'),
    hidden: v.hidden === true,
    tr,
  };
}

/** What still has to be filled in before a category can go on the website. */
function productMissing(snap: ProductSnap): string[] {
  const missing: string[] = [];
  for (const lang of LANGS) {
    for (const key of ['name', 'short', 'lead', 'body'] as const) if (!snap.tr[lang][key]) missing.push(`${PRODUCT_LABELS[key]} (${lang.toUpperCase()})`);
  }
  if (!BUILT_IN.has(snap.slug) && !snap.imageId) missing.push('Photograph');
  return missing;
}

export function saveProduct(slug: string, input: unknown, userId: number | null): ProductSnap {
  const snap = validateProduct(input, slug);
  saveDraft(productKey(slug), encodeProduct(snap), userId);
  return snap;
}

export function createProduct(input: unknown, userId: number | null): ProductSnap {
  const slug = text(record(input).slug, 60, 'Address', 'slug').toLowerCase();
  if (!SLUG_RE.test(slug)) throw new ValidationError('The address may contain lowercase Latin letters, digits and single hyphens, for example steel-beams.', 'slug');
  if (productExists(slug)) throw new ValidationError('A product with this address already exists.', 'slug');
  const snap = validateProduct(input, slug);
  if (!snap.tr.en.name) throw new ValidationError('Enter the product name in English.', 'tr.en.name');
  saveDraft(productKey(slug), encodeProduct(snap), userId);
  return snap;
}

export function deleteProduct(slug: string): void {
  if (BUILT_IN.has(slug)) throw new ValidationError('The nine original categories cannot be deleted. Hide a category instead.');
  const key = productKey(slug);
  const wasLive = rowOf(key)?.published != null;
  tx(() => {
    run('DELETE FROM site_docs WHERE key = ?', key);
    run('DELETE FROM content_versions WHERE entity_type = ? AND entity_id = 0', `doc:${key}`);
  });
  if (wasLive) contentChanged();
}

export function reorderProducts(slugs: unknown): void {
  const known = catalogOrder();
  const list = Array.isArray(slugs) ? slugs.filter((s): s is string => typeof s === 'string' && known.includes(s)) : [];
  setMeta('catalog_order', JSON.stringify([...new Set([...list, ...known])]));
  contentChanged();
}

export function productList() {
  const media = mediaRefs();
  return catalogOrder().map((slug) => {
    const snap = productSnap(slug)!;
    const m = docMeta(productKey(slug));
    const file = snap.imageId ? media.get(snap.imageId)?.row : undefined;
    const builtIn = BUILT_IN.has(slug);
    return {
      slug,
      name: snap.tr.en.name,
      group: snap.group,
      groupLabel: (en.groups as Record<string, { name: string }>)[snap.group]?.name ?? snap.group,
      status: m.status,
      has_changes: m.has_changes,
      updated_at: m.updated_at,
      hidden: snap.hidden,
      builtIn,
      thumb: file ? `/media/${file.file_key}-${file.variants.split(',')[0]}.webp` : builtIn ? `/images/cat-${slug}-640.webp` : null,
      langs: LANGS.map((l) => `${l}:${snap.tr[l].name && snap.tr[l].short && snap.tr[l].lead && snap.tr[l].body ? 1 : 0}`).join(','),
    };
  });
}

/* ================================================================== publishing, history */

export type DocType = 'page' | 'photos' | 'settings' | 'product';

function docKey(type: DocType, id: string): string {
  return type === 'page' ? `page:${id}` : type === 'product' ? productKey(id) : type;
}

export function docLabel(type: DocType, id: string): string {
  if (type === 'page') return pageDoc(id)?.label ?? id;
  if (type === 'product') return productSnap(id)?.tr.en.name || id;
  return type === 'photos' ? 'Site photographs' : 'Company settings';
}

export function publishDoc(type: DocType, id: string, userId: number | null): void {
  const key = docKey(type, id);
  if (type === 'product') {
    const snap = productSnap(id);
    if (!snap) throw new ValidationError('Product not found.');
    const missing = productMissing(snap);
    if (missing.length) throw new ValidationError(`Fill in before publishing: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}.`);
  }
  publish(key, userId);
  logActivity(userId, 'published', type, null, docLabel(type, id));
}

/** Loads an earlier published version back into the draft. Images deleted since then are dropped. */
export function restoreDoc(type: DocType, id: string, versionId: number, userId: number | null): void {
  const key = docKey(type, id);
  const { doc, version } = versionData(key, versionId);
  const has = (mid: unknown) => typeof mid === 'number' && !!get('SELECT id FROM media WHERE id = ?', mid);
  if (type === 'page') {
    const def = pageDoc(id);
    if (!def) throw new ValidationError('Page not found.');
    savePage(def, { strings: stringsSnap(pageSections(def), doc) }, userId);
  } else if (type === 'photos') {
    const images = Object.fromEntries(Object.entries(doc.images ?? {}).filter(([, mid]) => has(mid)));
    savePhotos({ images, strings: stringsSnap(photoAltSections(), doc) }, userId);
  } else if (type === 'settings') {
    const current = settingsSnap();
    const s = doc.site ?? {};
    saveSettings(
      {
        values: {
          ...current.values,
          phone: s.phone ?? SITE_DEFAULTS.phone,
          jobsPhone: s.jobsPhone ?? SITE_DEFAULTS.jobsPhone,
          email: s.email ?? SITE_DEFAULTS.email,
          telegram: s.telegram ?? SITE_DEFAULTS.telegram,
          telegramChannel: s.telegramChannel ?? SITE_DEFAULTS.telegramChannel,
          taxId: s.taxId ?? SITE_DEFAULTS.taxId,
          priceListDate: s.priceListDate ?? SITE_DEFAULTS.priceListDate,
          yearsOnMarket: String(s.yearsOnMarket ?? SITE_DEFAULTS.yearsOnMarket),
          mapsUrl: s.mapsUrl ?? SITE_DEFAULTS.mapsUrl,
          mapsLat: String(s.mapsLat ?? SITE_DEFAULTS.mapsLat),
          mapsLon: String(s.mapsLon ?? SITE_DEFAULTS.mapsLon),
          indexing: s.indexable ?? SITE_DEFAULTS.indexing,
        },
        strings: stringsSnap(settingsSections(), doc),
      },
      userId,
    );
  } else {
    const snap = decodeProduct(id, doc);
    if (!snap) throw new ValidationError('Version not found.');
    saveProduct(id, { ...snap, imageId: has(snap.imageId) ? snap.imageId : null }, userId);
  }
  logActivity(userId, 'restored', type, null, `${docLabel(type, id)} (version ${version})`);
}

export const docInfo = (type: DocType, id: string) => ({ meta: docMeta(docKey(type, id)), versions: docVersions(docKey(type, id)) });

/** Documents with saved changes that are not on the website yet (a new, unpublished category counts too). */
export function pendingChanges(): number {
  return get<{ n: number }>('SELECT COUNT(*) AS n FROM site_docs WHERE has_changes = 1')?.n ?? 0;
}

/** Where a media item is used, in drafts and on the live website. */
export function mediaUsage(id: number): { type: string; label: string; where: 'draft' | 'published' }[] {
  const uses: { type: string; label: string; where: 'draft' | 'published' }[] = [];
  const slotLabel = new Map(PHOTO_SLOTS);
  for (const row of all<{ key: string; draft: string; published: string | null }>('SELECT key, draft, published FROM site_docs')) {
    for (const where of ['draft', 'published'] as const) {
      const doc = parse(where === 'draft' ? row.draft : row.published);
      const product = row.key.startsWith('product:') && (where === 'draft' || row.published !== null) ? decodeProduct(row.key.slice('product:'.length), doc) : null;
      if (product?.imageId === id) uses.push({ type: 'Product', label: product.tr.en.name || product.slug, where });
      for (const [slot, mid] of Object.entries(doc.images ?? {})) if (mid === id) uses.push({ type: 'Photograph', label: slotLabel.get(slot) ?? slot, where });
    }
  }
  return uses;
}

/* ================================================================== the overlay */

const PRODUCT_CONTENT = (snap: ProductSnap) => ({ group: snap.group, uses: snap.uses, params: snap.params, glyph: snap.glyph, focus: snap.focus, tr: snap.tr });

function build(mode: Mode): SiteOverlay {
  const overlay = emptyOverlay(contentVersion());
  if (mode === 'draft') overlay.preview = true;
  const strings: Localized<Record<string, string>> = { en: {}, ru: {}, uz: {} };

  const media = mediaRefs();
  const photo = (id: number | null | undefined): OverlayPhoto | null => {
    const row = id ? media.get(id)?.row : undefined;
    if (!row) return null;
    const widths = row.variants.split(',').map(Number).sort((a, b) => a - b);
    return { base: `/media/${row.file_key}`, widths, width: row.width, height: row.height };
  };

  /* texts: pages, shared texts, company texts, photograph descriptions */
  for (const key of [...PAGE_DOCS.map((d) => `page:${d.key}`), 'settings', 'photos']) {
    for (const [path, values] of Object.entries(stored(key, mode)?.strings ?? {})) {
      for (const lang of LANGS) {
        const value = values[lang];
        // A text removed from the website since it was edited is simply ignored.
        if (typeof value === 'string' && path in TEXT[lang]) strings[lang][path] = value;
      }
    }
  }
  overlay.strings = strings;

  overlay.site = { ...(stored('settings', mode)?.site ?? {}) };

  for (const [slot, id] of Object.entries(stored('photos', mode)?.images ?? {})) {
    const ref = photo(id);
    if (ref && slot in IMAGES) overlay.photos[slot] = ref;
  }

  /* catalogue */
  const visible: string[] = [];
  for (const slug of catalogOrder()) {
    const builtIn = defaultProduct(slug);
    const snap = productSnap(slug, mode);
    if (!snap) continue; // a new category that has not been published yet
    const ref = photo(snap.imageId);
    if (!builtIn && !ref) continue; // a new category cannot be shown without its photograph
    if (ref) overlay.photos[`cat-${slug}`] = ref;
    if (!builtIn || stable(PRODUCT_CONTENT(snap)) !== stable(PRODUCT_CONTENT(builtIn))) {
      const tr = {} as OverlayProduct['tr'];
      for (const lang of LANGS) tr[lang] = { ...snap.tr[lang], body: paragraphs(snap.tr[lang].body) };
      overlay.products[slug] = { slug, group: snap.group, uses: snap.uses, params: snap.params, glyph: snap.glyph, focus: snap.focus, tr };
    }
    if (!snap.hidden) visible.push(slug);
  }
  overlay.order = visible.length === DEFAULT_ORDER.length && visible.every((slug, i) => slug === DEFAULT_ORDER[i]) ? null : visible;

  return overlay;
}

export function publishedOverlay(): SiteOverlay {
  cache ??= build('published');
  return cache;
}

export function draftOverlay(): SiteOverlay {
  return build('draft');
}

/** English names of the categories on the live website (for the inquiry inbox), and the slugs added in the admin. */
export function liveCategories(): { names: Record<string, string>; added: string[] } {
  const overlay = publishedOverlay();
  const names: Record<string, string> = {};
  for (const slug of DEFAULT_ORDER) names[slug] = TEXT.en[`products.${slug}.name`] ?? slug;
  for (const [slug, p] of Object.entries(overlay.products)) names[slug] = p.tr.en.name || slug;
  return { names, added: Object.keys(overlay.products).filter((slug) => !BUILT_IN.has(slug)) };
}

export function catalogCounts(): { total: number; visible: number } {
  const order = catalogOrder();
  const overlay = publishedOverlay();
  return { total: order.length, visible: overlay.order ? overlay.order.length : DEFAULT_ORDER.length };
}
