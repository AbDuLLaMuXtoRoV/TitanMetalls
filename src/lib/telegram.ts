/**
 * Link that opens a chat with the sales Telegram account with `text` already typed in.
 * Uses Telegram's public-username link parameter `?text=` (core.telegram.org/api/links);
 * the visitor still reviews the message and presses Send themselves.
 */
export function telegramLink(base: string, text?: string): string {
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
