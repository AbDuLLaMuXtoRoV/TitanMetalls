/**
 * Connects the Telegram bot to the hosted site: `npm run telegram:setup`.
 *
 * 1. Reads TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_IDS and TELEGRAM_LANG from .env and checks the token
 *    with Telegram.
 * 2. Stores them in the Cloudflare Pages project as secrets, with a new random
 *    TELEGRAM_WEBHOOK_SECRET (only Telegram's calls carrying it are answered).
 * 3. Publishes the site (`npm run deploy`), since Pages applies secrets to new deployments only.
 * 4. Points the bot at the site's webhook (functions/api/telegram/webhook.ts), so /start is
 *    answered by the hosted site.
 *
 * Run it again after changing .env (for example a new chat in TELEGRAM_CHAT_IDS). Nothing secret
 * is printed. Optional environment: PAGES_PROJECT, SITE_ORIGIN (as for npm run deploy).
 */
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) fail('.env not found — copy .env.example to .env and fill in the Telegram settings.');
process.loadEnvFile(envFile);

const project = process.env.PAGES_PROJECT ?? 'titan-metalls';
const origin = process.env.SITE_ORIGIN ?? `https://${project}.pages.dev`;
const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
const chatIds = process.env.TELEGRAM_CHAT_IDS?.trim() ?? '';
const lang = process.env.TELEGRAM_LANG?.trim() || 'ru';
if (!token) fail('TELEGRAM_BOT_TOKEN is empty in .env.');
if (!chatIds) console.warn('[telegram] TELEGRAM_CHAT_IDS is empty — the bot will answer /start, but requests have nowhere to go.');

function fail(message) {
  console.error(`[telegram] ${message}`);
  process.exit(1);
}

async function telegram(method, body = {}) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!data.ok) fail(`${method} failed: ${data.error_code ?? response.status} ${data.description ?? ''}`);
  return data.result;
}

const run = (command, env = {}) => execSync(command, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });

const bot = await telegram('getMe');
console.log(`[telegram] bot @${bot.username} — ${chatIds.split(',').filter(Boolean).length} chat(s) receive requests, language ${lang}`);

const webhookSecret = randomBytes(32).toString('hex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'titan-secrets-'));
const secretsFile = path.join(tmp, 'secrets.json');
try {
  fs.writeFileSync(
    secretsFile,
    JSON.stringify({
      TELEGRAM_BOT_TOKEN: token,
      TELEGRAM_CHAT_IDS: chatIds,
      TELEGRAM_LANG: lang,
      TELEGRAM_WEBHOOK_SECRET: webhookSecret,
    }),
    { mode: 0o600 },
  );
  console.log(`[telegram] storing the settings in Cloudflare Pages project "${project}"`);
  run(`npx wrangler pages secret bulk "${secretsFile}" --project-name ${project}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('[telegram] publishing the site so the settings take effect');
run('npm run deploy', { PAGES_PROJECT: project, SITE_ORIGIN: origin });

const url = `${origin}/api/telegram/webhook`;
await telegram('setWebhook', { url, secret_token: webhookSecret, allowed_updates: ['message'] });
const info = await telegram('getWebhookInfo');
console.log(`[telegram] bot connected to ${info.url}`);
if (info.last_error_message) console.warn(`[telegram] Telegram reports an earlier error: ${info.last_error_message}`);
console.log(`[telegram] done — open https://t.me/${bot.username} and press Start to check.`);
