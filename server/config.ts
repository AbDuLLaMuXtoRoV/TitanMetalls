import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Server-side secrets (the Telegram bot token) live in .env next to package.json; it is never bundled.
if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));

/** Everything the server writes lives here: the database and uploaded media. Override with TITAN_DATA_DIR. */
export const DATA_DIR = process.env.TITAN_DATA_DIR ? path.resolve(process.env.TITAN_DATA_DIR) : path.join(ROOT, 'storage');
export const DB_PATH = path.join(DATA_DIR, 'titan.db');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
export const DIST_DIR = path.join(ROOT, 'dist');

/** The admin panel, and rendering pages from the content published in it. TITAN_ADMIN=on in .env, then rebuild. */
export const ADMIN_ENABLED = process.env.TITAN_ADMIN === 'on';

/**
 * The website's public address, for example https://example.uz. When set, canonical links, the sitemap
 * and social previews always use it. When empty they follow the address each request arrived at.
 */
export const SITE_ORIGIN = (() => {
  const value = (process.env.SITE_ORIGIN ?? '').trim().replace(/\/+$/, '');
  if (!value) return '';
  if (!/^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(value)) {
    throw new Error(`SITE_ORIGIN must look like https://example.uz — got ${value}`);
  }
  return value;
})();

export const PORT = Number(process.env.PORT || 4173);
export const HOST = process.env.HOST || '127.0.0.1';

/** Sessions without "remember me" end after this many hours of the browser staying open. */
export const SESSION_HOURS = 12;
export const REMEMBER_DAYS = 30;

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
