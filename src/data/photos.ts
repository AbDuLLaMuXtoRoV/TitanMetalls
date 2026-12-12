/**
 * The photographs the website can show, by key. Starts as the built-in set (public/images,
 * listed in images.ts); photographs replaced or added through the admin panel are registered
 * here before a page renders (src/content.ts).
 * No runtime imports beyond the generated list: the prerender script reads this with Node.
 */
import { IMAGES, type ImageKey } from './images.ts';

export interface PhotoMeta {
  /** Files are `<base>-<width>.webp`. */
  base: string;
  widths: readonly number[];
  width: number;
  height: number;
}

/** A built-in photograph, or the key of one registered at run time. */
export type PhotoKey = ImageKey | (string & {});

export const PHOTOS: Record<string, PhotoMeta> = Object.fromEntries(
  Object.entries(IMAGES).map(([key, meta]) => [key, { base: `/images/${key}`, widths: meta.widths, width: meta.width, height: meta.height }]),
);

/** Address of a photograph at the listed width closest to (and not below, when possible) the one asked for. */
export function photoUrl(key: PhotoKey, width?: number): string {
  const meta = PHOTOS[key];
  if (!meta) return '';
  const widths = meta.widths;
  const w = width === undefined ? (widths[1] ?? widths[0]) : (widths.find((x) => x >= width) ?? widths[widths.length - 1]);
  return `${meta.base}-${w}.webp`;
}
