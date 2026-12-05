/**
 * TITAN METALLS server: one origin for the public website, the quote endpoint (/api/public/quote)
 * and — only when TITAN_ADMIN=on — the admin panel (/admin), its API and uploaded media (/media).
 * Run with `npm start`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from './auth.ts';
import { SECURITY_HEADERS } from '../shared/security.ts';
import { ADMIN_ENABLED, DIST_DIR, HOST, MEDIA_DIR, PORT } from './config.ts';
import { migrate } from './db.ts';
import { ValidationError } from './entities.ts';
import { contentPayload } from './html.ts';
import { adminApi, authApi } from './routes-admin.ts';
import { previewApi, publicApi } from './routes-public.ts';
import { quoteApi } from './routes-quote.ts';
import { startTelegramListener } from './telegram.ts';

const applied = migrate();
if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);

const app = new Hono<AppEnv>();

/* ------------------------------------------------------------------ security headers */

app.use('*', async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value);
});

/* ------------------------------------------------------------------ admin switch */

// The admin panel stays off until the client asks for it (TITAN_ADMIN=on in .env, then rebuild).
// While off, its pages, its API, the CMS endpoints and uploaded media all answer "not found".
const ADMIN_ONLY = /^\/(admin(\/|$)|media\/|api\/(admin|auth|preview)(\/|$)|api\/public\/(content|events|inquiries)(\/|$))/;
if (!ADMIN_ENABLED) {
  app.use('*', async (c, next) => {
    if (!ADMIN_ONLY.test(c.req.path)) return next();
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found.' }, 404);
    c.header('Cache-Control', 'no-cache');
    return c.html((readDist('404.html') ?? 'Not found').replaceAll('__ORIGIN__', originOf(c)), 404);
  });
}

/* ------------------------------------------------------------------ API */

// Request size caps: the contact form is tiny, editor saves are small JSON, uploads are image batches.
const tooLarge = (c: Context) => c.json({ error: 'The request is too large.' }, 413);
app.use('/api/public/*', bodyLimit({ maxSize: 64 * 1024, onError: tooLarge }));
app.use('/api/auth/*', bodyLimit({ maxSize: 16 * 1024, onError: tooLarge }));
app.use('/api/admin/media', bodyLimit({ maxSize: 20 * 16 * 1024 * 1024, onError: tooLarge }));
app.use('/api/admin/media/*', bodyLimit({ maxSize: 16 * 1024 * 1024, onError: tooLarge }));
app.use('/api/admin/*', async (c, next) => {
  if (c.req.path.startsWith('/api/admin/media')) return next();
  return bodyLimit({ maxSize: 2 * 1024 * 1024, onError: tooLarge })(c, next);
});

app.get('/api/public/content', (c) => {
  const payload = contentPayload();
  const etag = `"v${payload.version}"`;
  c.header('ETag', etag);
  c.header('Cache-Control', 'no-cache');
  if (c.req.header('if-none-match') === etag) return c.body(null, 304);
  c.header('Content-Type', 'application/json; charset=utf-8');
  if ((c.req.header('accept-encoding') ?? '').includes('gzip')) {
    c.header('Content-Encoding', 'gzip');
    c.header('Vary', 'Accept-Encoding');
    return c.body(new Uint8Array(payload.gz));
  }
  return c.body(payload.json);
});
app.route('/api/public/quote', quoteApi);
app.route('/api/public', publicApi);
app.route('/api/preview', previewApi);
app.route('/api/auth', authApi);
app.route('/api/admin', adminApi);
app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));

app.onError((error, c) => {
  if (error instanceof ValidationError) return c.json({ error: error.message, field: error.field }, 422);
  console.error(error);
  return c.json({ error: 'Something went wrong on the server.' }, 500);
});

/* ------------------------------------------------------------------ files */

const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

/** Serves a file from `root` without ever leaving it. */
function sendFile(c: Context, root: string, relative: string, cache: string) {
  const target = path.resolve(root, '.' + path.posix.normalize('/' + decodeURIComponent(relative)));
  if (!target.startsWith(root + path.sep)) return c.text('Not found', 404);
  let stat: fs.Stats;
  try {
    stat = fs.statSync(target);
  } catch {
    return c.text('Not found', 404);
  }
  if (!stat.isFile()) return c.text('Not found', 404);
  const etag = `"${stat.size.toString(36)}-${stat.mtimeMs.toString(36)}"`;
  c.header('ETag', etag);
  c.header('Cache-Control', cache);
  c.header('Content-Type', TYPES[path.extname(target).toLowerCase()] ?? 'application/octet-stream');
  if (c.req.header('if-none-match') === etag) return c.body(null, 304);
  return c.body(new Uint8Array(fs.readFileSync(target)));
}

