/**
 * Cloudflare Pages Function: POST /api/public/quote — the hosted twin of server/routes-quote.ts.
 *
 * Settings live in the Pages project (Settings → Variables and Secrets), never in the site files:
 *   TELEGRAM_BOT_TOKEN (secret), TELEGRAM_CHAT_IDS, TELEGRAM_LANG.
 */
import { deliverQuote, isConfigured, parseQuote, quoteReference, telegramConfig } from '../../../shared/quote.ts';

interface Context {
  request: Request;
  env: Record<string, string | undefined>;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

// Best-effort limit per visitor within one worker instance (5 requests per 10 minutes).
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((at) => now - at < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) return json({ error: 'too_large' }, 413);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid' }, 400);
  }
  const parsed = parseQuote(body);
  if (parsed.kind === 'bot') return json({ ok: true, delivered: true, reference: quoteReference() });
  if (limited(request.headers.get('cf-connecting-ip') ?? 'unknown')) return json({ error: 'rate_limited' }, 429);
  if (parsed.kind === 'invalid') return json({ error: 'validation', fields: parsed.fields }, 422);

  const reference = quoteReference();
  const config = telegramConfig(env);
  if (!isConfigured(config)) return json({ ok: false, delivered: false, reference, error: 'not_configured' }, 503);
  try {
    const delivered = await deliverQuote(config, parsed.quote, reference, (m) => console.error(`[telegram] ${m}`));
    return json({ ok: delivered, delivered, reference }, delivered ? 201 : 502);
  } catch (error) {
    console.error(`[quote] ${(error as Error).message}`);
    return json({ ok: false, delivered: false, reference }, 502);
  }
}
