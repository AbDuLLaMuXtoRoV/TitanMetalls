import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { LANGS, type Lang } from '../shared/types.ts';
import { clientIp, rateLimit, requirePermission, requireUser, type AppEnv } from './auth.ts';
import { draftContent, publishedContent } from './content.ts';
import { get, run } from './db.ts';
import { broadcast, subscribe, type Channel } from './events.ts';

export const publicApi = new Hono<AppEnv>();

/** Server-sent events stream; used by the public site (content) and the admin (inquiries). */
export function eventStream(channel: Channel) {
  return (c: Context<AppEnv>) => {
    // streamSSE sets its own Cache-Control; no-transform is re-applied on the response below,
    // because proxies such as Cloudflare buffer (and compress) event streams without it.
    const res = streamSSE(c, async (stream) => {
      const off = subscribe(channel, (event, data) => {
        void stream.writeSSE({ event, data: JSON.stringify(data) });
      });
      stream.onAbort(off);
      await stream.writeSSE({ event: 'ready', data: '{}' });
      while (!stream.aborted) {
        await stream.sleep(20_000);
        if (!stream.aborted) await stream.writeSSE({ event: 'ping', data: '{}' });
      }
      off();
    });
    res.headers.set('Cache-Control', 'no-cache, no-transform');
    res.headers.set('X-Accel-Buffering', 'no');
    return res;
  };
}

publicApi.get('/events', eventStream('public'));

/* ------------------------------------------------------------------ inquiries from the contact form */

const PHONE_RE = /^\+?[\d\s().-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

publicApi.post('/inquiries', async (c) => {
  const wait = rateLimit(`inquiry:${clientIp(c)}`, 5, 10 * 60_000);
  if (wait) return c.json({ error: 'rate_limited', retryAfter: wait }, 429);
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid' }, 400);
  }
  const str = (key: string, max: number) => (typeof body[key] === 'string' ? (body[key] as string).trim().slice(0, max) : '');
  // Honeypot: real visitors never see or fill this field.
  if (str('website', 200)) return c.json({ ok: true });
  const fullName = str('fullName', 120);
  const company = str('company', 160);
  const phone = str('phone', 40);
  const email = str('email', 160);
  const category = str('category', 90);
  const message = str('message', 4000);
  const lang = (LANGS as readonly string[]).includes(str('lang', 2)) ? (str('lang', 2) as Lang) : 'en';
  const errors: Record<string, string> = {};
  if (fullName.length < 2) errors.fullName = 'name';
  if (!company) errors.company = 'required';
  const digits = phone.replace(/\D/g, '');
  if (!PHONE_RE.test(phone) || digits.length < 7 || digits.length > 15) errors.phone = 'phone';
  if (email && !EMAIL_RE.test(email)) errors.email = 'email';
  if (!category) errors.category = 'category';
  if (message.length < 10) errors.message = 'message';
  if (Object.keys(errors).length) return c.json({ error: 'validation', fields: errors }, 422);

  // Resolve the product label from published content; anything unknown is stored as "other".
  const bundle = publishedContent().bundles.en;
  const product = bundle.products.find((p) => p.slug === category);
  const slug = product ? product.slug : 'other';
  const label = product ? product.name : 'Other / not sure';
  const { lastId } = run(
    'INSERT INTO inquiries (full_name, company, phone, email, product_slug, product_label, message, lang) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    fullName, company, phone, email, slug, label, message, lang,
  );
  broadcast('admin', 'inquiry', { id: lastId, name: fullName, product: label });
  return c.json({ ok: true, id: lastId }, 201);
});

/* ------------------------------------------------------------------ preview (signed-in admins only) */

export const previewApi = new Hono<AppEnv>();
previewApi.use('*', requireUser, requirePermission('content.read'));
previewApi.get('/content', (c) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  return c.json(draftContent());
});

export function unreadInquiries(): number {
  return get<{ n: number }>('SELECT COUNT(*) AS n FROM inquiries WHERE read_at IS NULL')?.n ?? 0;
}
