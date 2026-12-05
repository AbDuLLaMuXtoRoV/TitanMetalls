/**
 * The predefined page structure. Every section and field listed here is rendered by a
 * component on the public website, so the admin only offers fields that have an effect.
 */

export type SectionField = 'title' | 'subtitle' | 'body' | 'cta' | 'cta2' | 'images' | 'items';

export interface SectionDef {
  key: string;
  label: string;
  fields: SectionField[];
  /** Hero sections stay first and visible. */
  locked?: boolean;
  imagesMax?: number;
  imagesLabel?: string;
  itemsLabel?: string;
  itemsMax?: number;
  /** Short note shown under the section heading in the editor. */
  hint?: string;
  labels?: Partial<Record<SectionField, string>>;
}

export interface PageDef {
  key: string;
  label: string;
  path: string;
  sections: SectionDef[];
}

export const PAGES: PageDef[] = [
  {
    key: 'home',
    label: 'Homepage',
    path: '/',
    sections: [
      {
        key: 'hero',
        label: 'Hero',
        fields: ['title', 'subtitle', 'body', 'cta', 'cta2', 'images'],
        locked: true,
        imagesMax: 1,
        imagesLabel: 'Background photograph',
        labels: { title: 'Headline, first line', subtitle: 'Headline, second line', cta: 'Primary button', cta2: 'Secondary button' },
      },
      { key: 'intro', label: 'Company introduction', fields: ['title', 'body', 'cta', 'images'], imagesMax: 1, imagesLabel: 'Photograph' },
      {
        key: 'products',
        label: 'Product overview',
        fields: ['title', 'body', 'cta'],
        hint: 'Shows the products marked "Show on homepage", in catalogue order.',
      },
      { key: 'selector', label: 'Pipe selector', fields: ['title', 'body'], hint: 'The sizes come from the price list of the round steel pipes product.' },
      { key: 'why', label: 'Why TITAN METALLS', fields: ['title', 'cta', 'items'], itemsLabel: 'Principles', itemsMax: 6 },
      { key: 'industries', label: 'Industries', fields: ['title', 'body', 'cta'], hint: 'Lists the published industries.' },
      { key: 'approach', label: 'Our approach', fields: ['title', 'items'], itemsLabel: 'Steps', itemsMax: 6 },
      {
        key: 'experience',
        label: 'Seven years of experience',
        fields: ['title', 'subtitle', 'body', 'images'],
        imagesMax: 1,
        imagesLabel: 'Background photograph',
        labels: { title: 'Statement', subtitle: 'Statement, muted end' },
      },
      {
        key: 'cta',
        label: 'Final call to action',
        fields: ['title', 'body', 'cta'],
        hint: 'This closing band appears at the end of every page. Hiding it hides it everywhere.',
      },
    ],
  },
  {
    key: 'about',
    label: 'About Us',
    path: '/about',
    sections: [
      { key: 'hero', label: 'Hero', fields: ['title', 'body', 'images'], locked: true, imagesMax: 1, imagesLabel: 'Background photograph' },
      {
        key: 'overview',
        label: 'Company overview',
        fields: ['title', 'body', 'items', 'images'],
        imagesMax: 1,
        itemsLabel: 'Facts',
        itemsMax: 6,
        labels: { title: 'Lead sentence' },
      },
      { key: 'years', label: 'Seven years in the market', fields: ['title', 'body', 'images'], imagesMax: 1 },
      { key: 'values', label: 'Values', fields: ['title', 'items'], itemsLabel: 'Values', itemsMax: 8 },
      { key: 'approach', label: 'Business approach', fields: ['title', 'cta'], hint: 'The steps are the ones in Homepage → Our approach.' },
      { key: 'industries', label: 'Industries served', fields: ['title', 'body', 'cta'] },
    ],
  },
  {
    key: 'products',
    label: 'Products',
    path: '/products',
    sections: [
      { key: 'hero', label: 'Hero', fields: ['title', 'body', 'images'], locked: true, imagesMax: 1, imagesLabel: 'Background photograph' },
      { key: 'onRequest', label: 'Supplied to order', fields: ['title', 'body', 'cta', 'images'], imagesMax: 1, imagesLabel: 'Background texture' },
    ],
  },
  {
    key: 'industries',
    label: 'Industries',
    path: '/industries',
    sections: [
      { key: 'hero', label: 'Hero', fields: ['title', 'body', 'images'], locked: true, imagesMax: 1, imagesLabel: 'Background photograph' },
      { key: 'disclaimer', label: 'Closing note', fields: ['body'] },
    ],
  },
  {
    key: 'why',
    label: 'Why Choose Us',
    path: '/why-us',
    sections: [
      { key: 'hero', label: 'Hero', fields: ['title', 'body', 'images'], locked: true, imagesMax: 1, imagesLabel: 'Background photograph' },
      {
        key: 'reasons',
        label: 'Reasons',
        fields: ['items', 'images'],
        itemsLabel: 'Reasons',
        itemsMax: 8,
        imagesMax: 3,
        imagesLabel: 'Photographs between the reasons (wide, then a pair)',
      },
      { key: 'practice', label: 'In practice', fields: ['title', 'items'], itemsLabel: 'Points', itemsMax: 6 },
    ],
  },
  {
    key: 'news',
    label: 'News',
    path: '/news',
    sections: [{ key: 'hero', label: 'Hero', fields: ['title', 'body'], locked: true }],
  },
  {
    key: 'contacts',
    label: 'Contacts',
    path: '/contacts',
    sections: [
      { key: 'hero', label: 'Hero', fields: ['title', 'body'], locked: true },
      {
        key: 'details',
        label: 'Contact details',
        fields: ['images'],
        imagesMax: 1,
        imagesLabel: 'Photograph under the details',
        hint: 'Phone, Telegram, address, email and hours come from General settings.',
      },
      { key: 'map', label: 'Location', fields: [], hint: 'Shows the address from General settings with a link to the map.' },
    ],
  },
];

export function pageDef(key: string): PageDef | undefined {
  return PAGES.find((page) => page.key === key);
}
