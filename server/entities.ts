/**
 * Structured storage for every content type. Each type can be loaded into its snapshot
 * shape (what the admin edits and what publishing freezes) and saved back into rows.
 * All input from the admin passes through the validators here before it touches the database.
 */
import {
  AVAILABILITY,
  GLYPHS,
  LANGS,
  SETTING_KEYS,
  SETTING_TR_KEYS,
  SLUG_RE,
  type CategorySnap,
  type IndustrySnap,
  type Lang,
  type Localized,
  type NavigationSnap,
  type NewsSnap,
  type PageSnap,
  type ProductSnap,
  type SectionSnap,
  type SettingsSnap,
  type TranslationsSnap,
} from '../shared/types.ts';
import { pageDef } from '../shared/pages.ts';
import { all, get, now, run, tx } from './db.ts';

export class ValidationError extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

/* ------------------------------------------------------------------ validators */

function obj(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ValidationError(`Invalid ${what}.`);
  return v as Record<string, unknown>;
}

function text(v: unknown, max: number, field = 'text'): string {
  if (v == null) return '';
  if (typeof v !== 'string') throw new ValidationError(`${field} must be text.`, field);
  const value = v.replace(/\r\n?/g, '\n').trim();
  if (value.length > max) throw new ValidationError(`${field} is too long (max ${max} characters).`, field);
  return value;
}

function bool(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true';
}

function int(v: unknown, min: number, max: number, field: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ValidationError(`${field} must be a whole number.`, field);
  return n;
}

function mediaId(v: unknown, field = 'image'): number | null {
  if (v == null || v === '' || v === 0) return null;
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0 || !get('SELECT id FROM media WHERE id = ?', id)) {
    throw new ValidationError(`The selected ${field} no longer exists in the media library.`, field);
  }
  return id;
}

function mediaList(v: unknown, max: number, field: string): number[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new ValidationError(`Invalid ${field}.`, field);
  const ids = v.map((x) => mediaId(x, field)).filter((x): x is number => x !== null);
  if (ids.length > max) throw new ValidationError(`At most ${max} images in ${field}.`, field);
  return ids;
}

function slug(v: unknown): string {
  const value = text(v, 90, 'Slug').toLowerCase();
  if (!SLUG_RE.test(value)) throw new ValidationError('Slug may contain lowercase letters, digits and single hyphens.', 'slug');
  return value;
}

/** Links: site paths, http(s), tel: or mailto:. Never javascript: or data:. */
export function href(v: unknown, field = 'link'): string {
  const value = text(v, 400, field);
  if (!value) return '';
  if (/^\/(?!\/)/.test(value) || /^https?:\/\/[^\s]+$/i.test(value) || /^(tel|mailto):[^\s]+$/i.test(value) || value.startsWith('#')) return value;
  throw new ValidationError(`${field} must start with "/", "https://", "tel:" or "mailto:".`, field);
}

function localized<K extends string>(v: unknown, keys: readonly K[], limits: Partial<Record<K, number>>, fallbackMax = 500): Localized<Record<K, string>> {
  const source = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const out = {} as Localized<Record<K, string>>;
  for (const lang of LANGS) {
    const entry = source[lang] && typeof source[lang] === 'object' ? (source[lang] as Record<string, unknown>) : {};
    const row = {} as Record<K, string>;
    for (const key of keys) row[key] = text(entry[key], limits[key] ?? fallbackMax, `${key} (${lang.toUpperCase()})`);
    out[lang] = row;
  }
  return out;
}

function emptyTr<K extends string>(keys: readonly K[]): Localized<Record<K, string>> {
  const out = {} as Localized<Record<K, string>>;
  for (const lang of LANGS) out[lang] = Object.fromEntries(keys.map((k) => [k, ''])) as Record<K, string>;
  return out;
}

function trRows<T extends { lang: Lang }, K extends string>(rows: T[], keys: readonly K[], map: (row: T) => Record<K, string>): Localized<Record<K, string>> {
  const out = emptyTr(keys);
  for (const row of rows) out[row.lang] = map(row);
  return out;
}

function unique(table: string, column: string, value: string, id: number | null, label: string): void {
  const clash = get<{ id: number }>(`SELECT id FROM ${table} WHERE ${column} = ? AND id IS NOT ?`, value, id);
  if (clash) throw new ValidationError(`This ${label} is already used.`, column);
}

/* ------------------------------------------------------------------ registry */

export type EntityType = 'category' | 'product' | 'industry' | 'news' | 'page';
export type SingletonType = 'navigation' | 'settings' | 'translations';
export type Snap = CategorySnap | ProductSnap | IndustrySnap | NewsSnap | PageSnap;

export const TABLES: Record<EntityType, string> = {
  category: 'product_categories',
  product: 'products',
  industry: 'industries',
  news: 'news',
  page: 'pages',
};

