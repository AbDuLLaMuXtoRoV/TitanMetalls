/**
 * Quote requests from the public website: validation, the Telegram message and its delivery.
 *
 * Runtime-neutral on purpose (no Node imports): the same code runs in the Node server
 * (server/routes-quote.ts) and in the Cloudflare Pages Function (functions/api/public/quote.ts).
 * Configuration is passed in by the caller; this module never reads environment variables.
 */
import { CATEGORIES } from '../src/data/catalog.ts';
import { en } from '../src/i18n/dictionaries/en.ts';
import { ru } from '../src/i18n/dictionaries/ru.ts';
import { uz } from '../src/i18n/dictionaries/uz.ts';
import { LANGS, type Lang } from './types.ts';

const DICTIONARIES = { en, ru, uz };

/* ------------------------------------------------------------------ configuration */

export interface TelegramConfig {
  token: string;
  chatIds: string[];
  /** Language of the messages the team receives. */
  lang: Lang;
}

/** Reads the three settings from any environment-like object (process.env or a Pages `env`). */
export function telegramConfig(env: Record<string, string | undefined>): TelegramConfig {
  const lang = env.TELEGRAM_LANG?.trim();
  return {
    token: env.TELEGRAM_BOT_TOKEN?.trim() ?? '',
    chatIds: (env.TELEGRAM_CHAT_IDS ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => /^-?\d+$/.test(id)),
    lang: lang === 'en' || lang === 'uz' || lang === 'ru' ? lang : 'ru',
  };
}

export const isConfigured = (config: TelegramConfig) => Boolean(config.token) && config.chatIds.length > 0;

/* ------------------------------------------------------------------ the request */

export type Unit = 't' | 'm' | 'pcs';
export interface QuoteLine {
  category: string;
  product: string;
  quantity: string;
  unit: Unit;
  specs: string;
}
export interface Quote {
  lines: QuoteLine[];
  fullName: string;
  company: string;
  phone: string;
  email: string;
  message: string;
  lang: Lang;
  page: string;
}

