import { CATEGORIES, type Category } from '../data/catalog';
import { DICTIONARIES } from '../i18n';

/**
 * Folds text so that one query finds a product in any language and either Uzbek spelling:
 * lower case, accents removed (ö → o, ş → s), apostrophes dropped (oʻ → o), sh/ch folded
 * (so "shveller" matches "şveller"), ё → е.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'ʻʼ‘`]/g, '')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Everything a category can be found by: its name, description and keywords in all three languages.
 * Built on first use, so it reflects the catalogue after published content has been applied.
 */
let haystack: Map<string, string> | null = null;
function haystackOf(slug: string): string {
  haystack ??= new Map<string, string>(
    CATEGORIES.map((c) => [
      c.slug,
      normalize(
        Object.values(DICTIONARIES)
          .map((t) => {
            const p = t.products[c.slug as keyof typeof t.products];
            return p ? `${p.name} ${p.short} ${p.keywords}` : '';
          })
          .join(' '),
      ),
    ]),
  );
  return haystack.get(slug) ?? '';
}

/** Forget the index (the catalogue or its texts were replaced). */
export function resetSearch(): void {
  haystack = null;
}

/** True when every word of the query is found in the category (prefix match per word). */
export function matches(category: Category, query: string): boolean {
  const words = normalize(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const hay = haystackOf(category.slug);
  const tokens = hay.split(' ');
  return words.every((w) => tokens.some((token) => token.startsWith(w)) || hay.includes(w));
}