export const TYPE_LABELS: Record<EntityType | SingletonType, string> = {
  category: 'Category',
  product: 'Product',
  industry: 'Industry',
  news: 'News article',
  page: 'Page',
  navigation: 'Navigation',
  settings: 'General settings',
  translations: 'Translations',
};

/* ------------------------------------------------------------------ categories */

const CAT_TR = ['name', 'description'] as const;

export function validateCategory(input: unknown): CategorySnap {
  const v = obj(input, 'category');
  return {
    slug: slug(v.slug),
    sortOrder: Number.isInteger(v.sortOrder) ? (v.sortOrder as number) : 0,
    imageId: mediaId(v.imageId),
    tr: localized(v.tr, CAT_TR, { name: 120, description: 1000 }),
  };
}

export function loadCategory(id: number): CategorySnap {
  const row = get<{ slug: string; sort_order: number; image_id: number | null }>('SELECT * FROM product_categories WHERE id = ?', id);
  if (!row) throw new ValidationError('Category not found.');
  const tr = all<{ lang: Lang; name: string; description: string }>('SELECT * FROM product_category_translations WHERE category_id = ?', id);
  return { slug: row.slug, sortOrder: row.sort_order, imageId: row.image_id, tr: trRows(tr, CAT_TR, (r) => ({ name: r.name, description: r.description })) };
}

function saveCategory(id: number, s: CategorySnap): void {
  unique('product_categories', 'slug', s.slug, id, 'slug');
  run('UPDATE product_categories SET slug = ?, image_id = ? WHERE id = ?', s.slug, s.imageId, id);
  for (const lang of LANGS) {
    run('INSERT OR REPLACE INTO product_category_translations (category_id, lang, name, description) VALUES (?, ?, ?, ?)', id, lang, s.tr[lang].name, s.tr[lang].description);
  }
}

/* ------------------------------------------------------------------ products */

const PRODUCT_TR = ['name', 'short', 'description', 'material', 'applications', 'specify', 'metaTitle', 'metaDescription'] as const;

export function validateProduct(input: unknown): ProductSnap {
  const v = obj(input, 'product');
  if (!v.categoryId) throw new ValidationError('Choose a category.', 'categoryId');
  const categoryId = int(v.categoryId, 1, Number.MAX_SAFE_INTEGER, 'Category');
  if (!get('SELECT id FROM product_categories WHERE id = ?', categoryId)) throw new ValidationError('Choose a category.', 'categoryId');
  const glyph = GLYPHS.includes(v.glyph as never) ? (v.glyph as ProductSnap['glyph']) : 'round';
  const availability = v.availability == null || v.availability === '' ? null : AVAILABILITY.includes(v.availability as never) ? (v.availability as ProductSnap['availability']) : null;
  let price: number | null = null;
  if (v.price !== null && v.price !== undefined && v.price !== '') {
    price = Number(v.price);
    if (!Number.isFinite(price) || price < 0 || price > 1e12) throw new ValidationError('Price must be a positive number.', 'price');
  }
  const specsIn = Array.isArray(v.specs) ? v.specs : [];
  if (specsIn.length > 40) throw new ValidationError('At most 40 specification rows.', 'specs');
  const specs = specsIn.map((spec) => {
    const sv = obj(spec, 'specification');
    const trIn = (sv.tr && typeof sv.tr === 'object' ? sv.tr : {}) as Record<string, Record<string, unknown>>;
    const tr = {} as Localized<{ label: string; value: string | null }>;
    for (const lang of LANGS) {
      const raw = trIn[lang] ?? {};
      const value = raw.value == null ? null : text(raw.value, 300, 'Specification value');
      tr[lang] = { label: text(raw.label, 120, 'Specification label'), value: value === '' ? null : value };
    }
    return { tr };
  });
  return {
    slug: slug(v.slug),
    categoryId,
    sortOrder: Number.isInteger(v.sortOrder) ? (v.sortOrder as number) : 0,
    imageId: mediaId(v.imageId, 'main image'),
    imageFocus: text(v.imageFocus, 30, 'Image focus'),
    gallery: mediaList(v.gallery, 12, 'gallery'),
    glyph,
    featured: bool(v.featured),
    price,
    currency: text(v.currency, 8, 'Currency') || 'UZS',
    showPrice: bool(v.showPrice),
    availability,
    inquiryOnly: bool(v.inquiryOnly),
    hasSizeTable: bool(v.hasSizeTable),
    specs,
    tr: localized(v.tr, PRODUCT_TR, { name: 120, short: 300, description: 6000, material: 2000, applications: 2000, specify: 1000, metaTitle: 120, metaDescription: 300 }),
  };
}

interface ProductRow {
  slug: string; category_id: number; sort_order: number; image_id: number | null; image_focus: string; glyph: ProductSnap['glyph'];
  featured: number; price: number | null; currency: string; show_price: number; availability: ProductSnap['availability'];
  inquiry_only: number; has_size_table: number;
}

