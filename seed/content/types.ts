/** Shapes of the original content dictionaries, kept as the seed source for the CMS database. */
import type { en } from './en';

export type Dictionary = typeof en;

export interface SpecRow {
  label: string;
  /** `null` renders the translated "on request" placeholder. */
  value: string | null;
}

export interface ProductCopy {
  name: string;
  short: string;
  description: string[];
  material: string;
  applications: string[];
  specs: SpecRow[];
  specify: string[];
}

export interface IndustryCopy {
  name: string;
  lead: string;
  text: string;
}

export interface ArticleSection {
  heading?: string;
  paragraphs: string[];
  list?: string[];
}

export interface ArticleCopy {
  title: string;
  excerpt: string;
  sections: ArticleSection[];
}