app.get('/media/*', (c) => sendFile(c, MEDIA_DIR, c.req.path.slice('/media/'.length), 'public, max-age=31536000, immutable'));
app.get('/assets/*', (c) => sendFile(c, path.join(DIST_DIR, 'assets'), c.req.path.slice('/assets/'.length), 'public, max-age=31536000, immutable'));

/* ------------------------------------------------------------------ admin app */

app.get('/admin', (c) => c.redirect('/admin/'));
app.get('/admin/*', (c) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  return c.html(fs.readFileSync(path.join(DIST_DIR, 'admin', 'index.html'), 'utf8'));
});

/* ------------------------------------------------------------------ public website */

// The public website is prerendered by `npm run build` (scripts/prerender.mjs) from local content:
// one HTML file per page and language. It is deliberately not connected to the CMS in this phase.

/** The public origin of this request, for canonical and hreflang URLs written as __ORIGIN__. */
function originOf(c: Context): string {
  const proto = c.req.header('x-forwarded-proto') ?? new URL(c.req.url).protocol.replace(':', '');
  const host = c.req.header('x-forwarded-host') ?? c.req.header('host') ?? 'localhost';
  return `${proto}://${host}`;
}

function readDist(relative: string): string | null {
  const target = path.resolve(DIST_DIR, relative);
  if (!target.startsWith(DIST_DIR + path.sep)) return null;
  try {
    return fs.readFileSync(target, 'utf8');
  } catch {
    return null;
  }
}

let legacy: Record<string, string> | null = null;
function legacyRedirects(): Record<string, string> {
  legacy ??= JSON.parse(readDist('redirects.json') ?? '{}') as Record<string, string>;
  return legacy;
}

for (const [file, type] of [
  ['robots.txt', 'text/plain; charset=utf-8'],
  ['sitemap.xml', 'application/xml; charset=utf-8'],
] as const) {
  app.get(`/${file}`, (c) => {
    const body = readDist(file);
    if (body === null) return c.text('Not found', 404);
    c.header('Cache-Control', 'no-cache');
    c.header('Content-Type', type);
    return c.body(body.replaceAll('__ORIGIN__', originOf(c)));
  });
}

app.get('*', (c) => {
  const pathname = c.req.path;
  // Page files are reached by their clean address only (/about, not /about.html), as on static hosting.
  if (pathname.endsWith('.html')) {
    const target = pathname.replace(/(\/index)?\.html$/, '') || '/';
    return c.redirect(target + (new URL(c.req.url).search || ''), 301);
  }
  if (path.extname(pathname)) return sendFile(c, DIST_DIR, pathname.slice(1), 'public, max-age=3600');

  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const moved = legacyRedirects()[clean];
  if (moved) return c.redirect(moved + (new URL(c.req.url).search || ''), 301);
  if (clean !== pathname) return c.redirect(clean + (new URL(c.req.url).search || ''), 301);

  let segments: string[];
  try {
    segments = decodeURIComponent(clean).split('/').filter(Boolean);
  } catch {
    segments = ['..'];
  }
  const safe = segments.every((s) => /^[a-z0-9-]+$/i.test(s)) && segments.at(-1) !== '404';
  let status: 200 | 404 = 200;
  // Pages are prerendered as <path>.html (see scripts/prerender.mjs); the home page is index.html.
  let html = safe ? readDist(segments.length ? `${segments.join('/')}.html` : 'index.html') : null;
  if (html === null) {
    status = 404;
    const lang = segments[0] === 'ru' || segments[0] === 'uz' ? segments[0] : '';
    html = readDist(lang ? `${lang}/404.html` : '404.html') ?? 'Not found';
  }
  c.header('Cache-Control', 'no-cache');
  return c.html(html.replaceAll('__ORIGIN__', originOf(c)), status);
});

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
  console.log(`[titan] serving on http://${info.address}:${info.port}  (admin panel: ${ADMIN_ENABLED ? '/admin' : 'off'})`);
  startTelegramListener();
});
