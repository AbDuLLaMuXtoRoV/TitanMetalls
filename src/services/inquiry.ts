/**
 * Quote requests — the single place where a submitted form leaves the page.
 *
 * INQUIRY_MODE = 'telegram': the request is POSTed to /api/public/quote and the server forwards
 * it to the company's Telegram bot (the bot token never reaches the browser). If delivery is not
 * possible, the success screen offers to send the same text through Telegram or by phone.
 * INQUIRY_MODE = 'demo': submission is simulated and nothing leaves the browser.
 *
 * Components call `submitQuote()` only, so the form does not change when the transport does.
 */
import { INQUIRY_MODE } from '../data/site';
import type { Lang } from '../i18n';

export type Unit = 't' | 'm' | 'pcs';

export interface QuoteLine {
  /** A catalogue slug, 'other', or '' when not chosen yet. */
  category: string;
  product: string;
  quantity: string;
  unit: Unit;
  specs: string;
}

export interface QuoteRequest {
  lines: QuoteLine[];
  fullName: string;
  company: string;
  phone: string;
  email: string;
  message: string;
  lang: Lang;
}

export interface SubmitResult {
  /** True when the request actually reached the company's Telegram. */
  delivered: boolean;
  /** Reference the server gave the request, e.g. TM-261203-1432-A7. */
  reference?: string;
}

/** The server rejected the request itself (validation or rate limit) — the visitor should retry. */
export class SubmitError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Quote request rejected (${status})`);
    this.status = status;
  }
}

interface Transport {
  submit(request: QuoteRequest): Promise<SubmitResult>;
}

/** Simulated submission: a short, realistic pause and nothing leaves the browser. */
const demoTransport: Transport = {
  submit: () => new Promise((resolve) => window.setTimeout(() => resolve({ delivered: false }), 900)),
};

/** Posts to the server, which delivers to Telegram. Server or network trouble is not the visitor's
 * fault, so it resolves as "not delivered" and the success screen offers Telegram and a call. */
const telegramTransport: Transport = {
  async submit(request) {
    let response: Response;
    try {
      response = await fetch('/api/public/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...toPayload(request), page: window.location.pathname }),
      });
    } catch {
      return { delivered: false };
    }
    if (response.status === 422 || response.status === 429 || response.status === 400) throw new SubmitError(response.status);
    const data = (await response.json().catch(() => ({}))) as { delivered?: boolean; reference?: string };
    return { delivered: response.ok && data.delivered === true, reference: data.reference };
  },
};

const transports: Record<typeof INQUIRY_MODE, Transport> = { demo: demoTransport, telegram: telegramTransport };
const transport = transports[INQUIRY_MODE];

export function submitQuote(request: QuoteRequest): Promise<SubmitResult> {
  return transport.submit(request);
}

/** The shape a CMS endpoint would receive (kept here so the integration has one contract). */
export function toPayload(request: QuoteRequest) {
  return {
    ...request,
    lines: request.lines.filter((l) => l.category || l.product || l.specs || l.quantity),
  };
}
