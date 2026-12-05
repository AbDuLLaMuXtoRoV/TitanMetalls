import type { ImageKey } from './images';

export type ProductGroup = 'pipes' | 'flat' | 'long' | 'fittings';

export type GlyphKind =
  | 'round'
  | 'square'
  | 'rectangular'
  | 'galvanized'
  | 'plate'
  | 'sheet'
  | 'coil'
  | 'elbow'
  | 'rebar'
  | 'angle';

export const PRODUCT_SLUGS = [
  'round-steel-pipes',
  'square-steel-pipes',
  'rectangular-steel-pipes',
  'galvanized-steel-pipes',
  'hot-rolled-steel-sheets',
  'cold-rolled-steel-sheets',
  'steel-coils',
  'fittings-flanges-valves',
  'rebar-wire-rod',
  'angles-channels',
] as const;

export type ProductSlug = (typeof PRODUCT_SLUGS)[number];

export interface Product {
  slug: ProductSlug;
  group: ProductGroup;
  image: ImageKey;
  glyph: GlyphKind;
  /** CSS object-position for the photograph, when the default centre crop is not ideal. */
  focus?: string;
  /** Shown in the homepage preview (the seven core categories). */
  core: boolean;
}

export const products: Product[] = [
  { slug: 'round-steel-pipes', group: 'pipes', image: 'product-round', glyph: 'round', core: true, focus: '50% 35%' },
  { slug: 'square-steel-pipes', group: 'pipes', image: 'product-square', glyph: 'square', core: true },
  { slug: 'rectangular-steel-pipes', group: 'pipes', image: 'product-rectangular', glyph: 'rectangular', core: true },
  { slug: 'galvanized-steel-pipes', group: 'pipes', image: 'product-galvanized', glyph: 'galvanized', core: true },
  { slug: 'hot-rolled-steel-sheets', group: 'flat', image: 'product-hot-rolled', glyph: 'plate', core: true },
  { slug: 'cold-rolled-steel-sheets', group: 'flat', image: 'product-cold-rolled', glyph: 'sheet', core: true },
  { slug: 'steel-coils', group: 'flat', image: 'product-coils', glyph: 'coil', core: true, focus: '60% 50%' },
  { slug: 'fittings-flanges-valves', group: 'fittings', image: 'product-fittings', glyph: 'elbow', core: false, focus: '50% 25%' },
  { slug: 'rebar-wire-rod', group: 'long', image: 'product-rebar', glyph: 'rebar', core: false },
  { slug: 'angles-channels', group: 'long', image: 'product-angles', glyph: 'angle', core: false },
];

export const PRODUCT_GROUPS: ProductGroup[] = ['pipes', 'flat', 'long', 'fittings'];

export function getProduct(slug: string | undefined): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function isProductSlug(value: string | null | undefined): value is ProductSlug {
  return !!value && (PRODUCT_SLUGS as readonly string[]).includes(value);
}

/**
 * Seamless pipe sizes — outside diameter × wall thickness, mm.
 * Transcribed from the company price list valid from 14.04.2026
 * (GOST 8732-78, steel grade 20, sold per tonne). No prices are published.
 */
export const seamlessSizes: { cold: [number, number][]; hot: [number, number][] } = {
  cold: [
    [16, 3], [20, 2.5], [22, 3], [25, 2.5], [27, 3.2], [27, 3.5], [28, 3], [28, 4],
    [32, 3], [32, 3.5], [32, 4], [32, 6], [34, 4], [38, 3], [38, 5], [42, 3.5],
    [42, 4], [42, 5], [48, 3.5], [48, 4], [48, 6], [51, 2.5], [51, 3], [51, 4],
  ],
  hot: [
    [57, 3.5], [57, 4], [57, 5], [57, 13], [60, 4], [60, 6], [76, 3.5], [76, 4], [76, 5],
    [89, 3.5], [89, 4], [89, 5], [89, 6], [102, 4], [102, 5], [108, 4], [108, 5], [108, 6],
    [108, 8], [114, 4], [114, 4.5], [114, 5], [114, 6], [127, 4], [127, 5], [133, 4.5],
    [133, 5], [159, 5], [159, 6], [159, 8], [168, 6], [219, 6], [219, 8], [219, 10],
    [273, 6], [273, 8], [273, 10], [325, 6], [325, 8], [325, 10], [426, 8], [426, 10],
    [426, 12], [530, 8], [530, 10],
  ],
};

/** Unique outside diameters across the seamless range, ascending. */
export const seamlessDiameters: number[] = Array.from(
  new Set([...seamlessSizes.cold, ...seamlessSizes.hot].map(([d]) => d)),
).sort((a, b) => a - b);
