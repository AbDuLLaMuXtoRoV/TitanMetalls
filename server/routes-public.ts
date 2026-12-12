/**
 * Shared pieces of the live admin connection and the inquiry inbox:
 * the server-sent events stream and the storing of quote requests.
 */
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { Quote } from '../shared/quote.ts';
import type { AppEnv } from './auth.ts';
import { get, run } from './db.ts';
import { broadcast, subscribe, type Channel } from './events.ts';
import { liveCategories } from './site-docs.ts';

/** Server-sent events stream; the admin panel listens for new inquiries and content changes. */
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

const UNITS: Record<Quote['lines'][number]['unit'], string> = { t: 't', m: 'm', pcs: 'pcs' };

/**
 * Keeps a quote request from the website's form in the inquiry inbox of the admin panel
 * (it is also sent to Telegram by the caller). Returns the inquiry id.
 */
export function storeInquiry(quote: Quote, reference: string, deliveredToTelegram: boolean): number {
  const { names } = liveCategories();
  const name = (slug: string) => (slug === 'other' ? 'Other / not sure' : (names[slug] ?? slug));
  const lines = quote.lines.map((line, i) => {
    const parts = [`${i + 1}. ${name(line.category)}`];
    if (line.product) parts.push(`   Product: ${line.product}`);
    if (line.quantity) parts.push(`   Quantity: ${line.quantity} ${UNITS[line.unit]}`);
    if (line.specs) parts.push(`   Specifications: ${line.specs}`);
    return parts.join('\n');
  });
  const message = [
    `Request ${reference}`,
    '',
    ...lines,
    ...(quote.message ? ['', 'Message:', quote.message] : []),
    '',
    `Sent from ${quote.page || 'the website'} · ${deliveredToTelegram ? 'also delivered to Telegram' : 'NOT delivered to Telegram'}`,
  ].join('\n');
  const label = [...new Set(quote.lines.map((line) => name(line.category)))].join(', ').slice(0, 200);
  const { lastId } = run(
    'INSERT INTO inquiries (full_name, company, phone, email, product_slug, product_label, message, lang) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    quote.fullName, quote.company, quote.phone, quote.email, quote.lines[0]?.category ?? 'other', label, message, quote.lang,
  );
  broadcast('admin', 'inquiry', { id: lastId, name: quote.fullName, product: label });
  return lastId;
}

export function unreadInquiries(): number {
  return get<{ n: number }>('SELECT COUNT(*) AS n FROM inquiries WHERE read_at IS NULL')?.n ?? 0;
}
