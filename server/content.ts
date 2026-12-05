/**
 * Publishing workflow and the public content assembler.
 * The public site only ever sees frozen, published versions; preview assembles from drafts.
 */
import {
  LANGS,
  lines,
  paragraphs,
  type ArticleSection,
  type CategorySnap,
  type IndustrySnap,
  type Lang,
  type NavigationSnap,
  type NewsSnap,
  type PageSnap,
  type ProductSnap,
  type PublicPage,
  type PublicSettings,
  type SettingsSnap,
  type SiteBundle,
  type SiteContent,
  type TranslationsSnap,
} from '../shared/types.ts';
import { all, get, meta, now, run, setMeta, tx } from './db.ts';
import {
  TABLES,
  TYPE_LABELS,
  ValidationError,
  entityLabel,
  loadEntity,
  loadSingleton,
  missingRequired,
  saveEntity,
  saveSingleton,
  validateEntity,
  validateSingleton,
  type EntityType,
  type SingletonType,
  type Snap,
} from './entities.ts';
import { broadcast } from './events.ts';
import { mediaRefs, toRef } from './media.ts';

/* ------------------------------------------------------------------ activity */

export function logActivity(userId: number | null, action: string, entityType: string, entityId: number | null, label: string): void {
  run('INSERT INTO activity_logs (user_id, action, entity_type, entity_id, entity_label) VALUES (?, ?, ?, ?, ?)', userId, action, entityType, entityId, label.slice(0, 200));
}

/* ------------------------------------------------------------------ publishing */

let cache: SiteContent | null = null;

export function contentVersion(): number {
  return Number(meta('content_version') ?? '1');
}

/** Called after anything public changes: drop the cache and tell open pages to refresh. */
function contentChanged(): void {
  const version = contentVersion() + 1;
  setMeta('content_version', String(version));
  cache = null;
  broadcast('public', 'content', { version });
  broadcast('admin', 'content', { version });
}

function availableLanguages(): Lang[] {
  const raw = get<{ value: string }>("SELECT value FROM company_settings WHERE key = 'languages'")?.value ?? 'en,ru,uz';
  return raw.split(',').filter((l): l is Lang => (LANGS as readonly string[]).includes(l));
}

function freeze(type: string, id: number, data: unknown, userId: number | null): number {
  const version = (get<{ v: number }>('SELECT COALESCE(MAX(version), 0) AS v FROM content_versions WHERE entity_type = ? AND entity_id = ?', type, id)?.v ?? 0) + 1;
  return run('INSERT INTO content_versions (entity_type, entity_id, version, data, created_by) VALUES (?, ?, ?, ?, ?)', type, id, version, JSON.stringify(data), userId).lastId;
}

export function publishEntity(type: EntityType, id: number, userId: number | null): void {
  const snap = loadEntity(type, id);
  const missing = missingRequired(type, snap, availableLanguages());
  if (missing.length) throw new ValidationError(`Fill in before publishing: ${missing.join(', ')}.`);
  if (type === 'product') {
    const category = get<{ status: string }>('SELECT status FROM product_categories WHERE id = ?', (snap as ProductSnap).categoryId);
    if (category?.status !== 'published') throw new ValidationError('Publish the product\'s category first; products in an unpublished category are hidden.');
  }
  tx(() => {
    const versionId = freeze(type, id, snap, userId);
    run(`UPDATE ${TABLES[type]} SET status = 'published', published_version_id = ?, has_changes = 0, updated_at = ?, updated_by = ? WHERE id = ?`, versionId, now(), userId, id);
    logActivity(userId, 'published', type, id, entityLabel(type, snap));
  });
  contentChanged();
}

export function setStatus(type: EntityType, id: number, status: 'draft' | 'archived', userId: number | null): void {
  if (type === 'page' && get<{ key: string }>('SELECT key FROM pages WHERE id = ?', id)?.key === 'home') {
    throw new ValidationError('The homepage cannot be unpublished.');
  }
  const snap = loadEntity(type, id);
  run(`UPDATE ${TABLES[type]} SET status = ?, updated_at = ?, updated_by = ? WHERE id = ?`, status, now(), userId, id);
  logActivity(userId, status === 'draft' ? 'unpublished' : 'archived', type, id, entityLabel(type, snap));
  contentChanged();
}

export function publishSingleton(type: SingletonType, userId: number | null): void {
  const snap = loadSingleton(type);
  const missing = missingRequired(type, snap, availableLanguages());
  if (missing.length) throw new ValidationError(`Fill in before publishing: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}.`);
  tx(() => {
    const versionId = freeze(type, 0, snap, userId);
    run(
      "INSERT INTO singletons (key, published_version_id, has_changes, updated_at, updated_by) VALUES (?, ?, 0, ?, ?) ON CONFLICT(key) DO UPDATE SET published_version_id = excluded.published_version_id, has_changes = 0, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
      type, versionId, now(), userId,
    );
    logActivity(userId, 'published', type, null, TYPE_LABELS[type]);
  });
  contentChanged();
}

