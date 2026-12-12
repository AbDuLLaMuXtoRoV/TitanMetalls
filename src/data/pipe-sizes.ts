/**
 * Seamless pipe sizes — outside diameter × wall thickness, mm.
 * Transcribed from the company price list valid from 08.09.2026 (steel grade 20, sold per tonne).
 * No prices are published.
 * The pipe selector on the Steel Pipes page and the size chart on the homepage work from this table.
 */
export const seamlessSizes: { cold: [number, number][]; hot: [number, number][] } = {
  cold: [
    [16, 3], [20, 2.5], [22, 3], [25, 2.5], [27, 3.2], [27, 3.5], [28, 3], [28, 4],
    [32, 3], [32, 3.5], [32, 4], [32, 6], [34, 4], [38, 3], [38, 4], [38, 5], [42, 3.5],
    [42, 4], [42, 5], [48, 3.5], [48, 4], [48, 6], [51, 2.5], [51, 3], [51, 4],
  ],
  hot: [
    [57, 3.5], [57, 4], [57, 5], [57, 13], [60, 4], [60, 6], [76, 3.5], [76, 4], [76, 5],
    [89, 3.5], [89, 4], [89, 5], [89, 6], [102, 4], [102, 5], [108, 4], [108, 5], [108, 6],
    [108, 8], [114, 4], [114, 4.5], [114, 5], [114, 6], [127, 4], [127, 5], [133, 4.5],
    [133, 5], [159, 5], [159, 6], [159, 8], [168, 6], [168, 8], [168, 10], [219, 6], [219, 8],
    [219, 10], [273, 6], [273, 8], [273, 10], [325, 6], [325, 8], [325, 10], [426, 8],
    [426, 10], [426, 12], [530, 8], [530, 10],
  ],
};

/** The two standards the price list names, by their number. */
export type PipeStandard = '8734-75' | '8732-78';

/**
 * The standard the price list gives for a size: the cold-rolled sizes from 16 × 3 to 32 × 6 are
 * listed to GOST 8734-75, every other size (cold-rolled from 34 × 4, and all hot-rolled) to
 * GOST 8732-78. Reproduced as the price list prints it.
 */
export function pipeStandard(kind: 'cold' | 'hot', outsideDiameter: number): PipeStandard {
  return kind === 'cold' && outsideDiameter <= 32 ? '8734-75' : '8732-78';
}

/** Unique outside diameters across the seamless range, ascending. */
export const seamlessDiameters: number[] = Array.from(
  new Set([...seamlessSizes.cold, ...seamlessSizes.hot].map(([d]) => d)),
).sort((a, b) => a - b);