export function loadProduct(id: number): ProductSnap {
  const p = get<ProductRow>('SELECT * FROM products WHERE id = ?', id);
  if (!p) throw new ValidationError('Product not found.');
  const tr = all<Record<string, string> & { lang: Lang }>('SELECT * FROM product_translations WHERE product_id = ?', id);
  const specIds = all<{ id: number }>('SELECT id FROM product_specifications WHERE product_id = ? ORDER BY sort_order, id', id);
  const specTr = all<{ spec_id: number; lang: Lang; label: string; value: string | null }>(
    'SELECT st.* FROM product_specification_translations st JOIN product_specifications s ON s.id = st.spec_id WHERE s.product_id = ?',
    id,
  );
  const gallery = all<{ media_id: number }>('SELECT media_id FROM product_images WHERE product_id = ? ORDER BY sort_order', id).map((r) => r.media_id);
  return {
    slug: p.slug,
    categoryId: p.category_id,
    sortOrder: p.sort_order,
    imageId: p.image_id,
    imageFocus: p.image_focus,
    gallery,
    glyph: p.glyph,
    featured: !!p.featured,
    price: p.price,
    currency: p.currency,
    showPrice: !!p.show_price,
    availability: p.availability,
    inquiryOnly: !!p.inquiry_only,
    hasSizeTable: !!p.has_size_table,
    specs: specIds.map(({ id: specId }) => {
      const tr = {} as Localized<{ label: string; value: string | null }>;
      for (const lang of LANGS) tr[lang] = { label: '', value: null };
      for (const row of specTr.filter((r) => r.spec_id === specId)) tr[row.lang] = { label: row.label, value: row.value };
      return { tr };
    }),
    tr: trRows(tr, PRODUCT_TR, (r) => ({
      name: r.name, short: r.short, description: r.description, material: r.material, applications: r.applications,
      specify: r.specify, metaTitle: r.meta_title, metaDescription: r.meta_description,
    })),
  };
}

