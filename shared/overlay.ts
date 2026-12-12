/**
 * The content overlay: everything published through the admin panel that differs from the
 * website's built-in content (dictionaries, company facts, catalogue, photographs).
 *
 * The server builds it from the published documents (server/site-docs.ts); the website lays it
 * over its built-in content before rendering (src/content.ts) — on the server for the HTML,
 * and in the browser from the copy embedded in the page, so both render the same thing.
 */
import type { Lang } from './types.ts';

/** A photograph from the media library standing in for a built-in one. Files are `<base>-<width>.webp`. */
export interface OverlayPhoto {
  base: string;
  widths: number[];
  width: number;
  height: number;
}

export interface OverlayProductText {
  name: string;
  short: string;
  lead: string;
  body: string[];
  keywords: string;
  /** Description of the photograph for screen readers. */
  imageAlt: string;
}

/** A catalogue category that was edited or added in the admin panel — the complete record. */
export interface OverlayProduct {
  slug: string;
  group: string;
  uses: string[];
  params: string[];
  glyph: string;
  focus: string;
  tr: Record<Lang, OverlayProductText>;
}

export interface OverlaySite {
  phone?: string;
  jobsPhone?: string;
  email?: string;
  telegram?: string;
  telegramChannel?: string;
  taxId?: string;
  priceListDate?: string;
  yearsOnMarket?: number;
  mapsUrl?: string;
  mapsLat?: number;
  mapsLon?: number;
  indexable?: boolean;
}

export interface SiteOverlay {
  version: number;
  /** True when this is the saved draft shown to a signed-in editor, not the published content. */
  preview?: boolean;
  /** Changed texts: dictionary path ("home.hero.line1", "home.why.items.0.title") → text, per language. */
  strings: Partial<Record<Lang, Record<string, string>>>;
  site: OverlaySite;
  /** Replaced photographs, by image key ("hero-pipes", "cat-steel-pipes"). */
  photos: Record<string, OverlayPhoto>;
  /** Edited and added categories, by slug. */
  products: Record<string, OverlayProduct>;
  /** The categories shown on the website, in order — only when that differs from the built-in catalogue. */
  order: string[] | null;
}

export function emptyOverlay(version = 0): SiteOverlay {
  return { version, strings: {}, site: {}, photos: {}, products: {}, order: null };
}

export function isEmptyOverlay(o: SiteOverlay): boolean {
  return (
    !o.preview &&
    !o.order &&
    Object.keys(o.site).length === 0 &&
    Object.keys(o.photos).length === 0 &&
    Object.keys(o.products).length === 0 &&
    Object.values(o.strings).every((s) => !s || Object.keys(s).length === 0)
  );
}

/** A phone number as a tel: link ("+998 77 188 70 79" → "tel:+998771887079"). */
export function phoneHref(display: string): string {
  const digits = display.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits.startsWith('+') ? digits : `+${digits}`}` : '';
}

const MAPS_RE = /^https:\/\/yandex\.(?:uz|ru|com)\/maps\/org\/([\w-]+)\/(\d+)\/?(?:\?.*)?$/i;

/** The organisation name and id inside a Yandex Maps listing link, or null when it is not one. */
export function parseMapsUrl(url: string): { orgName: string; orgId: string } | null {
  const m = MAPS_RE.exec(url.trim());
  return m ? { orgName: m[1], orgId: m[2] } : null;
}
