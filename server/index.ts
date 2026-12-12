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
import { compress } from 'hono/compress';
import { behindProxy, can, gateOpen, openGate, sessionUser, type AppEnv } from './auth.ts';
import { SECURITY_HEADERS } from '../shared/security.ts';
import { ADMIN_ENABLED, ADMIN_KEY, DIST_DIR, HOST, MEDIA_DIR, PORT, SITE_ORIGIN } from './config.ts';
import './migrate.ts';
import { liveRendering, renderPage, renderPreview, renderRobots, renderSitemap } from './render.ts';
import { adminApi, authApi } from './routes-admin.ts';
import { quoteApi } from './routes-quote.ts';
import { ValidationError } from './site-docs.ts';
import { startTelegramListener } from './telegram.ts';

const app = new Hono<AppEnv>();

/* ------------------------------------------------------------------ compression */

// Pages, scripts, styles and JSON go out gzipped. Images are already compressed, and the live-update
// stream marks itself no-transform, so both pass through untouched.
app.use('*', compress());

/* ------------------------------------------------------------------ security headers */

app.use('*', async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value);
});

/* ------------------------------------------------------------------ one address */

// With SITE_ORIGIN set the website has one address. A visitor who arrives under another name that
// points at this server (www, a second domain) is sent on to it. Requests made straight to an IP
// address or to localhost are left alone: those are checks by the host or the operator.
if (SITE_ORIGIN) {
  const home = new URL(SITE_ORIGIN).host.toLowerCase();
  const DIRECT = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:]+\])(?::\d+)?$/i;
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
    const forwarded = behindProxy(c) ? c.req.header('x-forwarded-host')?.split(',')[0].trim() : undefined;
    const host = (forwarded || c.req.header('host') || '').toLowerCase();
    // Certificate checks look for their files under /.well-known/ on every name the host serves.
    if (!host || host === home || DIRECT.test(host) || !HOST_NAME.test(host) || c.req.path.startsWith('/.well-known/')) return next();
    const url = new URL(c.req.url);
    return c.redirect(`${SITE_ORIGIN}${url.pathname}${url.search}`, 301);
  });
}

/* ------------------------------------------------------------------ admin switch */

