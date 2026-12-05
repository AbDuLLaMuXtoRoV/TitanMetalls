/**
 * Types shared by the server, the public website and the admin panel.
 * "Snapshot" types are the editable shape of each entity: the admin edits them,
 * the server stores them as structured rows, and publishing freezes them as a version.
 * "Public" types are what the website receives, already resolved for one language.
 */

export const LANGS = ['en', 'ru', 'uz'] as const;
export type Lang = (typeof LANGS)[number];
export type Localized<T> = Record<Lang, T>;

export type Status = 'draft' | 'published' | 'archived';
export type Role = 'super_admin' | 'editor' | 'viewer';

export const PERMISSIONS = {
  'content.read': 'View content',
  'content.write': 'Create and edit content',
  'content.publish': 'Publish, unpublish and archive content',
  'media.write': 'Upload and manage media',
  'inquiries.read': 'View inquiries',
  'inquiries.write': 'Manage inquiries',
  'settings.write': 'Change general settings',
  'users.manage': 'Manage administrators',
} as const;
export type Permission = keyof typeof PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: Object.keys(PERMISSIONS) as Permission[],
  editor: ['content.read', 'content.write', 'content.publish', 'media.write', 'inquiries.read', 'inquiries.write'],
  viewer: ['content.read', 'inquiries.read'],
};

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const GLYPHS = ['round', 'square', 'rectangular', 'galvanized', 'plate', 'sheet', 'coil', 'elbow', 'rebar', 'angle'] as const;
export type Glyph = (typeof GLYPHS)[number];

export const AVAILABILITY = ['in_stock', 'on_order', 'on_request'] as const;
export type Availability = (typeof AVAILABILITY)[number];

