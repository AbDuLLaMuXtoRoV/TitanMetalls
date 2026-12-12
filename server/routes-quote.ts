/**
 * POST /api/public/quote — quote requests from the public website's form, delivered to Telegram.
 * When the admin panel is on, each request is also kept in its inquiry inbox, so a request is
 * not lost if Telegram cannot be reached.
 * On Cloudflare Pages the same endpoint runs as functions/api/public/quote.ts (Telegram only).
 */
import { Hono } from 'hono';
import { deliverQuote, isConfigured, parseQuote, quoteReference } from '../shared/quote.ts';
import { clientIp, rateLimit, type AppEnv } from './auth.ts';
import { ADMIN_ENABLED } from './config.ts';
import { storeInquiry } from './routes-public.ts';
import { liveCategories } from './site-docs.ts';
import { config } from './telegram.ts';

export const quoteApi = new Hono<AppEnv>();

quoteApi.post('/', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid' }, 400);
  }
  const parsed = parseQuote(body, ADMIN_ENABLED ? liveCategories().added : []);
  // A bot filled the hidden field: pretend it worked and send nothing.
  if (parsed.kind === 'bot') return c.json({ ok: true, delivered: true, reference: quoteReference() });

  const wait = rateLimit(`quote:${clientIp(c)}`, 5, 10 * 60_000);
  if (wait) return c.json({ error: 'rate_limited', retryAfter: wait }, 429);
  if (parsed.kind === 'invalid') return c.json({ error: 'validation', fields: parsed.fields }, 422);

  const reference = quoteReference();
  const settings = config();
  let delivered = false;
  if (isConfigured(settings)) {
    try {
      delivered = await deliverQuote(settings, parsed.quote, reference, (m) => console.error(`[telegram] ${m}`));
    } catch (error) {
      console.error(`[quote] ${(error as Error).message}`);
    }
  }
  // The inbox counts as received: the team sees the request in the admin panel either way.
  let stored = false;
  if (ADMIN_ENABLED) {
    try {
      storeInquiry(parsed.quote, reference, delivered);
      stored = true;
    } catch (error) {
      console.error(`[quote] could not store the inquiry: ${(error as Error).message}`);
    }
  }
  if (delivered || stored) return c.json({ ok: true, delivered: true, reference }, 201);
  if (!isConfigured(settings)) return c.json({ ok: false, delivered: false, reference, error: 'not_configured' }, 503);
  return c.json({ ok: false, delivered: false, reference }, 502);
});
