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
export const SEED_IMAGES_DIR = path.join(ROOT, 'seed', 'images');

/** The admin panel is off until the client asks for it. Set TITAN_ADMIN=on in .env and rebuild to enable. */
export const ADMIN_ENABLED = process.env.TITAN_ADMIN === 'on';

export const PORT = Number(process.env.PORT || 4173);
export const HOST = process.env.HOST || '127.0.0.1';

/** Sessions without "remember me" end after this many hours of the browser staying open. */
export const SESSION_HOURS = 12;
export const REMEMBER_DAYS = 30;

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
