/**
 * Cloudflare Pages Function: POST /api/telegram/webhook — the bot's /start reply on the hosted site,
 * the hosted twin of the long-polling listener in server/telegram.ts.
 *
 * Telegram calls this for every message to the bot (registered by `npm run telegram:setup`). Only
 * calls carrying TELEGRAM_WEBHOOK_SECRET are answered. The reply goes back in the response body,
 * so no extra call to Telegram is needed. Request data is never sent to chats outside
 * TELEGRAM_CHAT_IDS: an unlisted chat only learns its own chat ID.
 */
import { isStartCommand, startReply, telegramConfig } from '../../../shared/quote.ts';

interface Context {
  request: Request;
  env: Record<string, string | undefined>;
}

interface Update {
  message?: { chat: { id: number }; text?: string };
}

const ok = () => new Response('ok', { headers: { 'Cache-Control': 'no-store' } });

function sameSecret(given: string, expected: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const given = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (!sameSecret(given, env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? '')) return new Response('forbidden', { status: 403 });

  let update: Update;
  try {
    update = (await request.json()) as Update;
  } catch {
    return ok();
  }
  const msg = update.message;
  if (!msg || !isStartCommand(msg.text)) return ok();

  const { chatIds, lang } = telegramConfig(env);
  const chatId = String(msg.chat.id);
  const linked = chatIds.includes(chatId);
  if (!linked) console.log(`[telegram] chat ${chatId} opened the bot — not in TELEGRAM_CHAT_IDS.`);
  return new Response(
    JSON.stringify({ method: 'sendMessage', chat_id: chatId, text: startReply(lang, chatId, linked), parse_mode: 'HTML' }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}
