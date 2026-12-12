/**
 * Types shared by the server and the admin panel: languages, roles and permissions, and the
 * shape of the documents the admin edits (a page's texts, a product category, the site
 * photographs, the company settings). What the website receives is in shared/overlay.ts.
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

export const INQUIRY_STATUSES = ['new', 'in_progress', 'contacted', 'completed', 'archived'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export interface MediaRef {
  id: number;
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
}

/* ------------------------------------------------------------------ admin documents */

/** Workflow state of a document, as the editor screens show it. */
export interface DocMeta {
  status: 'published' | 'draft';
  has_changes: number;
  updated_at: string;
  updated_by_name: string | null;
  published_version_id: number | null;
}

/** One editable text of the website, addressed by its dictionary path ("home.hero.line1"). */
export interface TextFieldDef {
  path: string;
  label: string;
  /** Suggested height of the input, in lines. */
  rows: number;
  max: number;
  /** {placeholders} the text must keep — they are filled in by the website. */
  placeholders: string[];
  /** The built-in text, per language. */
  default: Localized<string>;
}

export interface TextSectionDef {
  key: string;
  label: string;
  fields: TextFieldDef[];
}

/** Editable texts as the editor holds them: every field, in every language. */
export interface TextSnap {
  strings: Record<string, Localized<string>>;
}

export interface PageInfo {
  key: string;
  label: string;
  description: string;
  /** Where the page lives on the website; null for texts shared by several pages. */
  path: string | null;
}

export interface PhotoSlot {
  key: string;
  /** Where the photograph is used. */
  label: string;
  original: { src: string; width: number; height: number };
}

export interface PhotosSnap {
  /** Replacement from the media library per slot; null keeps the original photograph. */
  images: Record<string, number | null>;
  /** Descriptions for screen readers, by "images.<slot>". */
  strings: Record<string, Localized<string>>;
}

export interface SettingsValues {
  phone: string;
  jobsPhone: string;
  email: string;
  telegram: string;
  telegramChannel: string;
  taxId: string;
  priceListDate: string;
  yearsOnMarket: string;
  mapsUrl: string;
  mapsLat: string;
  mapsLon: string;
  indexing: boolean;
}

export interface SettingsSnap {
  values: SettingsValues;
  strings: Record<string, Localized<string>>;
}

export interface ProductText {
  name: string;
  short: string;
  lead: string;
  /** Paragraphs separated by an empty line. */
  body: string;
  keywords: string;
  imageAlt: string;
}

export interface ProductSnap {
  slug: string;
  group: string;
  uses: string[];
  params: string[];
  glyph: string;
  /** CSS object-position of the photograph ("50% 40%"), or empty for the centre. */
  focus: string;
  /** Photograph from the media library; null keeps the built-in one. */
  imageId: number | null;
  hidden: boolean;
  tr: Localized<ProductText>;
}

/** Choices offered by the product editor, with their English names. */
export interface ProductOptions {
  groups: { key: string; label: string }[];
  uses: { key: string; label: string }[];
  params: { key: string; label: string }[];
  glyphs: string[];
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