const SLUGS = new Set<string>([...CATEGORIES.map((c) => c.slug), 'other']);
const UNITS = new Set<string>(['t', 'm', 'pcs']);
const PHONE_RE = /^[+\d\s()-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_LINES = 10;

/** Trims, strips control characters and caps the length of a value from the request. */
const clean = (value: unknown, max: number) =>
  typeof value === 'string'
    ? value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim()
        .slice(0, max)
    : '';

export type Parsed =
  | { kind: 'bot' }
  | { kind: 'invalid'; fields: string[] }
  | { kind: 'ok'; quote: Quote };

/**
 * Validates a submitted request with the same rules as the form. The browser's checks are a
 * convenience; these are the real ones. A filled honeypot field (`website`) marks a bot.
 * `extraCategories` are categories added through the admin panel, beyond the built-in catalogue.
 */
export function parseQuote(body: unknown, extraCategories: readonly string[] = []): Parsed {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (clean(data.website, 200)) return { kind: 'bot' };

  const rawLines = Array.isArray(data.lines) ? data.lines.slice(0, MAX_LINES) : [];
  const lines: QuoteLine[] = rawLines.map((raw) => {
    const line = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const unit = clean(line.unit, 3);
    return {
      category: clean(line.category, 60),
      product: clean(line.product, 160),
      quantity: clean(line.quantity, 24),
      unit: (UNITS.has(unit) ? unit : 't') as Unit,
      specs: clean(line.specs, 400),
    };
  });
  const lang = clean(data.lang, 2);
  const page = clean(data.page, 200);
  const quote: Quote = {
    lines,
    fullName: clean(data.fullName, 120),
    company: clean(data.company, 160),
    phone: clean(data.phone, 40),
    email: clean(data.email, 160),
    message: clean(data.message, 2000),
    lang: (LANGS as readonly string[]).includes(lang) ? (lang as Lang) : 'en',
    page: page.startsWith('/') ? page : '',
  };

  const fields: string[] = [];
  if (!lines.length || lines.some((l) => !SLUGS.has(l.category) && !extraCategories.includes(l.category))) fields.push('category');
  if (quote.fullName.length < 2) fields.push('fullName');
  const digits = quote.phone.replace(/\D/g, '');
  if (!PHONE_RE.test(quote.phone) || digits.length < 9 || digits.length > 15) fields.push('phone');
  if (quote.email && !EMAIL_RE.test(quote.email)) fields.push('email');
  return fields.length ? { kind: 'invalid', fields } : { kind: 'ok', quote };
}

/** A short, readable reference the team and the customer can both quote: TM-261203-1432-A7. */
export function quoteReference(at = new Date()): string {
  const local = new Date(at.getTime() + 5 * 3600_000); // Tashkent, UTC+5, no daylight saving
  const p = (n: number) => String(n).padStart(2, '0');
  const date = `${String(local.getUTCFullYear()).slice(2)}${p(local.getUTCMonth() + 1)}${p(local.getUTCDate())}`;
  const time = `${p(local.getUTCHours())}${p(local.getUTCMinutes())}`;
  const random = crypto.getRandomValues(new Uint8Array(1))[0].toString(16).padStart(2, '0').toUpperCase();
  return `TM-${date}-${time}-${random}`;
}

/* ------------------------------------------------------------------ message wording */

export const LABELS = {
  ru: {
    title: 'Новая заявка с сайта',
    contact: 'Контакт',
    products: 'Позиции',
    message: 'Комментарий',
    product: 'Товар',
    quantity: 'Количество',
    specs: 'Характеристики',
    siteLang: 'Язык сайта',
    units: { t: 'т', m: 'м', pcs: 'шт.' },
    start: 'Бот сайта TITAN METALLS. Сюда приходят заявки, отправленные через сайт.',
    linked: 'Этот чат подключён: новые заявки будут приходить сюда.',
    notLinked: 'Этот чат пока не подключён. Чтобы получать заявки, передайте администратору сайта этот ID чата:',
  },
  en: {
    title: 'New request from the website',
    contact: 'Contact',
    products: 'Items',
    message: 'Message',
    product: 'Product',
    quantity: 'Quantity',
    specs: 'Specifications',
    siteLang: 'Site language',
    units: { t: 't', m: 'm', pcs: 'pcs' },
    start: 'TITAN METALLS website bot. Requests sent through the website arrive here.',
    linked: 'This chat is connected: new requests will arrive here.',
    notLinked: 'This chat is not connected yet. To receive requests, give the website administrator this chat ID:',
  },
  uz: {
    title: 'Saytdan yangi sörov',
    contact: 'Aloqa',
    products: 'Mahsulotlar',
    message: 'Izoh',
    product: 'Mahsulot',
    quantity: 'Miqdori',
    specs: 'Xususiyatlari',
    siteLang: 'Sayt tili',
    units: { t: 't', m: 'm', pcs: 'dona' },
    start: 'TITAN METALLS sayti boti. Sayt orqali yuborilgan sörovlar şu yerga keladi.',
    linked: 'Bu çat ulangan: yangi sörovlar şu yerga keladi.',
    notLinked: 'Bu çat hali ulanmagan. Sörovlarni oliş uçun sayt administratoriga uşbu çat ID raqamini bering:',
  },
} as const;

const LANG_NAMES: Record<Lang, string> = { en: 'English', ru: 'Русский', uz: 'Özbekça' };

/** Escapes text for Telegram's HTML parse mode. */
export const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** True for the bot commands that get a reply: /start and /id. */
export const isStartCommand = (text?: string) => Boolean(text?.startsWith('/start') || text?.startsWith('/id'));

/** Reply to /start: connected chats are told they receive requests; any other chat gets its chat ID. */
export function startReply(lang: Lang, chatId: string, linked: boolean): string {
  const L = LABELS[lang];
  return `<b>${esc(L.start)}</b>\n\n${linked ? esc(L.linked) : `${esc(L.notLinked)}\n<code>${chatId}</code>`}`;
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

function tashkentTime(at: Date, lang: Lang): string {
  // Browsers and the Cloudflare runtime carry no Uzbek month names and print "M12", so Uzbek is written out here.
  if (lang === 'uz') {
    const local = new Date(at.getTime() + 5 * 3600_000); // Tashkent, UTC+5, no daylight saving
    const p = (n: number) => String(n).padStart(2, '0');
    return `${local.getUTCDate()}-${UZ_MONTHS[local.getUTCMonth()]}, ${p(local.getUTCHours())}:${p(local.getUTCMinutes())}`;
  }
  return new Intl.DateTimeFormat(DICTIONARIES[lang].meta.locale, {
    timeZone: 'Asia/Tashkent',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
}

function categoryName(lang: Lang, slug: string): string {
  const t = DICTIONARIES[lang];
  if (slug === 'other') return t.quote.categoryOther;
  return t.products[slug as keyof typeof t.products]?.name ?? slug;
}

/** The request as a Telegram message (HTML parse mode), in the team's language. */
export function formatQuote(quote: Quote, reference: string, lang: Lang, at = new Date()): string {
  const L = LABELS[lang];
  const rule = '──────────────';
  const out: string[] = [];

  out.push(`📩 <b>${esc(L.title.toUpperCase())}</b>`);
  out.push(`<code>${reference}</code> · ${esc(tashkentTime(at, lang))}`);
  out.push(rule);

  out.push(`👤 <b>${esc(L.contact)}</b>`);
  out.push(`<b>${esc(quote.fullName)}</b>${quote.company ? ` · ${esc(quote.company)}` : ''}`);
  out.push(`📞 ${esc(quote.phone)}`);
  if (quote.email) out.push(`✉️ ${esc(quote.email)}`);
  out.push('');

  out.push(`📦 <b>${esc(L.products)} (${quote.lines.length})</b>`);
  quote.lines.forEach((line, i) => {
    out.push(`<b>${i + 1}. ${esc(categoryName(lang, line.category))}</b>`);
    if (line.product) out.push(`   ${esc(L.product)}: ${esc(line.product)}`);
    if (line.quantity) out.push(`   ${esc(L.quantity)}: <b>${esc(line.quantity)} ${L.units[line.unit]}</b>`);
    if (line.specs) out.push(`   ${esc(L.specs)}: ${esc(line.specs)}`);
  });

  if (quote.message) {
    out.push('');
    out.push(`💬 <b>${esc(L.message)}</b>`);
    out.push(`<blockquote>${esc(quote.message)}</blockquote>`);
  }

  out.push(rule);
  out.push(`🌐 ${esc(L.siteLang)}: ${LANG_NAMES[quote.lang]}${quote.page ? ` · <code>${esc(quote.page)}</code>` : ''}`);
  return out.join('\n');
}

/* ------------------------------------------------------------------ Bot API */

export async function telegramCall<T = unknown>(
  token: string,
  method: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(15_000),
  });
  const data = (await response.json()) as { ok: boolean; result?: T; description?: string; error_code?: number };
  if (!data.ok) throw new Error(`Telegram ${method} failed: ${data.error_code ?? response.status} ${data.description ?? ''}`.trim());
  return data.result as T;
}

/**
 * Sends the request to every configured chat. Resolves true when at least one chat received it;
 * failures for individual chats are reported through `onError`.
 */
export async function deliverQuote(
  config: TelegramConfig,
  quote: Quote,
  reference: string,
  onError: (message: string) => void = () => {},
): Promise<boolean> {
  if (!isConfigured(config)) return false;
  const text = formatQuote(quote, reference, config.lang);
  const results = await Promise.allSettled(
    config.chatIds.map((chat_id) =>
      telegramCall(config.token, 'sendMessage', {
        chat_id,
        text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      }),
    ),
  );
  results.forEach((r, i) => {
    if (r.status === 'rejected') onError(`chat ${config.chatIds[i]}: ${(r.reason as Error).message}`);
  });
  return results.some((r) => r.status === 'fulfilled');
}