export function versionsOf(type: string, id: number) {
  return all<{ id: number; version: number; created_at: string; author: string | null }>(
    `SELECT v.id, v.version, v.created_at, u.name AS author FROM content_versions v LEFT JOIN users u ON u.id = v.created_by
      WHERE v.entity_type = ? AND v.entity_id = ? ORDER BY v.version DESC LIMIT 30`,
    type, id,
  );
}

/** Loads an earlier version back into the draft. Media deleted since then are dropped. */
export function restoreVersion(type: EntityType | SingletonType, id: number, versionId: number, userId: number | null): void {
  const row = get<{ data: string; entity_type: string; entity_id: number; version: number }>('SELECT * FROM content_versions WHERE id = ?', versionId);
  if (!row || row.entity_type !== type || row.entity_id !== id) throw new ValidationError('Version not found.');
  const data = JSON.parse(row.data) as Record<string, unknown>;
  const existing = new Set(all<{ id: number }>('SELECT id FROM media').map((m) => m.id));
  const scrub = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) {
        if ((k === 'imageId' || k === 'ogImageId') && typeof v === 'number' && !existing.has(v)) out[k] = null;
        else if ((k === 'images' || k === 'gallery') && Array.isArray(v)) out[k] = v.filter((m) => existing.has(m as number));
        else out[k] = scrub(v);
      }
      return out;
    }
    return value;
  };
  const clean = scrub(data);
  let label: string = TYPE_LABELS[type];
  if (type === 'navigation' || type === 'settings' || type === 'translations') {
    saveSingleton(type, validateSingleton(type, clean), userId);
  } else {
    const snap = validateEntity(type, clean, id);
    saveEntity(type, id, snap, userId);
    label = entityLabel(type, snap);
  }
  logActivity(userId, 'restored', type, id || null, `${label} (version ${row.version})`);
}

/* ------------------------------------------------------------------ assembly */

type Mode = 'published' | 'draft';

interface Source {
  categories: { id: number; snap: CategorySnap }[];
  products: { id: number; snap: ProductSnap }[];
  industries: { id: number; snap: IndustrySnap }[];
  news: { id: number; snap: NewsSnap }[];
  pages: { id: number; snap: PageSnap }[];
  navigation: NavigationSnap;
  settings: SettingsSnap;
  translations: TranslationsSnap;
}

function collect(mode: Mode): Source {
  const entities = <S extends Snap>(type: EntityType): { id: number; snap: S }[] => {
    if (mode === 'published') {
      // Display order is structural: it applies live without republishing each item.
      const ordered = type === 'category' || type === 'product' || type === 'industry';
      return all<{ id: number; data: string; sort_order?: number }>(
        `SELECT t.id, v.data${ordered ? ', t.sort_order' : ''} FROM ${TABLES[type]} t JOIN content_versions v ON v.id = t.published_version_id WHERE t.status = 'published'`,
      ).map((r) => {
        const snap = JSON.parse(r.data) as S & { sortOrder?: number };
        if (ordered && r.sort_order !== undefined) snap.sortOrder = r.sort_order;
        return { id: r.id, snap: snap as S };
      });
    }
    if (type === 'category' || type === 'product' || type === 'industry') {
      return all<{ id: number; sort_order: number }>(`SELECT id, sort_order FROM ${TABLES[type]} WHERE status != 'archived'`).map((r) => {
        const snap = loadEntity(type, r.id) as S & { sortOrder: number };
        snap.sortOrder = r.sort_order;
        return { id: r.id, snap: snap as S };
      });
    }
    return all<{ id: number }>(`SELECT id FROM ${TABLES[type]} WHERE status != 'archived'`).map((r) => ({ id: r.id, snap: loadEntity(type, r.id) as S }));
  };
  const singleton = <S>(type: SingletonType): S => {
    if (mode === 'draft') return loadSingleton(type) as S;
    const row = get<{ data: string }>('SELECT v.data FROM singletons s JOIN content_versions v ON v.id = s.published_version_id WHERE s.key = ?', type);
    return (row ? JSON.parse(row.data) : loadSingleton(type)) as S;
  };
  return {
    categories: entities<CategorySnap>('category'),
    products: entities<ProductSnap>('product'),
    industries: entities<IndustrySnap>('industry'),
    news: entities<NewsSnap>('news'),
    pages: entities<PageSnap>('page'),
    navigation: singleton<NavigationSnap>('navigation'),
    settings: singleton<SettingsSnap>('settings'),
    translations: singleton<TranslationsSnap>('translations'),
  };
}

