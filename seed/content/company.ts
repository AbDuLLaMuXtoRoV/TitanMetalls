/**
 * Company facts used across the site.
 *
 * Everything here comes from materials supplied by the company:
 *  - price list valid from 14.04.2026 (legal name, registered address, INN, stock and terms)
 *  - the company's Telegram channel card (phone, Telegram handles, delivery, product range)
 *
 * Anything NOT confirmed by those sources (email, working hours) is exposed as a
 * placeholder in the translation files and rendered with a "demo" tag.
 */
export const company = {
  brand: 'TITAN METALLS',
  yearsOnMarket: 7,
  phone: {
    display: '+998 77 1887079',
    href: 'tel:+998771887079',
  },
  telegram: {
    handle: '@titan_metalls',
    href: 'https://t.me/titan_metalls',
  },
  telegramChannel: {
    handle: '@Metall_trubi',
    href: 'https://t.me/Metall_trubi',
  },
  inn: '310173706',
  /** ISO date of the price list the seamless pipe data is taken from. */
  priceListDate: '2026-04-14',
  mapsHref:
    'https://www.google.com/maps/search/?api=1&query=Toshkent+halqa+avtomobil+yo%27li+132%2F4+Uchtepa+Tashkent',
} as const;
