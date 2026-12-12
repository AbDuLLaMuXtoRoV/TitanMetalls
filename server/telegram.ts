/**
 * Telegram delivery for quote requests — the Node server's side.
 *
 * Configuration (server-side only, read from .env — never shipped to the browser):
 *   TELEGRAM_BOT_TOKEN   the bot token from @BotFather
 *   TELEGRAM_CHAT_IDS    comma-separated chats that receive requests (a person, a group or a channel)
 *   TELEGRAM_LANG        language of the messages: ru (default), en or uz
 *
 * Validation, the message and delivery live in shared/quote.ts (also used by the Cloudflare
 * Pages Function). Only chats listed in TELEGRAM_CHAT_IDS ever receive requests; anyone else who
 * opens the bot gets a short reply with their chat ID, so a new recipient can be added easily.
 */
import { isStartCommand, startReply, telegramCall, telegramConfig } from '../shared/quote.ts';

export const config = () => telegramConfig(process.env);

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string; title?: string; first_name?: string }; text?: string };
}

/**
 * Long-polls the bot so that /start gets a reply: connected chats are told they will receive
 * requests; any other chat gets its chat ID. It never sends request data to unlisted chats.
 */
export function startTelegramListener(): void {
  const { token, chatIds } = config();
  if (!token) {
    console.log('[telegram] TELEGRAM_BOT_TOKEN is not set — quote requests will not be delivered to Telegram.');
    return;
  }
  if (!chatIds.length) console.log('[telegram] TELEGRAM_CHAT_IDS is empty — open the bot, press Start and add the chat ID it replies with.');
  else console.log(`[telegram] delivering quote requests to ${chatIds.length} chat(s).`);

  let offset = 0;
  let delay = 0;
  const loop = async () => {
    try {
      const updates = await telegramCall<Update[]>(
        token,
        'getUpdates',
        { offset, timeout: 50, allowed_updates: ['message'] },
        AbortSignal.timeout(60_000),
      );
      delay = 0;
      for (const update of updates) {
        offset = update.update_id + 1;
        const msg = update.message;
        if (!msg || !isStartCommand(msg.text)) continue;
        const id = String(msg.chat.id);
        const linked = chatIds.includes(id);
        const text = startReply(config().lang, id, linked);
        if (!linked) console.log(`[telegram] chat ${id} (${msg.chat.title ?? msg.chat.first_name ?? msg.chat.type}) opened the bot — not in TELEGRAM_CHAT_IDS.`);
        await telegramCall(token, 'sendMessage', { chat_id: id, text, parse_mode: 'HTML' }).catch((e: Error) =>
          console.error(`[telegram] ${e.message}`),
        );
      }
    } catch (error) {
      // The hosted site answers the bot through its webhook (functions/api/telegram/webhook.ts);
      // Telegram refuses polling while that is set, so the local server leaves /start to it.
      if (/webhook is active/i.test((error as Error).message)) {
        console.log('[telegram] the bot is answered by the hosted site (webhook) — not polling here.');
        return;
      }
      // 409: another process is polling the same bot; back off and retry. Network errors likewise.
      delay = Math.min(delay ? delay * 2 : 5_000, 60_000);
      console.error(`[telegram] polling: ${(error as Error).message} — retrying in ${delay / 1000}s`);
    }
    setTimeout(loop, delay);
  };
  void loop();
}