/** Rebuilds a nested object from dotted keys; numeric segments become arrays. */
function unflatten(entries: [string, string][]): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    const parts = key.split('.');
    let node: Record<string, unknown> | unknown[] = root;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      const nextIsIndex = /^\d+$/.test(parts[i + 1] ?? '');
      const container = node as Record<string, unknown>;
      if (last) container[part] = value;
      else {
        container[part] ??= nextIsIndex ? [] : {};
        node = container[part] as Record<string, unknown>;
      }
    });
  }
  return root;
}

export function parseArticle(body: string): ArticleSection[] {
  const sections: ArticleSection[] = [];
  let current: ArticleSection = { paragraphs: [] };
  const flush = () => {
    if (current.heading || current.paragraphs.length || current.list?.length) sections.push(current);
  };
  for (const block of paragraphs(body)) {
    const blockLines = block.split('\n');
    if (blockLines[0].startsWith('## ')) {
      flush();
      current = { heading: blockLines[0].slice(3).trim(), paragraphs: [] };
      const rest = blockLines.slice(1).join('\n').trim();
      if (rest) current.paragraphs.push(rest);
    } else if (blockLines.every((line) => /^[-*] /.test(line.trim()))) {
      current.list = [...(current.list ?? []), ...blockLines.map((line) => line.trim().slice(2).trim())];
    } else {
      current.paragraphs.push(blockLines.join(' ').trim());
    }
  }
  flush();
  return sections;
}

