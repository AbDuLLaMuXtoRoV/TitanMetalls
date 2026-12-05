import type { ImageKey } from './images';

export const ARTICLE_SLUGS = [
  'seamless-or-welded-pipes',
  'hot-rolled-and-cold-rolled-sheet',
  'preparing-a-steel-inquiry',
  'galvanized-pipes-zinc-coating',
  'seamless-pipe-range',
] as const;

export type ArticleSlug = (typeof ARTICLE_SLUGS)[number];
export type ArticleCategory = 'guide' | 'update';

export interface Article {
  slug: ArticleSlug;
  /** ISO date. Demo dates — the whole news section is demonstration content. */
  date: string;
  category: ArticleCategory;
  image: ImageKey;
  focus?: string;
}

/** Newest first. */
export const articles: Article[] = [
  { slug: 'seamless-or-welded-pipes', date: '2026-11-12', category: 'guide', image: 'news-bundle' },
  { slug: 'hot-rolled-and-cold-rolled-sheet', date: '2026-10-02', category: 'guide', image: 'news-coils' },
  { slug: 'preparing-a-steel-inquiry', date: '2026-08-20', category: 'guide', image: 'news-frame', focus: '50% 30%' },
  { slug: 'galvanized-pipes-zinc-coating', date: '2026-06-05', category: 'guide', image: 'news-zinc' },
  { slug: 'seamless-pipe-range', date: '2026-04-14', category: 'update', image: 'news-lines', focus: '50% 70%' },
];

export function getArticle(slug: string | undefined): Article | undefined {
  return articles.find((a) => a.slug === slug);
}
