import { pipeStandard, seamlessSizes, type PipeStandard } from '../data/pipe-sizes';
import type { Lang } from '../i18n/types';

/** Density of carbon steel used for theoretical pipe weight (the GOST tables use 7.85 g/cm³). */
export const STEEL_DENSITY = 7.85;

export type PipeKind = 'cold' | 'hot';

export interface PipeSize {
  /** Outside diameter, mm. */
  d: number;
  /** Wall thickness, mm. */
  s: number;
  kind: PipeKind;
  /** Number of the GOST the price list gives for this size. */
  standard: PipeStandard;
  /** Stable id used in URLs: "108x4", "57x3.5". */
  id: string;
}

export const pipeSizes: PipeSize[] = [
  ...seamlessSizes.cold.map(([d, s]) => ({ d, s, kind: 'cold' as const, standard: pipeStandard('cold', d), id: `${d}x${s}` })),
  ...seamlessSizes.hot.map(([d, s]) => ({ d, s, kind: 'hot' as const, standard: pipeStandard('hot', d), id: `${d}x${s}` })),
];

export const DEFAULT_PIPE = pipeSizes.find((size) => size.id === '108x4') ?? pipeSizes[0];

export function findPipe(id: string | null | undefined): PipeSize | undefined {
  return id ? pipeSizes.find((size) => size.id === id) : undefined;
}

/** Theoretical weight of one metre of round pipe, kg: π·ρ·s·(D − s) / 1000. */
export function kgPerMetre({ d, s }: Pick<PipeSize, 'd' | 's'>): number {
  return (Math.PI * STEEL_DENSITY * s * (d - s)) / 1000;
}

export function metresPerTonne(size: Pick<PipeSize, 'd' | 's'>): number {
  return 1000 / kgPerMetre(size);
}

export function insideDiameter({ d, s }: Pick<PipeSize, 'd' | 's'>): number {
  return d - 2 * s;
}

/**
 * Uzbek copy on this site writes decimal commas and space-grouped thousands (7,85 · 1 169),
 * but browsers disagree on the uz-Latn number format, so Uzbek borrows the Russian pattern.
 */
const LOCALES: Record<Lang, string> = { en: 'en-US', ru: 'ru-RU', uz: 'ru-RU' };

/** Locale-aware number: 1,169.3 in English, 1 169,3 in Russian and Uzbek. */
export function formatNumber(value: number, lang: Lang, maxFractionDigits = 2): string {
  return new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: maxFractionDigits }).format(value);
}

/** "108 × 4", "57 × 3,5" — the size as printed on a price list. */
export function formatSize({ d, s }: Pick<PipeSize, 'd' | 's'>, lang: Lang): string {
  return `${formatNumber(d, lang)} × ${formatNumber(s, lang, 1)}`;
}

/** Parses "12", "12.5" or "12,5"; returns NaN for anything else. */
export function parseQuantity(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d*\.?\d+$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}
