/**
 * The product catalogue — structure only. Names, descriptions and search keywords live in the
 * dictionaries (products.<slug>), so every language stays complete and this file stays CMS-shaped:
 * a future CMS can return the same records without the components changing.
 * These are the built-in categories; the admin panel can edit, hide, reorder and add to them
 * (src/content.ts lays the published catalogue over this list before a page renders).
 * No runtime imports: the prerender script reads this file directly with Node.
 */
import type { PhotoKey } from './photos';

export type GroupKey = 'pipeline' | 'long' | 'flat';

/** Areas where the products are typically used (general product knowledge, not a client list). */
export type UseKey = 'construction' | 'networks' | 'energy' | 'industrial' | 'infrastructure' | 'agriculture';

export type Glyph = 'pipe' | 'elbow' | 'flange' | 'valve' | 'rebar' | 'angle' | 'channel' | 'wire' | 'sheet';

/** Specification fields that matter for a category. Values are confirmed per request, never invented. */
export type ParamKey =
  | 'outerDiameter'
  | 'wallThickness'
  | 'pipeType'
  | 'steelGrade'
  | 'standard'
  | 'length'
  | 'bendAngle'
  | 'nominalDiameter'
  | 'flangeType'
  | 'nominalPressure'
  | 'bodyMaterial'
  | 'connection'
  | 'barDiameter'
  | 'steelClass'
  | 'legSize'
  | 'thickness'
  | 'channelSize'
  | 'rodDiameter'
  | 'sheetSize'
  | 'rollingType';

export interface Category {
  slug: string;
  group: GroupKey;
  image: PhotoKey;
  /** CSS object-position for the photograph. */
  focus?: string;
  glyph: Glyph;
  uses: UseKey[];
  params: ParamKey[];
  /** Shows the pipe selector built on the seamless pipe price list (Steel Pipes only). Other price-list tables are in price-list.ts. */
  sizeTable?: boolean;
}

export const GROUPS: GroupKey[] = ['pipeline', 'long', 'flat'];

export const USES: UseKey[] = ['construction', 'networks', 'energy', 'industrial', 'infrastructure', 'agriculture'];

export const CATEGORIES: Category[] = [
  {
    slug: 'steel-pipes',
    group: 'pipeline',
    image: 'cat-steel-pipes',
    focus: '50% 40%',
    glyph: 'pipe',
    uses: ['construction', 'networks', 'energy', 'industrial', 'agriculture'],
    params: ['outerDiameter', 'wallThickness', 'pipeType', 'steelGrade', 'standard', 'length'],
    sizeTable: true,
  },
  {
    slug: 'steel-elbows',
    group: 'pipeline',
    image: 'cat-steel-elbows',
    focus: '55% 50%',
    glyph: 'elbow',
    uses: ['networks', 'energy', 'industrial'],
    // The price list gives elbows by outside diameter × wall, like the pipe they are welded to.
    params: ['bendAngle', 'outerDiameter', 'wallThickness', 'steelGrade', 'standard'],
  },
  {
    slug: 'steel-flanges',
    group: 'pipeline',
    image: 'cat-steel-flanges',
    focus: '25% 50%',
    glyph: 'flange',
    uses: ['networks', 'energy', 'industrial'],
    params: ['flangeType', 'nominalDiameter', 'nominalPressure', 'steelGrade', 'standard'],
  },
  {
    slug: 'gate-valves',
    group: 'pipeline',
    image: 'cat-gate-valves',
    focus: '50% 45%',
    glyph: 'valve',
    uses: ['networks', 'energy', 'industrial', 'agriculture'],
    params: ['bodyMaterial', 'nominalDiameter', 'nominalPressure', 'connection', 'standard'],
  },
  {
    slug: 'reinforcing-steel-bar',
    group: 'long',
    image: 'cat-reinforcing-steel-bar',
    glyph: 'rebar',
    uses: ['construction', 'infrastructure'],
    params: ['barDiameter', 'steelClass', 'length', 'standard'],
  },
  {
    slug: 'steel-angles',
    group: 'long',
    image: 'cat-steel-angles',
    glyph: 'angle',
    uses: ['construction', 'industrial', 'agriculture'],
    params: ['legSize', 'thickness', 'steelGrade', 'length', 'standard'],
  },
  {
    slug: 'steel-channels',
    group: 'long',
    image: 'cat-steel-channels',
    glyph: 'channel',
    uses: ['construction', 'industrial', 'infrastructure'],
    params: ['channelSize', 'steelGrade', 'length', 'standard'],
  },
  {
    slug: 'wire-rod',
    group: 'long',
    image: 'cat-wire-rod',
    glyph: 'wire',
    uses: ['construction', 'industrial'],
    params: ['rodDiameter', 'steelGrade', 'standard'],
  },
  {
    slug: 'steel-sheets',
    group: 'flat',
    image: 'cat-steel-sheets',
    glyph: 'sheet',
    uses: ['construction', 'industrial', 'infrastructure', 'agriculture'],
    params: ['thickness', 'sheetSize', 'rollingType', 'steelGrade', 'standard'],
  },
];

export function getCategory(slug: string | undefined): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

/** Addresses from the previous version of the site, so shared links keep working. */
export const LEGACY_REDIRECTS: Record<string, string> = {
  '/why-us': '/about',
  '/news': '/',
  '/products/round-steel-pipes': '/products/steel-pipes',
  '/products/square-steel-pipes': '/products/steel-pipes',
  '/products/rectangular-steel-pipes': '/products/steel-pipes',
  '/products/galvanized-steel-pipes': '/products/steel-pipes',
  '/products/hot-rolled-steel-sheets': '/products/steel-sheets',
  '/products/cold-rolled-steel-sheets': '/products/steel-sheets',
  '/products/steel-coils': '/products/steel-sheets',
  '/products/fittings-flanges-valves': '/products/steel-flanges',
  '/products/rebar-wire-rod': '/products/reinforcing-steel-bar',
  '/products/angles-channels': '/products/steel-angles',
};