function phoneHref(display: string): string {
  const digits = display.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits.startsWith('+') ? digits : `+${digits}`}` : '';
}

function build(mode: Mode): SiteContent {
  const src = collect(mode);
  const media = mediaRefs();
  const ref = (id: number | null | undefined, lang: Lang) => (id ? toRef(media.get(id), lang) : null);
  const s = src.settings;
  const languages = (s.values.languages || 'en,ru,uz').split(',').filter((l): l is Lang => (LANGS as readonly string[]).includes(l));

  const categories = [...src.categories].sort((a, b) => a.snap.sortOrder - b.snap.sortOrder || a.id - b.id);
  const categorySlug = new Map(categories.map((c) => [c.id, c.snap.slug]));
  const products = [...src.products]
    .filter((p) => categorySlug.has(p.snap.categoryId))
    .sort((a, b) => a.snap.sortOrder - b.snap.sortOrder || a.id - b.id);
  const productSlug = new Map(products.map((p) => [p.id, p.snap.slug]));
  const industries = [...src.industries].sort((a, b) => a.snap.sortOrder - b.snap.sortOrder || a.id - b.id);
  const news = [...src.news].sort((a, b) => b.snap.publishedOn.localeCompare(a.snap.publishedOn) || b.id - a.id);
  const pageKeys = new Set(src.pages.map((p) => p.snap.key));
  const pagePath: Record<string, string> = { '/about': 'about', '/products': 'products', '/industries': 'industries', '/why-us': 'why', '/news': 'news', '/contacts': 'contacts' };
  const linkLive = (href: string) => !pagePath[href] || pageKeys.has(pagePath[href]);

  const bundles = {} as Record<Lang, SiteBundle>;
  for (const lang of LANGS) {
    const t = s.tr[lang] ?? {};
    const settings: PublicSettings = {
      companyName: s.values.companyName,
      description: t.description ?? '',
      legalName: t.legalName ?? '',
      taxId: s.values.taxId,
      phone: s.values.phone ? { display: s.values.phone, href: phoneHref(s.values.phone) } : null,
      email: s.values.email,
      address: t.address ?? '',
      landmark: t.landmark ?? '',
      hours: t.hours ?? '',
      telegram: s.values.telegram ? { handle: s.values.telegram, href: `https://t.me/${s.values.telegram.slice(1)}` } : null,
      telegramChannel: s.values.telegramChannel ? { handle: s.values.telegramChannel, href: `https://t.me/${s.values.telegramChannel.slice(1)}` } : null,
      instagram: s.values.instagram,
      linkedin: s.values.linkedin,
      otherLink: s.values.otherLinkUrl ? { label: s.values.otherLinkLabel || s.values.otherLinkUrl, href: s.values.otherLinkUrl } : null,
      mapsUrl: s.values.mapsUrl,
      logo: ref(Number(s.values.logoId) || null, lang),
      favicon: ref(Number(s.values.faviconId) || null, lang),
      yearsOnMarket: Number(s.values.yearsOnMarket) || 0,
      priceListDate: s.values.priceListDate,
      copyright: t.copyright ?? '',
      seoTitle: t.seoTitle ?? '',
      seoDescription: t.seoDescription ?? '',
      defaultLanguage: (languages.includes(s.values.defaultLanguage as Lang) ? s.values.defaultLanguage : languages[0]) as Lang,
      languages,
      indexing: s.values.indexing === '1',
    };

    const pages: Record<string, PublicPage> = {};
    for (const { snap } of src.pages) {
      const seo = snap.seo.tr[lang];
      pages[snap.key] = {
        key: snap.key,
        sections: snap.sections
          .filter((section) => section.visible)
          .map((section) => ({
            key: section.key,
            title: section.tr[lang].title,
            subtitle: section.tr[lang].subtitle,
            body: paragraphs(section.tr[lang].body),
            ctaLabel: section.tr[lang].ctaLabel,
            ctaHref: section.ctaHref,
            cta2Label: section.tr[lang].cta2Label,
            cta2Href: section.cta2Href,
            images: section.images.map((id) => ref(id, lang)).filter((m) => m !== null),
            items: section.items.map((item) => ({ title: item.tr[lang].title, text: item.tr[lang].text })),
          })),
        seo: {
          title: seo.title,
          description: seo.description,
          ogTitle: seo.ogTitle,
          ogDescription: seo.ogDescription,
          ogImage: ref(snap.seo.ogImageId, lang),
          canonical: snap.seo.canonical,
          noindex: snap.seo.noindex,
        },
      };
    }

    bundles[lang] = {
      lang,
      ui: unflatten(Object.entries(src.translations.strings).map(([key, values]) => [key, values[lang]])),
      settings,
      navigation: {
        main: src.navigation.items.filter((i) => i.location === 'main' && i.visible && linkLive(i.href)).map((i) => ({ label: i.tr[lang].label, href: i.href })),
        footer: src.navigation.items.filter((i) => i.location === 'footer' && i.visible && linkLive(i.href)).map((i) => ({ label: i.tr[lang].label, href: i.href })),
      },
      pages,
      categories: categories.map(({ snap }) => ({ slug: snap.slug, name: snap.tr[lang].name, description: snap.tr[lang].description, image: ref(snap.imageId, lang) })),
      products: products.map(({ snap }) => {
        const tr = snap.tr[lang];
        return {
          slug: snap.slug,
          category: categorySlug.get(snap.categoryId)!,
          name: tr.name,
          short: tr.short,
          description: paragraphs(tr.description),
          material: tr.material,
          applications: lines(tr.applications),
          specs: snap.specs.map((spec) => ({ label: spec.tr[lang].label, value: spec.tr[lang].value })).filter((spec) => spec.label),
          specify: lines(tr.specify),
          image: ref(snap.imageId, lang),
          focus: snap.imageFocus,
          gallery: snap.gallery.map((id) => ref(id, lang)).filter((m) => m !== null),
          glyph: snap.glyph,
          featured: snap.featured,
          price: snap.price,
          currency: snap.currency,
          showPrice: snap.showPrice,
          availability: snap.availability,
          inquiryOnly: snap.inquiryOnly,
          hasSizeTable: snap.hasSizeTable,
          seo: { title: tr.metaTitle, description: tr.metaDescription },
        };
      }),
      industries: industries.map(({ snap }) => ({
        slug: snap.slug,
        name: snap.tr[lang].name,
        lead: snap.tr[lang].lead,
        text: snap.tr[lang].text,
        image: ref(snap.imageId, lang),
        focus: snap.imageFocus,
        ratio: snap.ratio,
        products: snap.productIds.map((id) => productSlug.get(id)).filter((x): x is string => !!x),
      })),
      articles: news.map(({ snap }) => ({
        slug: snap.slug,
        date: snap.publishedOn,
        category: snap.category,
        author: snap.author,
        isDemo: snap.isDemo,
        image: ref(snap.imageId, lang),
        focus: snap.imageFocus,
        title: snap.tr[lang].title,
        excerpt: snap.tr[lang].excerpt,
        sections: parseArticle(snap.tr[lang].body),
        seo: { title: snap.tr[lang].metaTitle, description: snap.tr[lang].metaDescription },
      })),
    };
  }
  return { version: contentVersion(), preview: mode === 'draft', bundles };
}

export function publishedContent(): SiteContent {
  cache ??= build('published');
  return cache;
}

export function draftContent(): SiteContent {
  return build('draft');
}

/** Used after media changes (alt text, replaced files): published pages reference media live. */
export function mediaChanged(): void {
  contentChanged();
}
