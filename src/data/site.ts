/**
 * Company facts shown on the public website — one place, no runtime imports
 * (the prerender script reads this file directly with Node).
 *
 * Sources: the brief of the redesign (phone, email, address, 7 years, nationwide delivery,
 * nine product categories), the company price lists (legal name, TIN; seamless pipe sizes from the
 * list valid from 08.09.2026, elbows from 16.09.2026, stainless pipe and sheet from 26.08.2026) and
 * the company's Telegram card (Telegram handles).
 * Anything not confirmed is rendered with a "to be confirmed" note, never invented.
 *
 * These are the built-in values. When the admin panel is on, values published under
 * Company settings are laid over them before a page renders (src/content.ts).
 */
export interface SiteFacts {
  brand: string;
  yearsOnMarket: number;
  phone: { display: string; href: string };
  /** Separate number for job enquiries (Vacancies page). */
  jobsPhone: { display: string; href: string };
  email: string;
  telegram: { handle: string; href: string };
  telegramChannel: { handle: string; href: string };
  taxId: string;
  priceListDate: string;
  yandexMaps: { orgName: string; orgId: string; href: string; lon: number; lat: number };
  indexable: boolean;
}

export const SITE: SiteFacts = {
  brand: 'TITAN METALLS',
  yearsOnMarket: 7,
  phone: { display: '+998 77 188 70 79', href: 'tel:+998771887079' },
  /** Supplied by the user on 2026-12-10: people call it to ask about work at the company. */
  jobsPhone: { display: '+998 93 040 01 00', href: 'tel:+998930400100' },
  /** Exactly as supplied. The domain is unconfirmed, so it is shown as text and never as a mailto: link. */
  email: 'admin@titan_metalls',
  telegram: { handle: '@titan_metalls', href: 'https://t.me/titan_metalls' },
  telegramChannel: { handle: '@Metall_trubi', href: 'https://t.me/Metall_trubi' },
  taxId: '310173706',
  /** The seamless pipe sizes on the Steel Pipes page are transcribed from this price list. */
  priceListDate: '2026-09-08',
  /**
   * The company's own Yandex Maps listing, supplied by the client on 2026-12-04 as the exact location
   * (Tashkent Ring Road, Zarafshon MFY, Uchtepa District). The Contacts page embeds this listing.
   */
  yandexMaps: {
    orgName: 'titan_metalls',
    orgId: '4837796595',
    href: 'https://yandex.uz/maps/org/titan_metalls/4837796595/',
    lon: 69.162813,
    lat: 41.319923,
  },
  /**
   * Demonstration build: pages carry noindex and robots.txt disallows crawling.
   * Switch to true when the site goes live on the company domain.
   */
  indexable: false,
};

/**
 * Where online quote requests go (see src/services/inquiry.ts):
 * 'telegram' posts them to the server, which forwards them to the company's Telegram bot;
 * 'demo' simulates submission without sending anything.
 */
export const INQUIRY_MODE: 'telegram' | 'demo' = 'telegram';
