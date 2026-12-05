/**
 * Security headers for every response — one list, used by the Node server (server/index.ts) and
 * written into dist/_headers for static hosting (scripts/prerender.mjs).
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // Yandex Maps is the only third party: the Contacts page embeds the company's listing in a frame.
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; frame-src 'self' https://yandex.uz https://yandex.ru; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
};
