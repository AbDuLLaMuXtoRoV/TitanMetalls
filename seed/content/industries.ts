import type { ImageKey } from './images';
import type { ProductSlug } from './products';

export const INDUSTRY_SLUGS = [
  'construction',
  'infrastructure',
  'engineering',
  'manufacturing',
  'agriculture',
  'energy',
] as const;

export type IndustrySlug = (typeof INDUSTRY_SLUGS)[number];

export interface Industry {
  slug: IndustrySlug;
  image: ImageKey;
  /** Aspect ratio used on the Industries page, to vary the editorial rhythm. */
  ratio: string;
  focus?: string;
  /** Product categories typically used in the sector (general industry knowledge, not project claims). */
  products: ProductSlug[];
}

export const industries: Industry[] = [
  {
    slug: 'construction',
    image: 'industry-construction',
    ratio: '4 / 5',
    products: ['square-steel-pipes', 'rectangular-steel-pipes', 'rebar-wire-rod', 'angles-channels'],
  },
  {
    slug: 'infrastructure',
    image: 'industry-infrastructure',
    ratio: '4 / 3',
    products: ['round-steel-pipes', 'galvanized-steel-pipes', 'fittings-flanges-valves'],
  },
  {
    slug: 'engineering',
    image: 'industry-engineering',
    ratio: '3 / 2',
    products: ['round-steel-pipes', 'fittings-flanges-valves', 'hot-rolled-steel-sheets'],
  },
  {
    slug: 'manufacturing',
    image: 'industry-manufacturing',
    ratio: '3 / 2',
    products: ['hot-rolled-steel-sheets', 'cold-rolled-steel-sheets', 'steel-coils'],
  },
  {
    slug: 'agriculture',
    image: 'industry-agriculture',
    ratio: '16 / 10',
    products: ['galvanized-steel-pipes', 'rectangular-steel-pipes', 'square-steel-pipes'],
  },
  {
    slug: 'energy',
    image: 'industry-energy',
    ratio: '4 / 5',
    focus: '50% 70%',
    products: ['round-steel-pipes', 'fittings-flanges-valves'],
  },
];
