/**
 * Size tables transcribed from the company's other price lists: seamless elbows, stainless
 * seamless pipe and stainless sheet. (The carbon seamless pipe table is in pipe-sizes.ts.)
 * Sizes are reproduced as the price lists print them. No prices are published.
 * No runtime imports: the prerender script reads this file directly with Node.
 */
export type SizeTableKey = 'elbows90' | 'stainless304' | 'stainless321' | 'stainlessSheet321';

export interface SizeTable {
  key: SizeTableKey;
  /** The date the price list it comes from is valid from. */
  validFrom: string;
  /** 'pair': outside diameter × wall, mm. 'sheet': thickness × width × length, mm. */
  shape: 'pair' | 'sheet';
  /** The unit the price list sells by; a quote request started from a size uses it. */
  unit: 't' | 'pcs';
  sizes: number[][];
}

/** Price list "Seamless steel elbows, 90°", steel grade 20, priced per piece. */
const ELBOWS_90: SizeTable = {
  key: 'elbows90',
  validFrom: '2026-09-16',
  shape: 'pair',
  unit: 'pcs',
  sizes: [
    [25, 3], [32, 3], [32, 6], [38, 4], [38, 5], [42, 4], [48, 4], [48, 6], [51, 3], [57, 4],
    [60, 4], [60, 6], [76, 4], [76, 5], [89, 4], [89, 6], [102, 4], [102, 5], [108, 5], [108, 6],
    [108, 12], [108, 14], [114, 4], [114, 5], [114, 14], [127, 5], [133, 5], [159, 5], [159, 6],
    [168, 6], [168, 8], [219, 6], [219, 8], [273, 6], [273, 8], [325, 7], [325, 8], [325, 10],
  ],
};

/** Price list "Stainless seamless pipe AISI 304 / 321", priced per tonne and per metre. */
const STAINLESS_304: SizeTable = {
  key: 'stainless304',
  validFrom: '2026-08-26',
  shape: 'pair',
  unit: 't',
  sizes: [
    [6, 1], [6, 2], [8, 1], [8, 2], [10, 1], [10, 2], [12, 1], [12, 2], [14, 2], [16, 1],
    [16, 2], [21, 2], [21, 3], [22, 2], [22, 3], [25, 2], [25, 3], [25, 4], [27, 3], [32, 3],
    [32, 4], [42, 3], [51, 3], [57, 3], [57, 4], [57, 5], [60, 6], [76, 4], [89, 4], [89, 5],
    [102, 4], [108, 5], [114, 6], [159, 5], [159, 6], [219, 6],
  ],
};

const STAINLESS_321: SizeTable = {
  key: 'stainless321',
  validFrom: '2026-08-26',
  shape: 'pair',
  unit: 't',
  sizes: [
    [20, 2], [20, 3], [25, 2], [25, 3], [32, 2], [32, 3], [32, 6], [42, 4], [57, 3], [57, 4],
    [60, 4], [60, 6], [76, 3], [76, 4], [89, 3], [89, 4], [159, 6], [218, 8],
  ],
};

/** Same price list: stainless sheet AISI 321, priced per tonne. */
const STAINLESS_SHEET_321: SizeTable = {
  key: 'stainlessSheet321',
  validFrom: '2026-08-26',
  shape: 'sheet',
  unit: 't',
  sizes: [
    [1, 1250, 3000], [2, 1250, 3000], [3, 1500, 6000], [4, 1500, 6000], [5, 1500, 6000],
    [6, 1500, 6000], [8, 1500, 6000], [10, 1500, 6000], [12, 1500, 6000], [14, 1500, 6000],
    [16, 1500, 6000], [18, 1500, 6000], [20, 1500, 6000],
  ],
};

/** The tables shown on a product page, by category. */
export const SIZE_TABLES: Record<string, SizeTable[]> = {
  'steel-pipes': [STAINLESS_304, STAINLESS_321],
  'steel-elbows': [ELBOWS_90],
  'steel-sheets': [STAINLESS_SHEET_321],
};