function saveProduct(id: number, s: ProductSnap): void {
  unique('products', 'slug', s.slug, id, 'slug');
  run(
    `UPDATE products SET slug = ?, category_id = ?, image_id = ?, image_focus = ?, glyph = ?, featured = ?, price = ?, currency = ?,
       show_price = ?, availability = ?, inquiry_only = ?, has_size_table = ? WHERE id = ?`,
    s.slug, s.categoryId, s.imageId, s.imageFocus, s.glyph, s.featured ? 1 : 0, s.price, s.currency, s.showPrice ? 1 : 0,
    s.availability, s.inquiryOnly ? 1 : 0, s.hasSizeTable ? 1 : 0, id,
  );
  for (const lang of LANGS) {
    const t = s.tr[lang];
    run(
      `INSERT OR REPLACE INTO product_translations (product_id, lang, name, short, description, material, applications, specify, meta_title, meta_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, lang, t.name, t.short, t.description, t.material, t.applications, t.specify, t.metaTitle, t.metaDescription,
    );
  }
  run('DELETE FROM product_specifications WHERE product_id = ?', id);
  s.specs.forEach((spec, index) => {
    const { lastId } = run('INSERT INTO product_specifications (product_id, sort_order) VALUES (?, ?)', id, index);
    for (const lang of LANGS) {
      run('INSERT INTO product_specification_translations (spec_id, lang, label, value) VALUES (?, ?, ?, ?)', lastId, lang, spec.tr[lang].label, spec.tr[lang].value);
    }
  });
  run('DELETE FROM product_images WHERE product_id = ?', id);
  [...new Set(s.gallery)].forEach((mid, index) => run('INSERT INTO product_images (product_id, media_id, sort_order) VALUES (?, ?, ?)', id, mid, index));
}

/* ------------------------------------------------------------------ industries */

const IND_TR = ['name', 'lead', 'text'] as const;

export function validateIndustry(input: unknown): IndustrySnap {
  const v = obj(input, 'industry');
  const productIds = (Array.isArray(v.productIds) ? v.productIds : []).map((x) => int(x, 1, Number.MAX_SAFE_INTEGER, 'Product'));
  for (const pid of productIds) if (!get('SELECT id FROM products WHERE id = ?', pid)) throw new ValidationError('A linked product no longer exists.', 'productIds');
  const ratio = text(v.ratio, 12, 'Ratio') || '4 / 3';
  if (!/^\d{1,2} \/ \d{1,2}$/.test(ratio)) throw new ValidationError('Image ratio must look like "4 / 3".', 'ratio');
  return {
    slug: slug(v.slug),
    sortOrder: Number.isInteger(v.sortOrder) ? (v.sortOrder as number) : 0,
    imageId: mediaId(v.imageId),
    imageFocus: text(v.imageFocus, 30, 'Image focus'),
    ratio,
    productIds: [...new Set(productIds)].slice(0, 12),
    tr: localized(v.tr, IND_TR, { name: 120, lead: 300, text: 2000 }),
  };
}

export function loadIndustry(id: number): IndustrySnap {
  const row = get<{ slug: string; sort_order: number; image_id: number | null; image_focus: string; ratio: string }>('SELECT * FROM industries WHERE id = ?', id);
  if (!row) throw new ValidationError('Industry not found.');
  const tr = all<{ lang: Lang; name: string; lead: string; text: string }>('SELECT * FROM industry_translations WHERE industry_id = ?', id);
  const productIds = all<{ product_id: number }>('SELECT product_id FROM industry_products WHERE industry_id = ? ORDER BY sort_order', id).map((r) => r.product_id);
  return {
    slug: row.slug, sortOrder: row.sort_order, imageId: row.image_id, imageFocus: row.image_focus, ratio: row.ratio, productIds,
    tr: trRows(tr, IND_TR, (r) => ({ name: r.name, lead: r.lead, text: r.text })),
  };
}

function saveIndustry(id: number, s: IndustrySnap): void {
  unique('industries', 'slug', s.slug, id, 'slug');
  run('UPDATE industries SET slug = ?, image_id = ?, image_focus = ?, ratio = ? WHERE id = ?', s.slug, s.imageId, s.imageFocus, s.ratio, id);
  for (const lang of LANGS) {
    run('INSERT OR REPLACE INTO industry_translations (industry_id, lang, name, lead, text) VALUES (?, ?, ?, ?, ?)', id, lang, s.tr[lang].name, s.tr[lang].lead, s.tr[lang].text);
  }
  run('DELETE FROM industry_products WHERE industry_id = ?', id);
  s.productIds.forEach((pid, index) => run('INSERT INTO industry_products (industry_id, product_id, sort_order) VALUES (?, ?, ?)', id, pid, index));
}

/* ------------------------------------------------------------------ news */

const NEWS_TR = ['title', 'excerpt', 'body', 'metaTitle', 'metaDescription'] as const;

export function validateNews(input: unknown): NewsSnap {
  const v = obj(input, 'article');
  const publishedOn = text(v.publishedOn, 10, 'Publication date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedOn) || Number.isNaN(Date.parse(publishedOn))) throw new ValidationError('Publication date must be a valid date.', 'publishedOn');
  return {
    slug: slug(v.slug),
    publishedOn,
    category: v.category === 'guide' ? 'guide' : 'update',
    author: text(v.author, 120, 'Author'),
    imageId: mediaId(v.imageId, 'featured image'),
    imageFocus: text(v.imageFocus, 30, 'Image focus'),
    isDemo: bool(v.isDemo),
    tr: localized(v.tr, NEWS_TR, { title: 200, excerpt: 400, body: 20000, metaTitle: 120, metaDescription: 300 }),
  };
}

export function loadNews(id: number): NewsSnap {
  const row = get<{ slug: string; published_on: string; category: 'guide' | 'update'; author: string; image_id: number | null; image_focus: string; is_demo: number }>(
    'SELECT * FROM news WHERE id = ?',
    id,
  );
  if (!row) throw new ValidationError('Article not found.');
  const tr = all<Record<string, string> & { lang: Lang }>('SELECT * FROM news_translations WHERE news_id = ?', id);
  return {
    slug: row.slug, publishedOn: row.published_on, category: row.category, author: row.author, imageId: row.image_id,
    imageFocus: row.image_focus, isDemo: !!row.is_demo,
    tr: trRows(tr, NEWS_TR, (r) => ({ title: r.title, excerpt: r.excerpt, body: r.body, metaTitle: r.meta_title, metaDescription: r.meta_description })),
  };
}

function saveNews(id: number, s: NewsSnap): void {
  unique('news', 'slug', s.slug, id, 'slug');
  run(
    'UPDATE news SET slug = ?, published_on = ?, category = ?, author = ?, image_id = ?, image_focus = ?, is_demo = ? WHERE id = ?',
    s.slug, s.publishedOn, s.category, s.author, s.imageId, s.imageFocus, s.isDemo ? 1 : 0, id,
  );
  for (const lang of LANGS) {
    const t = s.tr[lang];
    run(
      'INSERT OR REPLACE INTO news_translations (news_id, lang, title, excerpt, body, meta_title, meta_description) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id, lang, t.title, t.excerpt, t.body, t.metaTitle, t.metaDescription,
    );
  }
}

/* ------------------------------------------------------------------ pages */

const SECTION_TR = ['title', 'subtitle', 'body', 'ctaLabel', 'cta2Label'] as const;
const SEO_TR = ['title', 'description', 'ogTitle', 'ogDescription'] as const;

export function validatePage(input: unknown, key: string): PageSnap {
  const v = obj(input, 'page');
  const def = pageDef(key);
  if (!def) throw new ValidationError('Unknown page.');
  const sectionsIn = Array.isArray(v.sections) ? v.sections.map((s) => obj(s, 'section')) : [];
  const byKey = new Map(sectionsIn.map((s) => [String(s.key), s]));
  // Order follows the submitted order; any defined section missing from the input keeps its place at the end.
  const order = [...sectionsIn.map((s) => String(s.key)).filter((k) => def.sections.some((d) => d.key === k))];
  for (const d of def.sections) if (!order.includes(d.key)) order.push(d.key);
  const locked = def.sections.filter((d) => d.locked).map((d) => d.key);
  const ordered = [...locked, ...order.filter((k) => !locked.includes(k))];
  const sections: SectionSnap[] = ordered.map((k) => {
    const d = def.sections.find((s) => s.key === k)!;
    const s = byKey.get(k) ?? {};
    const itemsIn = Array.isArray(s.items) ? s.items : [];
    if (d.fields.includes('items') && itemsIn.length > (d.itemsMax ?? 8)) throw new ValidationError(`${d.label}: at most ${d.itemsMax ?? 8} items.`);
    return {
      key: k,
      visible: d.locked ? true : s.visible === undefined ? true : bool(s.visible),
      ctaHref: d.fields.includes('cta') ? href(s.ctaHref, `${d.label} button link`) : '',
      cta2Href: d.fields.includes('cta2') ? href(s.cta2Href, `${d.label} second button link`) : '',
      images: d.fields.includes('images') ? mediaList(s.images, d.imagesMax ?? 1, `${d.label} images`) : [],
      tr: localized(s.tr, SECTION_TR, { title: 300, subtitle: 300, body: 4000, ctaLabel: 60, cta2Label: 60 }),
      items: d.fields.includes('items') ? itemsIn.map((item) => ({ tr: localized(obj(item, 'item').tr, ['title', 'text'] as const, { title: 160, text: 800 }) })) : [],
    };
  });
  const seo = v.seo && typeof v.seo === 'object' ? (v.seo as Record<string, unknown>) : {};
  return {
    key,
    sections,
    seo: {
      ogImageId: mediaId(seo.ogImageId, 'social sharing image'),
      canonical: seo.canonical ? href(seo.canonical, 'Canonical URL') : '',
      noindex: bool(seo.noindex),
      tr: localized(seo.tr, SEO_TR, { title: 120, description: 320, ogTitle: 120, ogDescription: 320 }),
    },
  };
}

export function loadPage(id: number): PageSnap {
  const page = get<{ key: string }>('SELECT key FROM pages WHERE id = ?', id);
  if (!page) throw new ValidationError('Page not found.');
  const sections = all<{ id: number; key: string; visible: number; cta_href: string; cta2_href: string }>(
    'SELECT * FROM page_sections WHERE page_id = ? ORDER BY sort_order, id',
    id,
  );
  const ids = sections.map((s) => s.id);
  const inList = ids.length ? ids.join(',') : '0';
  const sTr = all<{ section_id: number; lang: Lang; title: string; subtitle: string; body: string; cta_label: string; cta2_label: string }>(
    `SELECT * FROM page_section_translations WHERE section_id IN (${inList})`,
  );
  const sImages = all<{ section_id: number; media_id: number }>(`SELECT * FROM page_section_images WHERE section_id IN (${inList}) ORDER BY sort_order`);
  const items = all<{ id: number; section_id: number }>(`SELECT * FROM page_section_items WHERE section_id IN (${inList}) ORDER BY sort_order, id`);
  const itemIds = items.length ? items.map((i) => i.id).join(',') : '0';
  const iTr = all<{ item_id: number; lang: Lang; title: string; text: string }>(`SELECT * FROM page_section_item_translations WHERE item_id IN (${itemIds})`);
  const seo = get<{ og_image_id: number | null; canonical: string; noindex: number }>('SELECT * FROM seo_metadata WHERE page_id = ?', id);
  const seoTr = all<{ lang: Lang; title: string; description: string; og_title: string; og_description: string }>('SELECT * FROM seo_metadata_translations WHERE page_id = ?', id);
  return {
    key: page.key,
    sections: sections.map((s) => ({
      key: s.key,
      visible: !!s.visible,
      ctaHref: s.cta_href,
      cta2Href: s.cta2_href,
      images: sImages.filter((i) => i.section_id === s.id).map((i) => i.media_id),
      tr: trRows(sTr.filter((t) => t.section_id === s.id), SECTION_TR, (r) => ({ title: r.title, subtitle: r.subtitle, body: r.body, ctaLabel: r.cta_label, cta2Label: r.cta2_label })),
      items: items
        .filter((i) => i.section_id === s.id)
        .map((i) => ({ tr: trRows(iTr.filter((t) => t.item_id === i.id), ['title', 'text'] as const, (r) => ({ title: r.title, text: r.text })) })),
    })),
    seo: {
      ogImageId: seo?.og_image_id ?? null,
      canonical: seo?.canonical ?? '',
      noindex: !!seo?.noindex,
      tr: trRows(seoTr, SEO_TR, (r) => ({ title: r.title, description: r.description, ogTitle: r.og_title, ogDescription: r.og_description })),
    },
  };
}

function savePage(id: number, s: PageSnap): void {
  const existing = new Map(all<{ id: number; key: string }>('SELECT id, key FROM page_sections WHERE page_id = ?', id).map((r) => [r.key, r.id]));
  s.sections.forEach((section, index) => {
    let sid = existing.get(section.key);
    if (sid) {
      run('UPDATE page_sections SET sort_order = ?, visible = ?, cta_href = ?, cta2_href = ? WHERE id = ?', index, section.visible ? 1 : 0, section.ctaHref, section.cta2Href, sid);
    } else {
      sid = run('INSERT INTO page_sections (page_id, key, sort_order, visible, cta_href, cta2_href) VALUES (?, ?, ?, ?, ?, ?)', id, section.key, index, section.visible ? 1 : 0, section.ctaHref, section.cta2Href).lastId;
    }
    for (const lang of LANGS) {
      const t = section.tr[lang];
      run(
        'INSERT OR REPLACE INTO page_section_translations (section_id, lang, title, subtitle, body, cta_label, cta2_label) VALUES (?, ?, ?, ?, ?, ?, ?)',
        sid, lang, t.title, t.subtitle, t.body, t.ctaLabel, t.cta2Label,
      );
    }
    run('DELETE FROM page_section_images WHERE section_id = ?', sid);
    section.images.forEach((mid, i) => run('INSERT INTO page_section_images (section_id, sort_order, media_id) VALUES (?, ?, ?)', sid!, i, mid));
    run('DELETE FROM page_section_items WHERE section_id = ?', sid);
    section.items.forEach((item, i) => {
      const { lastId } = run('INSERT INTO page_section_items (section_id, sort_order) VALUES (?, ?)', sid!, i);
      for (const lang of LANGS) run('INSERT INTO page_section_item_translations (item_id, lang, title, text) VALUES (?, ?, ?, ?)', lastId, lang, item.tr[lang].title, item.tr[lang].text);
    });
  });
  run(
    'INSERT INTO seo_metadata (page_id, og_image_id, canonical, noindex) VALUES (?, ?, ?, ?) ON CONFLICT(page_id) DO UPDATE SET og_image_id = excluded.og_image_id, canonical = excluded.canonical, noindex = excluded.noindex',
    id, s.seo.ogImageId, s.seo.canonical, s.seo.noindex ? 1 : 0,
  );
  for (const lang of LANGS) {
    const t = s.seo.tr[lang];
    run(
      'INSERT OR REPLACE INTO seo_metadata_translations (page_id, lang, title, description, og_title, og_description) VALUES (?, ?, ?, ?, ?, ?)',
      id, lang, t.title, t.description, t.ogTitle, t.ogDescription,
    );
  }
}

/* ------------------------------------------------------------------ singletons */

export function validateNavigation(input: unknown): NavigationSnap {
  const v = obj(input, 'navigation');
  const items = Array.isArray(v.items) ? v.items : [];
  if (items.length > 40) throw new ValidationError('At most 40 navigation links.');
  return {
    items: items.map((raw) => {
      const item = obj(raw, 'link');
      const link = href(item.href, 'Link destination');
      if (!link) throw new ValidationError('Every navigation link needs a destination.', 'href');
      return {
        location: item.location === 'footer' ? 'footer' : 'main',
        href: link,
        visible: item.visible === undefined ? true : bool(item.visible),
        tr: localized(item.tr, ['label'] as const, { label: 60 }),
      };
    }),
  };
}

export function loadNavigation(): NavigationSnap {
  const items = all<{ id: number; location: 'main' | 'footer'; href: string; visible: number }>('SELECT * FROM navigation_items ORDER BY location, sort_order, id');
  const tr = all<{ item_id: number; lang: Lang; label: string }>('SELECT * FROM navigation_translations');
  return {
    items: items.map((i) => ({
      location: i.location,
      href: i.href,
      visible: !!i.visible,
      tr: trRows(tr.filter((t) => t.item_id === i.id), ['label'] as const, (r) => ({ label: r.label })),
    })),
  };
}

function saveNavigation(s: NavigationSnap): void {
  run('DELETE FROM navigation_items');
  const counters = { main: 0, footer: 0 };
  for (const item of s.items) {
    const { lastId } = run('INSERT INTO navigation_items (location, href, sort_order, visible) VALUES (?, ?, ?, ?)', item.location, item.href, counters[item.location]++, item.visible ? 1 : 0);
    for (const lang of LANGS) run('INSERT INTO navigation_translations (item_id, lang, label) VALUES (?, ?, ?)', lastId, lang, item.tr[lang].label);
  }
}

export function validateSettings(input: unknown): SettingsSnap {
  const v = obj(input, 'settings');
  const values = (v.values && typeof v.values === 'object' ? v.values : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of SETTING_KEYS) out[key] = text(values[key], key.endsWith('Url') || key === 'mapsUrl' ? 400 : 160, key);
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.email)) throw new ValidationError('Enter a valid email address.', 'email');
  if (out.phone && !/^\+?[\d\s()-]{7,20}$/.test(out.phone)) throw new ValidationError('Enter a valid phone number.', 'phone');
  for (const key of ['telegram', 'telegramChannel'] as const) {
    if (out[key]) {
      out[key] = out[key].replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '');
      if (!/^[A-Za-z0-9_]{4,64}$/.test(out[key])) throw new ValidationError('Telegram usernames contain letters, digits and underscores.', key);
      out[key] = `@${out[key]}`;
    }
  }
  for (const key of ['instagram', 'linkedin', 'otherLinkUrl', 'mapsUrl'] as const) if (out[key] && !/^https:\/\/\S+$/i.test(out[key])) throw new ValidationError(`${key} must be a full https:// link.`, key);
  for (const key of ['logoId', 'faviconId'] as const) out[key] = out[key] ? String(mediaId(out[key], key) ?? '') : '';
  if (out.yearsOnMarket) out.yearsOnMarket = String(int(out.yearsOnMarket, 0, 200, 'Years on the market'));
  if (out.priceListDate && !/^\d{4}-\d{2}-\d{2}$/.test(out.priceListDate)) throw new ValidationError('Price list date must be a date.', 'priceListDate');
  const languages = out.languages.split(',').map((l) => l.trim()).filter((l): l is Lang => (LANGS as readonly string[]).includes(l));
  if (!languages.length) throw new ValidationError('Keep at least one language available.', 'languages');
  out.languages = [...new Set(languages)].join(',');
  if (!languages.includes(out.defaultLanguage as Lang)) throw new ValidationError('The default language must be one of the available languages.', 'defaultLanguage');
  out.indexing = bool(out.indexing) ? '1' : '0';
  if (!out.companyName) throw new ValidationError('Company name is required.', 'companyName');
  return { values: out, tr: localized(v.tr, SETTING_TR_KEYS, { description: 600, address: 400, copyright: 200, seoDescription: 320 }, 200) as SettingsSnap['tr'] };
}

export function loadSettings(): SettingsSnap {
  const values = Object.fromEntries(SETTING_KEYS.map((k) => [k, '']));
  for (const row of all<{ key: string; value: string }>('SELECT * FROM company_settings')) values[row.key] = row.value;
  const tr = { en: {}, ru: {}, uz: {} } as SettingsSnap['tr'];
  for (const lang of LANGS) tr[lang] = Object.fromEntries(SETTING_TR_KEYS.map((k) => [k, '']));
  for (const row of all<{ key: string; lang: Lang; value: string }>('SELECT * FROM company_setting_translations')) tr[row.lang][row.key] = row.value;
  return { values, tr };
}

function saveSettings(s: SettingsSnap): void {
  for (const [key, value] of Object.entries(s.values)) run('INSERT OR REPLACE INTO company_settings (key, value) VALUES (?, ?)', key, value);
  for (const lang of LANGS) for (const [key, value] of Object.entries(s.tr[lang])) run('INSERT OR REPLACE INTO company_setting_translations (key, lang, value) VALUES (?, ?, ?)', key, lang, value);
}

export function validateTranslations(input: unknown): TranslationsSnap {
  const v = obj(input, 'translations');
  const strings = (v.strings && typeof v.strings === 'object' ? v.strings : {}) as Record<string, unknown>;
  const known = new Set(all<{ key: string }>('SELECT DISTINCT key FROM ui_strings').map((r) => r.key));
  const out: TranslationsSnap['strings'] = {};
  for (const [key, value] of Object.entries(strings)) {
    if (!known.has(key)) throw new ValidationError(`Unknown interface text: ${key}.`);
    const entry = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
    out[key] = { en: text(entry.en, 2000, key), ru: text(entry.ru, 2000, key), uz: text(entry.uz, 2000, key) };
  }
  return { strings: out };
}

export function loadTranslations(): TranslationsSnap {
  const strings: TranslationsSnap['strings'] = {};
  for (const row of all<{ key: string; lang: Lang; value: string }>('SELECT * FROM ui_strings ORDER BY key')) {
    strings[row.key] ??= { en: '', ru: '', uz: '' };
    strings[row.key][row.lang] = row.value;
  }
  return { strings };
}

function saveTranslations(s: TranslationsSnap): void {
  for (const [key, values] of Object.entries(s.strings)) for (const lang of LANGS) run('INSERT OR REPLACE INTO ui_strings (key, lang, value) VALUES (?, ?, ?)', key, lang, values[lang]);
}

/* ------------------------------------------------------------------ dispatch */

export function loadEntity(type: EntityType, id: number): Snap {
  switch (type) {
    case 'category': return loadCategory(id);
    case 'product': return loadProduct(id);
    case 'industry': return loadIndustry(id);
    case 'news': return loadNews(id);
    case 'page': return loadPage(id);
  }
}

export function validateEntity(type: EntityType, input: unknown, id: number | null): Snap {
  switch (type) {
    case 'category': return validateCategory(input);
    case 'product': return validateProduct(input);
    case 'industry': return validateIndustry(input);
    case 'news': return validateNews(input);
    case 'page': {
      const key = get<{ key: string }>('SELECT key FROM pages WHERE id = ?', id ?? 0)?.key;
      if (!key) throw new ValidationError('Page not found.');
      return validatePage(input, key);
    }
  }
}

/** Writes a validated snapshot into the structured rows and marks the entity as having unpublished changes. */
export function saveEntity(type: EntityType, id: number, snap: Snap, userId: number | null): void {
  tx(() => {
    switch (type) {
      case 'category': saveCategory(id, snap as CategorySnap); break;
      case 'product': saveProduct(id, snap as ProductSnap); break;
      case 'industry': saveIndustry(id, snap as IndustrySnap); break;
      case 'news': saveNews(id, snap as NewsSnap); break;
      case 'page': savePage(id, snap as PageSnap); break;
    }
    run(`UPDATE ${TABLES[type]} SET has_changes = 1, updated_at = ?, updated_by = ? WHERE id = ?`, now(), userId, id);
  });
}

/** Creates a new draft entity from a validated snapshot. */
export function createEntity(type: Exclude<EntityType, 'page'>, snap: Snap, userId: number | null): number {
  return tx(() => {
    const table = TABLES[type];
    const order = type === 'news' ? 0 : ((get<{ n: number }>(`SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM ${table}`)?.n ?? 0) as number);
    let id: number;
    if (type === 'product') {
      const s = snap as ProductSnap;
      unique('products', 'slug', s.slug, null, 'slug');
      id = run('INSERT INTO products (slug, category_id, sort_order) VALUES (?, ?, ?)', s.slug, s.categoryId, order).lastId;
    } else if (type === 'news') {
      const s = snap as NewsSnap;
      unique('news', 'slug', s.slug, null, 'slug');
      id = run('INSERT INTO news (slug, published_on) VALUES (?, ?)', s.slug, s.publishedOn).lastId;
    } else {
      const s = snap as CategorySnap | IndustrySnap;
      unique(table, 'slug', s.slug, null, 'slug');
      id = run(`INSERT INTO ${table} (slug, sort_order) VALUES (?, ?)`, s.slug, order).lastId;
    }
    saveEntity(type, id, snap, userId);
    return id;
  });
}

export function loadSingleton(type: SingletonType): NavigationSnap | SettingsSnap | TranslationsSnap {
  if (type === 'navigation') return loadNavigation();
  if (type === 'settings') return loadSettings();
  return loadTranslations();
}

export function validateSingleton(type: SingletonType, input: unknown) {
  if (type === 'navigation') return validateNavigation(input);
  if (type === 'settings') return validateSettings(input);
  return validateTranslations(input);
}

export function saveSingleton(type: SingletonType, snap: NavigationSnap | SettingsSnap | TranslationsSnap, userId: number | null): void {
  tx(() => {
    if (type === 'navigation') saveNavigation(snap as NavigationSnap);
    else if (type === 'settings') saveSettings(snap as SettingsSnap);
    else saveTranslations(snap as TranslationsSnap);
    run('INSERT INTO singletons (key, has_changes, updated_at, updated_by) VALUES (?, 1, ?, ?) ON CONFLICT(key) DO UPDATE SET has_changes = 1, updated_at = excluded.updated_at, updated_by = excluded.updated_by', type, now(), userId);
  });
}

/** Human label for lists, activity and confirmations. */
export function entityLabel(type: EntityType, snap: Snap): string {
  if (type === 'page') return pageDef((snap as PageSnap).key)?.label ?? (snap as PageSnap).key;
  const tr = (snap as { tr: Localized<Record<string, string>> }).tr.en;
  return tr.name || tr.title || (snap as { slug: string }).slug;
}

/** Fields that must be filled in every available language before publishing. */
export function missingRequired(type: EntityType | SingletonType, snap: unknown, langs: Lang[]): string[] {
  const missing: string[] = [];
  const need = (lang: Lang, value: string | undefined, label: string) => {
    if (!value || !value.trim()) missing.push(`${label} (${lang.toUpperCase()})`);
  };
  for (const lang of langs) {
    if (type === 'product') {
      const s = snap as ProductSnap;
      need(lang, s.tr[lang].name, 'Name');
      need(lang, s.tr[lang].short, 'Short description');
    } else if (type === 'category' || type === 'industry') {
      need(lang, (snap as CategorySnap).tr[lang].name, 'Name');
    } else if (type === 'news') {
      need(lang, (snap as NewsSnap).tr[lang].title, 'Title');
      need(lang, (snap as NewsSnap).tr[lang].excerpt, 'Short description');
    } else if (type === 'navigation') {
      (snap as NavigationSnap).items.forEach((item, i) => need(lang, item.tr[lang].label, `Link ${i + 1} label`));
    } else if (type === 'translations') {
      for (const [key, value] of Object.entries((snap as TranslationsSnap).strings)) need(lang, value[lang], key);
    }
  }
  return missing;
}
