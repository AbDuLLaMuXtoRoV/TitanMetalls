# Hosting the public website (Cloudflare Pages)

The public site is prerendered to static files in `dist/`. Cloudflare Pages serves them; the
dynamic parts run as Pages Functions: the quote form (`functions/api/public/quote.ts`) sends
requests to the company's Telegram bot, and the bot's reply to **Start**
(`functions/api/telegram/webhook.ts`) is answered through a webhook. No server to run or keep on.

The admin panel is not part of the hosted site. It runs on the Node server (`TITAN_ADMIN=on` in
`.env`, see README.md); the pages hosted here carry the website's built-in content, so edits published
in the panel show on the Node server's site, not on this static copy. Requests sent from the hosted
site go to Telegram only, not to the panel's inbox. Putting the panel online needs a host that runs
Node and keeps `storage/` (a small VPS, for example).

## First-time setup (once)

1. Log in: `npx wrangler login` (opens the browser — click **Allow**).
2. Create the project: `npx wrangler pages project create titan-metalls --production-branch main`
3. Fill in the Telegram settings in `.env` (see `.env.example`), then connect the bot:

   ```
   npm run telegram:setup
   ```

   It stores the settings in the Pages project as secrets (never in the site files), with a
   random `TELEGRAM_WEBHOOK_SECRET`, publishes the site, and points the bot at
   `/api/telegram/webhook`. `TELEGRAM_CHAT_IDS` is a comma-separated list, e.g.
   `123456789,987654321`. `TELEGRAM_LANG` is `ru`, `en` or `uz`.

   While the webhook is set, the local Node server (`npm start`) does not poll the bot; it still
   delivers quote requests. To poll locally again, remove the webhook with Telegram's
   `deleteWebhook`.

## Publishing a new version

```
npm run deploy
```

Builds with the public address baked in (`https://titan-metalls.pages.dev` by default) and uploads
`dist/` and `functions/`. With a company domain connected, publish with
`SITE_ORIGIN=https://example.uz npm run deploy` so canonical links and the sitemap use it.

## Adding a person who receives requests

They open the bot in Telegram and press **Start**. Add their chat ID to `TELEGRAM_CHAT_IDS`
in `.env` and run `npm run telegram:setup` again.

## Going live on a real domain

- Connect the domain in the Cloudflare dashboard (Pages project → Custom domains).
- Set `indexable: true` in `src/data/site.ts` so search engines may index the site.
- Publish with `SITE_ORIGIN` set to the domain.

# Hosting the website with the admin panel (Node server)

This is the other way to host: one Node process serves the website, the admin panel at `/admin`
and the request inbox. It needs a host that runs Node 24 and keeps files between restarts (a small
VPS). Requests go to the inbox and to Telegram.

## Setup

1. Copy the project to the server and run `npm ci`.
2. Create `.env` from `.env.example`:

   ```
   TITAN_ADMIN=on
   SITE_ORIGIN=https://example.uz
   TELEGRAM_BOT_TOKEN=...
   TELEGRAM_CHAT_IDS=...
   TELEGRAM_LANG=ru
   ```

   `SITE_ORIGIN` is the address visitors use. Canonical links, the sitemap and social previews are
   written with it. A visitor who arrives under another name that points at the server (www, a
   second domain) is forwarded to it.
3. Set `indexable: true` in `src/data/site.ts` so search engines may index the site.
4. Build: `npm run build`. Rebuild after every change to the code or to `TITAN_ADMIN`.
5. Create the first administrator:
   `npm run admin:create -- --email you@company.uz --name "Your Name"`. The password is printed
   once.
6. Start: `npm start`. Keep it running with the host's service manager (systemd, pm2) so it
   comes back after a reboot.

## Hiding the admin panel (private link)

Set `ADMIN_KEY` in `.env` to 16 to 64 letters, digits, `-` or `_`, and restart. From then on `/admin`
and its API answer "page not found" to every browser that has not first opened
`https://your-site/<ADMIN_KEY>`. That visit marks the device for 180 days and leads on to the sign-in
page; signing in is still required. To change the link, change the key and restart: every device
then needs the new link once.

## HTTPS and the proxy

The server listens on `127.0.0.1:4173` (`HOST` and `PORT` change that) and speaks plain HTTP.
Put a web server with a certificate in front of it on the same machine (Caddy, nginx) and let it
forward everything to that port. It must pass `X-Forwarded-For` and `X-Forwarded-Proto`: the
login cookie is marked Secure from the second, and the limits on logins and requests count per
visitor from the first. The server believes these headers only from a local or private address.

If Cloudflare stands in front of that web server as well, have the web server restore the
visitor's address from `CF-Connecting-IP` (nginx: `set_real_ip_from` with Cloudflare's ranges and
`real_ip_header CF-Connecting-IP`). Otherwise all visitors arriving through one Cloudflare address
share one limit.

## Shared hosting with cPanel ("Setup Node.js App")

Shared hosting runs the server itself, behind its own web server, and gives no command line from
outside. The site goes up as one archive built on your computer.

1. Build the archive: `npm run release -- --origin https://example.uz --first`. It appears as
   `release/titanmetals-first-install.zip` and holds the built site, the server, `.env` (with
   `TRUST_PROXY=on` and a fresh `ADMIN_KEY`) and a copy of `storage/`, so the content and the administrators
   move with it. The private link to the admin panel is written to `release/admin-link.txt`.
2. In cPanel's File Manager upload the archive to the home folder (not `public_html`) and extract
   it. A `titanmetals` folder appears.
3. In **Setup Node.js App** create an application: Node.js 24, mode Production, application root
   `titanmetals`, the domain as its URL, startup file `app.cjs`. Then **Run NPM Install** and
   **Restart**.
4. Issue the certificate (SSL/TLS Status) and switch on the redirect to HTTPS. The admin login works
   over HTTPS only.

Later versions: `npm run release -- --origin https://example.uz` without `--first` gives
`release/titanmetals-update.zip`, which has no `.env` and no `storage/`. Upload, extract over the
same folder, Restart. Never upload a first-install archive over a running site: it would replace the
live database.

## Telegram

One bot answers in one place. If the bot was connected to the Cloudflare Pages site before
(`npm run telegram:setup`), its webhook still points there: requests from the Node server are
delivered all the same, and the reply to **Start** keeps coming from the Pages site. To let the Node
server answer **Start** itself, remove the webhook with Telegram's `deleteWebhook`.

## Backups and updates

- Everything the panel writes is in `storage/`: the database and the uploaded photographs. Back
  the folder up regularly and before every update.
- To update: copy the new code, `npm ci`, `npm run build`, restart. `storage/` stays as it is;
  database changes are applied on start.
