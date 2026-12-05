/**
 * One-time import of the website's existing content into the CMS database, then publish.
 * Runs only when the database has no pages yet. `npm run seed`.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { en } from '../seed/content/en.ts';
import { ru } from '../seed/content/ru.ts';
import { uz } from '../seed/content/uz.ts';
import type { Dictionary } from '../seed/content/types.ts';
import { products as seedProducts } from '../seed/content/products.ts';
import { industries as seedIndustries } from '../seed/content/industries.ts';
import { articles as seedArticles } from '../seed/content/news.ts';
import { company } from '../seed/content/company.ts';
import { PAGES } from '../shared/pages.ts';
import {
  LANGS,
  PERMISSIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  SETTING_KEYS,
  type CategorySnap,
  type IndustrySnap,
  type Lang,
  type Localized,
  type NewsSnap,
  type PageSnap,
  type ProductSnap,
  type SectionSnap,
} from '../shared/types.ts';
import { SEED_IMAGES_DIR } from './config.ts';
import { all, get, migrate, run, setMeta, tx } from './db.ts';
import { createEntity, saveEntity, saveSingleton, type EntityType } from './entities.ts';
import { publishEntity, publishSingleton } from './content.ts';
import { importRendered } from './media.ts';

const D: Record<Lang, Dictionary> = { en, ru, uz };
const L = <T>(pick: (d: Dictionary, lang: Lang) => T): Localized<T> => ({ en: pick(en, 'en'), ru: pick(ru, 'ru'), uz: pick(uz, 'uz') });

migrate();

export async function seed(): Promise<boolean> {
  if (get('SELECT id FROM pages LIMIT 1')) return false;

  /* ---------------------------------------------------------------- roles */
  tx(() => {
    for (const [key, label] of Object.entries(ROLE_LABELS)) run('INSERT OR IGNORE INTO roles (key, label) VALUES (?, ?)', key, label);
    for (const [key, label] of Object.entries(PERMISSIONS)) run('INSERT OR IGNORE INTO permissions (key, label) VALUES (?, ?)', key, label);
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) for (const p of perms) run('INSERT OR IGNORE INTO role_permissions (role, permission) VALUES (?, ?)', role, p);
  });

  /* ---------------------------------------------------------------- media */
  const credits = JSON.parse(fs.readFileSync(path.join(SEED_IMAGES_DIR, 'credits.json'), 'utf8')) as Record<string, { source: string }>;
  const byKey = new Map<string, { width: number; path: string }[]>();
  for (const file of fs.readdirSync(SEED_IMAGES_DIR)) {
    const m = /^(.+)-(\d+)\.webp$/.exec(file);
    if (!m) continue;
    byKey.set(m[1], [...(byKey.get(m[1]) ?? []), { width: Number(m[2]), path: path.join(SEED_IMAGES_DIR, file) }]);
  }
  const productAlt = new Map(seedProducts.map((p) => [p.image as string, L((d) => d.products[p.slug].name)]));
  const industryAlt = new Map(seedIndustries.map((i) => [i.image as string, L((d) => d.industries[i.slug].name)]));
  const media = new Map<string, number>();
  for (const [key, files] of [...byKey].sort(([a], [b]) => a.localeCompare(b))) {
    files.sort((a, b) => a.width - b.width);
    const largest = await sharp(files[files.length - 1].path).metadata();
    const alt = productAlt.get(key) ?? industryAlt.get(key) ?? {};
    media.set(key, importRendered(files, `${key}.webp`, { width: largest.width ?? 0, height: largest.height ?? 0 }, alt, credits[key]?.source));
  }
  const img = (key: string) => {
    const id = media.get(key);
    if (!id) throw new Error(`Seed image missing: ${key}`);
    return id;
  };

  const publishAll: [EntityType, number][] = [];

  /* ---------------------------------------------------------------- categories (catalogue groups) */
  const groups = ['pipes', 'flat', 'long', 'fittings'] as const;
  const categoryIds = new Map<string, number>();
  const groupSlug: Record<(typeof groups)[number], string> = { pipes: 'pipes', flat: 'sheets-coils', long: 'long-products', fittings: 'fittings-valves' };
  for (const group of groups) {
    const snap: CategorySnap = { slug: groupSlug[group], sortOrder: 0, imageId: null, tr: L((d) => ({ name: d.productsPage.groups[group], description: '' })) };
    const id = createEntity('category', snap, null);
    categoryIds.set(group, id);
    publishAll.push(['category', id]);
  }

  /* ---------------------------------------------------------------- products */
  const productIds = new Map<string, number>();
  for (const p of seedProducts) {
    const tr = L((d) => {
      const c = d.products[p.slug];
      return {
        name: c.name,
        short: c.short,
        description: c.description.join('\n\n'),
        material: c.material,
        applications: c.applications.join('\n'),
        specify: c.specify.join('\n'),
        metaTitle: '',
        metaDescription: '',
      };
    });
    const specs = en.products[p.slug].specs.map((_, index) => ({
      tr: L((d) => ({ label: d.products[p.slug].specs[index]?.label ?? '', value: d.products[p.slug].specs[index]?.value ?? null })),
    }));
    const snap: ProductSnap = {
      slug: p.slug,
      categoryId: categoryIds.get(p.group)!,
      sortOrder: 0,
      imageId: img(p.image),
      imageFocus: p.focus ?? '',
      gallery: [],
      glyph: p.glyph,
      featured: p.core,
      price: null,
      currency: 'UZS',
      showPrice: false,
      availability: null,
      inquiryOnly: true,
      hasSizeTable: p.slug === 'round-steel-pipes',
      specs,
      tr,
    };
    const id = createEntity('product', snap, null);
    productIds.set(p.slug, id);
    publishAll.push(['product', id]);
  }

  /* ---------------------------------------------------------------- industries */
  for (const i of seedIndustries) {
    const snap: IndustrySnap = {
      slug: i.slug,
      sortOrder: 0,
      imageId: img(i.image),
      imageFocus: i.focus ?? '',
      ratio: i.ratio,
      productIds: i.products.map((slug) => productIds.get(slug)!).filter(Boolean),
      tr: L((d) => ({ name: d.industries[i.slug].name, lead: d.industries[i.slug].lead, text: d.industries[i.slug].text })),
    };
    publishAll.push(['industry', createEntity('industry', snap, null)]);
  }

  /* ---------------------------------------------------------------- news */
  const body = (d: Dictionary, slug: keyof Dictionary['articles']) =>
    d.articles[slug].sections
      .map((s) => [s.heading ? `## ${s.heading}` : '', ...s.paragraphs, s.list ? s.list.map((item) => `- ${item}`).join('\n') : ''].filter(Boolean).join('\n\n'))
      .join('\n\n');
  for (const a of seedArticles) {
    const snap: NewsSnap = {
      slug: a.slug,
      publishedOn: a.date,
      category: a.category,
      author: '',
      imageId: img(a.image),
      imageFocus: a.focus ?? '',
      isDemo: true,
      tr: L((d) => ({ title: d.articles[a.slug].title, excerpt: d.articles[a.slug].excerpt, body: body(d, a.slug), metaTitle: '', metaDescription: '' })),
    };
    publishAll.push(['news', createEntity('news', snap, null)]);
  }

  /* ---------------------------------------------------------------- pages */
  type T = { title?: string; subtitle?: string; body?: string; ctaLabel?: string; cta2Label?: string };
  const section = (
    key: string,
    text: (d: Dictionary) => T,
    opts: { ctaHref?: string; cta2Href?: string; images?: string[]; items?: (d: Dictionary) => { title: string; text: string }[] } = {},
  ): SectionSnap => {
    const tr = L((d) => ({ title: '', subtitle: '', body: '', ctaLabel: '', cta2Label: '', ...text(d) }));
    const count = opts.items ? opts.items(en).length : 0;
    return {
      key,
      visible: true,
      ctaHref: opts.ctaHref ?? '',
      cta2Href: opts.cta2Href ?? '',
      images: (opts.images ?? []).map(img),
      tr,
      items: Array.from({ length: count }, (_, i) => ({ tr: L((d) => opts.items!(d)[i]) })),
    };
  };
  const join = (parts: string[]) => parts.join('\n\n');
  const years = company.yearsOnMarket;
  const sections: Record<string, SectionSnap[]> = {
    home: [
      section('hero', (d) => ({ title: d.home.hero.titleLine1, subtitle: d.home.hero.titleLine2, body: d.home.hero.text, ctaLabel: d.common.exploreProducts, cta2Label: d.common.contactTeam }), { ctaHref: '/products', cta2Href: '/contacts', images: ['hero-pipes'] }),
      section('intro', (d) => ({ title: d.home.intro.title, body: join(d.home.intro.paragraphs), ctaLabel: d.common.aboutCompany }), { ctaHref: '/about', images: ['intro-pipe-ends'] }),
      section('products', (d) => ({ title: d.home.products.title, body: d.home.products.text, ctaLabel: d.common.viewCatalog }), { ctaHref: '/products' }),
      section('selector', (d) => ({ title: d.selector.title, body: d.selector.text })),
      section('why', (d) => ({ title: d.home.why.title, ctaLabel: d.common.whyChooseUs }), { ctaHref: '/why-us', items: (d) => d.home.why.items.map((i) => ({ title: i.title, text: i.text })) }),
      section('industries', (d) => ({ title: d.home.industries.title, body: d.home.industries.text, ctaLabel: d.common.exploreIndustries }), { ctaHref: '/industries' }),
      section('approach', (d) => ({ title: d.home.approach.title }), { items: (d) => d.home.approach.steps.map((i) => ({ title: i.title, text: i.text })) }),
      section('experience', (d) => ({ title: `${years} ${d.home.experience.statement[0]}`, subtitle: d.home.experience.statement[1], body: d.home.experience.text }), { images: ['experience-racks'] }),
      section('cta', (d) => ({ title: d.cta.title, body: d.cta.text, ctaLabel: d.cta.button }), { ctaHref: '/contacts' }),
    ],
    about: [
      section('hero', (d) => ({ title: d.about.hero.title, body: d.about.hero.text }), { images: ['about-hero'] }),
      section('overview', (d) => ({ title: d.about.overview.lead, body: join(d.about.overview.paragraphs) }), { images: ['about-profiles'], items: (d) => d.about.overview.facts.map((f) => ({ title: f.label, text: f.value })) }),
      section('years', (d) => ({ title: d.about.years.title, body: join(d.about.years.paragraphs) }), { images: ['about-pipes-dark'] }),
      section('values', (d) => ({ title: d.about.values.title }), { items: (d) => d.about.values.items.map((i) => ({ title: i.title, text: i.text })) }),
      section('approach', (d) => ({ title: d.about.approach.title, ctaLabel: d.common.whyChooseUs }), { ctaHref: '/why-us' }),
      section('industries', (d) => ({ title: d.about.industries.title, body: d.about.industries.text, ctaLabel: d.common.exploreIndustries }), { ctaHref: '/industries' }),
    ],
    products: [
      section('hero', (d) => ({ title: d.productsPage.hero.title, body: d.productsPage.hero.text }), { images: ['products-hero'] }),
      section('onRequest', (d) => ({ title: d.productsPage.onRequest.title, body: d.productsPage.onRequest.text, ctaLabel: d.common.requestQuote }), { ctaHref: '/contacts', images: ['texture-bars'] }),
    ],
    industries: [
      section('hero', (d) => ({ title: d.industriesPage.hero.title, body: d.industriesPage.hero.text }), { images: ['industries-hero'] }),
      section('disclaimer', (d) => ({ body: d.industriesPage.disclaimer })),
    ],
    why: [
      section('hero', (d) => ({ title: d.whyPage.hero.title, body: d.whyPage.hero.text }), { images: ['why-hero'] }),
      section('reasons', () => ({}), { images: ['texture-bars', 'why-channels', 'about-racks'], items: (d) => d.whyPage.reasons.map((r) => ({ title: r.title, text: r.text })) }),
      section('practice', (d) => ({ title: d.whyPage.practice.title }), { items: (d) => d.whyPage.practice.items.map((i) => ({ title: i.title, text: i.text })) }),
    ],
    news: [section('hero', (d) => ({ title: d.newsPage.hero.title, body: d.newsPage.hero.text }))],
    contacts: [
      section('hero', (d) => ({ title: d.contactsPage.hero.title, body: d.contactsPage.hero.text })),
      section('details', () => ({}), { images: ['contacts-yard'] }),
      section('map', () => ({})),
    ],
  };
  const seoKey: Record<string, keyof Dictionary['seo']> = { home: 'home', about: 'about', products: 'products', industries: 'industries', why: 'why', news: 'news', contacts: 'contacts' };
  for (const def of PAGES) {
    const { lastId } = run("INSERT INTO pages (key, status) VALUES (?, 'draft')", def.key);
    const seo = seoKey[def.key];
    const snap: PageSnap = {
      key: def.key,
      sections: sections[def.key],
      seo: {
        ogImageId: null,
        canonical: '',
        noindex: false,
        tr: L((d) => {
          const s = d.seo[seo] as { title: string; description: string };
          return { title: s.title, description: s.description, ogTitle: '', ogDescription: '' };
        }),
      },
    };
    saveEntity('page', lastId, snap, null);
    publishAll.push(['page', lastId]);
  }

  /* ---------------------------------------------------------------- navigation */
  const nav = (href: string, key: keyof Dictionary['nav'], location: 'main' | 'footer') => ({ location, href, visible: true, tr: L((d) => ({ label: d.nav[key] })) });
  const main: [string, keyof Dictionary['nav']][] = [['/', 'home'], ['/about', 'about'], ['/products', 'products'], ['/industries', 'industries'], ['/news', 'news'], ['/contacts', 'contacts']];
  const footer: [string, keyof Dictionary['nav']][] = [...main.slice(0, 4), ['/why-us', 'why'], ...main.slice(4)];
  saveSingleton('navigation', { items: [...main.map(([h, k]) => nav(h, k, 'main')), ...footer.map(([h, k]) => nav(h, k, 'footer'))] }, null);

  /* ---------------------------------------------------------------- settings */
  const values: Record<string, string> = Object.fromEntries(SETTING_KEYS.map((k) => [k, '']));
  Object.assign(values, {
    companyName: company.brand,
    taxId: company.inn,
    phone: company.phone.display,
    telegram: company.telegram.handle,
    telegramChannel: company.telegramChannel.handle,
    mapsUrl: company.mapsHref,
    yearsOnMarket: String(company.yearsOnMarket),
    priceListDate: company.priceListDate,
    defaultLanguage: 'en',
    languages: 'en,ru,uz',
    indexing: '0',
  });
  saveSingleton(
    'settings',
    {
      values,
      tr: L((d) => ({
        description: d.footer.description,
        legalName: d.company.legalName,
        address: d.company.address,
        landmark: d.company.landmark,
        hours: '',
        copyright: d.footer.rights,
        seoTitle: d.seo.home.title,
        seoDescription: d.seo.home.description,
      })),
    },
    null,
  );

  /* ---------------------------------------------------------------- interface strings */
  const pick = (d: Dictionary) => ({
    meta: d.meta,
    common: d.common,
    company: { emailPlaceholder: d.company.emailPlaceholder, hoursPlaceholder: d.company.hoursPlaceholder, taxId: d.company.taxId },
    footer: Object.fromEntries(Object.entries(d.footer).filter(([k]) => k !== 'description' && k !== 'rights')),
    cta: { orCall: d.cta.orCall },
    productsPage: Object.fromEntries(Object.entries(d.productsPage).filter(([k]) => !['hero', 'onRequest', 'groups'].includes(k))),
    productDetail: d.productDetail,
    newsPage: Object.fromEntries(Object.entries(d.newsPage).filter(([k]) => k !== 'hero')),
    contactsPage: Object.fromEntries(Object.entries(d.contactsPage).filter(([k]) => k !== 'hero')),
    notFound: d.notFound,
    selector: Object.fromEntries(Object.entries(d.selector).filter(([k]) => !['label', 'title', 'text'].includes(k))),
    telegram: d.telegram,
  });
  const flatten = (value: unknown, prefix: string, out: Map<string, string>) => {
    if (typeof value === 'string') out.set(prefix, value);
    else if (Array.isArray(value)) value.forEach((v, i) => flatten(v, `${prefix}.${i}`, out));
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  };
  const strings: Record<string, Localized<string>> = {};
  for (const lang of LANGS) {
    const flat = new Map<string, string>();
    flatten(pick(D[lang]), '', flat);
    for (const [key, value] of flat) {
      strings[key] ??= { en: '', ru: '', uz: '' };
      strings[key][lang] = value;
    }
  }
  tx(() => {
    for (const [key, values] of Object.entries(strings)) for (const lang of LANGS) run('INSERT INTO ui_strings (key, lang, value) VALUES (?, ?, ?)', key, lang, values[lang]);
  });
  saveSingleton('translations', { strings }, null);

  /* ---------------------------------------------------------------- publish everything */
  setMeta('content_version', '1');
  for (const [type, id] of publishAll) publishEntity(type, id, null);
  for (const type of ['navigation', 'settings', 'translations'] as const) publishSingleton(type, null);
  run('DELETE FROM activity_logs');
  return true;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed.ts')) {
  const done = await seed();
  console.log(done ? `[seed] imported ${all('SELECT id FROM media').length} images, ${all('SELECT id FROM products').length} products, ${all('SELECT id FROM pages').length} pages.` : '[seed] database already has content; nothing to do.');
}
