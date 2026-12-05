/**
 * POST /api/public/quote — quote requests from the public website's form, delivered to Telegram.
 * Independent of the CMS: nothing is stored in the database and the admin panel is not involved.
 * The same endpoint runs on Cloudflare Pages as functions/api/public/quote.ts.
 */
import { Hono } from 'hono';
import { deliverQuote, isConfigured, parseQuote, quoteReference } from '../shared/quote.ts';
import { clientIp, rateLimit, type AppEnv } from './auth.ts';
import { config } from './telegram.ts';

export const quoteApi = new Hono<AppEnv>();

quoteApi.post('/', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid' }, 400);
  }
  const parsed = parseQuote(body);
  // A bot filled the hidden field: pretend it worked and send nothing.
  if (parsed.kind === 'bot') return c.json({ ok: true, delivered: true, reference: quoteReference() });

  const wait = rateLimit(`quote:${clientIp(c)}`, 5, 10 * 60_000);
  if (wait) return c.json({ error: 'rate_limited', retryAfter: wait }, 429);
  if (parsed.kind === 'invalid') return c.json({ error: 'validation', fields: parsed.fields }, 422);

  const reference = quoteReference();
  const settings = config();
  if (!isConfigured(settings)) return c.json({ ok: false, delivered: false, reference, error: 'not_configured' }, 503);
  try {
    const delivered = await deliverQuote(settings, parsed.quote, reference, (m) => console.error(`[telegram] ${m}`));
    return c.json({ ok: delivered, delivered, reference }, delivered ? 201 : 502);
  } catch (error) {
    console.error(`[quote] ${(error as Error).message}`);
    return c.json({ ok: false, delivered: false, reference }, 502);
  }
});