// The admin panel, its API and uploaded media exist only when it is switched on (TITAN_ADMIN=on in .env, then rebuild).
// While off, its pages, its API, the CMS endpoints and uploaded media all answer "not found".
const ADMIN_ONLY = /^\/(admin(\/|$)|media\/|api\/(admin|auth)(\/|$))/;
/** The same answer an address that does not exist gets. */
const notThere = (c: Context) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found.' }, 404);
  c.header('Cache-Control', 'no-cache');
  return c.html((readDist('404.html') ?? 'Not found').replaceAll('__ORIGIN__', originOf(c)), 404);
};
if (!ADMIN_ENABLED) {
  app.use('*', async (c, next) => (ADMIN_ONLY.test(c.req.path) ? notThere(c) : next()));
} else if (ADMIN_KEY) {
  // Private link (ADMIN_KEY in .env): the panel and its API do not show themselves to a browser that
  // has not opened /<ADMIN_KEY> first. Uploaded photographs stay public, the website shows them.
  const PANEL = /^\/(admin(\/|$)|api\/(admin|auth)(\/|$))/;
  app.get(`/${ADMIN_KEY}`, (c) => {
    openGate(c);
    c.header('Cache-Control', 'no-store');
    c.header('X-Robots-Tag', 'noindex, nofollow');
    return c.redirect('/admin/');
  });
  app.use('*', async (c, next) => (PANEL.test(c.req.path) && !gateOpen(c) ? notThere(c) : next()));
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

app.route('/api/public/quote', quoteApi);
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
  let decoded: string;
  try {
    decoded = decodeURIComponent(relative);
  } catch {
    return c.text('Not found', 404);
  }
  const target = path.resolve(root, '.' + path.posix.normalize('/' + decoded));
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
  // A compressed response carries the same tag marked weak (W/…); both forms mean the file is unchanged.
  if (c.req.header('if-none-match')?.replace(/^W\//, '') === etag) return c.body(null, 304);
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

// `npm run build` prerenders the website from its built-in content (scripts/prerender.mjs): one HTML
// file per page and language. With the admin panel off those files are served as they are. With it
// on, each page is rendered here from the built-in content plus what is published in the admin
// panel (server/render.ts), so a publish shows on the website straight away, without a rebuild.

const HOST_NAME = /^(?:[a-z0-9.-]{1,253}|\[[0-9a-f:]{2,45}\])(?::\d{1,5})?$/i;

/**
 * The public origin of this request, for canonical and hreflang URLs written as __ORIGIN__.
 * SITE_ORIGIN in .env settles it. Without it the origin follows the request: these headers come from
 * the visitor, so forwarding headers count only behind a local proxy, and a host is used only when
 * it looks like a host name — it is written into the page.
 */
function originOf(c: Context): string {
  if (SITE_ORIGIN) return SITE_ORIGIN;
  const proxied = behindProxy(c);
  const forwardedProto = proxied ? c.req.header('x-forwarded-proto')?.split(',')[0].trim() : undefined;
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : new URL(c.req.url).protocol.replace(':', '');
  const hosts = [proxied ? c.req.header('x-forwarded-host') : undefined, c.req.header('host')];
  const host = hosts.find((value) => value && HOST_NAME.test(value)) ?? 'localhost';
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
    const body = liveRendering ? (file === 'robots.txt' ? renderRobots() : renderSitemap()) : readDist(file);
    if (body === null) return c.text('Not found', 404);
    c.header('Cache-Control', 'no-cache');
    c.header('Content-Type', type);
    return c.body(body.replaceAll('__ORIGIN__', originOf(c)));
  });
}

app.get('*', (c) => {
  const pathname = c.req.path;
  // An address that starts with two slashes (//other-site/…) would turn the redirects below into a
  // jump to another website. Such addresses get the "not found" page instead.
  const offSite = /^[\/\\]{2,}/.test(pathname) || pathname.includes('\\');
  // Page files are reached by their clean address only (/about, not /about.html), as on static hosting.
  if (!offSite && pathname.endsWith('.html')) {
    const target = pathname.replace(/(\/index)?\.html$/, '') || '/';
    return c.redirect(target + (new URL(c.req.url).search || ''), 301);
  }
  if (!offSite && path.extname(pathname)) return sendFile(c, DIST_DIR, pathname.slice(1), 'public, max-age=3600');

  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const moved = offSite ? undefined : legacyRedirects()[clean];
  if (moved) return c.redirect(moved + (new URL(c.req.url).search || ''), 301);
  if (!offSite && clean !== pathname) return c.redirect(clean + (new URL(c.req.url).search || ''), 301);

  let segments: string[];
  try {
    segments = decodeURIComponent(clean).split('/').filter(Boolean);
  } catch {
    segments = ['..'];
  }
  const safe = !offSite && segments.every((s) => /^[a-z0-9-]+$/i.test(s)) && segments.at(-1) !== '404';

  if (liveRendering) {
    const address = safe ? clean : '/404';
    // ?preview=1 shows the saved drafts instead of the published content — to signed-in editors only.
    const user = c.req.query('preview') === '1' ? sessionUser(c) : null;
    if (user && can(user, 'content.read')) {
      const preview = renderPreview(address);
      c.header('Cache-Control', 'no-store');
      c.header('X-Robots-Tag', 'noindex, nofollow');
      return c.html(preview.html.replaceAll('__ORIGIN__', originOf(c)), preview.status);
    }
    const page = renderPage(address);
    c.header('Cache-Control', 'no-cache');
    return c.html(page.html.replaceAll('__ORIGIN__', originOf(c)), page.status);
  }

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
  console.log(`[titan] serving on http://${info.address}:${info.port}  (admin panel: ${ADMIN_ENABLED ? (ADMIN_KEY ? 'behind the private link' : '/admin') : 'off'}${ADMIN_ENABLED ? `, pages ${liveRendering ? 'rendered from published content' : 'as built'}` : ''})`);
  startTelegramListener();
});