export const INQUIRY_STATUSES = ['new', 'in_progress', 'contacted', 'completed', 'archived'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/* ------------------------------------------------------------------ snapshots */

export interface CategorySnap {
  slug: string;
  sortOrder: number;
  imageId: number | null;
  tr: Localized<{ name: string; description: string }>;
}

export interface SpecSnap {
  tr: Localized<{ label: string; value: string | null }>;
}

export interface ProductSnap {
  slug: string;
  categoryId: number;
  sortOrder: number;
  imageId: number | null;
  imageFocus: string;
  gallery: number[];
  glyph: Glyph;
  featured: boolean;
  price: number | null;
  currency: string;
  showPrice: boolean;
  availability: Availability | null;
  inquiryOnly: boolean;
  hasSizeTable: boolean;
  specs: SpecSnap[];
  tr: Localized<{
    name: string;
    short: string;
    description: string;
    material: string;
    applications: string;
    specify: string;
    metaTitle: string;
    metaDescription: string;
  }>;
}

export interface IndustrySnap {
  slug: string;
  sortOrder: number;
  imageId: number | null;
  imageFocus: string;
  ratio: string;
  productIds: number[];
  tr: Localized<{ name: string; lead: string; text: string }>;
}

export interface NewsSnap {
  slug: string;
  publishedOn: string;
  category: 'guide' | 'update';
  author: string;
  imageId: number | null;
  imageFocus: string;
  isDemo: boolean;
  tr: Localized<{ title: string; excerpt: string; body: string; metaTitle: string; metaDescription: string }>;
}

export interface SectionSnap {
  key: string;
  visible: boolean;
  ctaHref: string;
  cta2Href: string;
  images: number[];
  tr: Localized<{ title: string; subtitle: string; body: string; ctaLabel: string; cta2Label: string }>;
  items: { tr: Localized<{ title: string; text: string }> }[];
}

export interface PageSnap {
  key: string;
  sections: SectionSnap[];
  seo: {
    ogImageId: number | null;
    canonical: string;
    noindex: boolean;
    tr: Localized<{ title: string; description: string; ogTitle: string; ogDescription: string }>;
  };
}

export interface NavigationSnap {
  items: { location: 'main' | 'footer'; href: string; visible: boolean; tr: Localized<{ label: string }> }[];
}

export interface SettingsSnap {
  values: Record<string, string>;
  tr: Localized<Record<string, string>>;
}

export interface TranslationsSnap {
  strings: Record<string, Localized<string>>;
}

/** Non-localized general settings, with their defaults. */
export const SETTING_KEYS = [
  'companyName',
  'taxId',
  'phone',
  'email',
  'telegram',
  'telegramChannel',
  'instagram',
  'linkedin',
  'otherLinkLabel',
  'otherLinkUrl',
  'mapsUrl',
  'logoId',
  'faviconId',
  'yearsOnMarket',
  'priceListDate',
  'defaultLanguage',
  'languages',
  'indexing',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** Localized general settings. */
export const SETTING_TR_KEYS = ['description', 'legalName', 'address', 'landmark', 'hours', 'copyright', 'seoTitle', 'seoDescription'] as const;
export type SettingTrKey = (typeof SETTING_TR_KEYS)[number];

/* ------------------------------------------------------------------ public content */

export interface MediaRef {
  id: number;
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
}

export interface PublicItem {
  title: string;
  text: string;
}

export interface PublicSection {
  key: string;
  title: string;
  subtitle: string;
  body: string[];
  ctaLabel: string;
  ctaHref: string;
  cta2Label: string;
  cta2Href: string;
  images: MediaRef[];
  items: PublicItem[];
}

export interface PublicSeo {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: MediaRef | null;
  canonical: string;
  noindex: boolean;
}

export interface PublicPage {
  key: string;
  /** Visible sections only, in display order. */
  sections: PublicSection[];
  seo: PublicSeo;
}

export interface PublicCategory {
  slug: string;
  name: string;
  description: string;
  image: MediaRef | null;
}

export interface PublicProduct {
  slug: string;
  category: string;
  name: string;
  short: string;
  description: string[];
  material: string;
  applications: string[];
  specs: { label: string; value: string | null }[];
  specify: string[];
  image: MediaRef | null;
  focus: string;
  gallery: MediaRef[];
  glyph: Glyph;
  featured: boolean;
  price: number | null;
  currency: string;
  showPrice: boolean;
  availability: Availability | null;
  inquiryOnly: boolean;
  hasSizeTable: boolean;
  seo: { title: string; description: string };
}

export interface PublicIndustry {
  slug: string;
  name: string;
  lead: string;
  text: string;
  image: MediaRef | null;
  focus: string;
  ratio: string;
  products: string[];
}

export interface ArticleSection {
  heading?: string;
  paragraphs: string[];
  list?: string[];
}

export interface PublicArticle {
  slug: string;
  date: string;
  category: 'guide' | 'update';
  author: string;
  isDemo: boolean;
  image: MediaRef | null;
  focus: string;
  title: string;
  excerpt: string;
  sections: ArticleSection[];
  seo: { title: string; description: string };
}

export interface PublicNavItem {
  label: string;
  href: string;
}

export interface PublicSettings {
  companyName: string;
  description: string;
  legalName: string;
  taxId: string;
  phone: { display: string; href: string } | null;
  email: string;
  address: string;
  landmark: string;
  hours: string;
  telegram: { handle: string; href: string } | null;
  telegramChannel: { handle: string; href: string } | null;
  instagram: string;
  linkedin: string;
  otherLink: { label: string; href: string } | null;
  mapsUrl: string;
  logo: MediaRef | null;
  favicon: MediaRef | null;
  yearsOnMarket: number;
  priceListDate: string;
  copyright: string;
  seoTitle: string;
  seoDescription: string;
  defaultLanguage: Lang;
  languages: Lang[];
  indexing: boolean;
}

export interface SiteBundle {
  lang: Lang;
  /** Interface strings (buttons, labels, messages) as a nested object. */
  ui: Record<string, unknown>;
  settings: PublicSettings;
  navigation: { main: PublicNavItem[]; footer: PublicNavItem[] };
  pages: Record<string, PublicPage>;
  categories: PublicCategory[];
  products: PublicProduct[];
  industries: PublicIndustry[];
  articles: PublicArticle[];
}

export interface SiteContent {
  version: number;
  preview: boolean;
  bundles: Record<Lang, SiteBundle>;
}

/** Splits text into paragraphs on blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Splits text into non-empty lines. */
export function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
