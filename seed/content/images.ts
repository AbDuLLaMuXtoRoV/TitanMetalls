/** Keys of the original photography in seed/images (`<key>-<width>.webp`). */
const WIDE_KEYS = [
  'hero-pipes',
  'experience-racks',
  'product-coils',
  'about-hero',
  'products-hero',
  'industries-hero',
  'why-hero',
  'texture-bars',
] as const;

const STANDARD_KEYS = [
  'intro-pipe-ends',
  'product-round',
  'product-square',
  'product-rectangular',
  'product-galvanized',
  'product-hot-rolled',
  'product-cold-rolled',
  'product-fittings',
  'product-rebar',
  'product-angles',
  'industry-construction',
  'industry-infrastructure',
  'industry-engineering',
  'industry-manufacturing',
  'industry-agriculture',
  'industry-energy',
  'about-profiles',
  'about-racks',
  'about-pipes-dark',
  'why-channels',
  'contacts-yard',
  'news-bundle',
  'news-coils',
  'news-zinc',
  'news-lines',
  'news-frame',
] as const;

export type ImageKey = (typeof WIDE_KEYS)[number] | (typeof STANDARD_KEYS)[number];
