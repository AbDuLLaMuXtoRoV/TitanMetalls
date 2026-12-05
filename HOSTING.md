# Hosting the public website (Cloudflare Pages)

The public site is prerendered to static files in `dist/`. Cloudflare Pages serves them; the one
dynamic part, the quote form, runs as a Pages Function (`functions/api/public/quote.ts`) that
sends requests to the company's Telegram bot. No server to run or keep on.

The admin panel is **off** and is not part of the hosted site. It stays off until the client asks
for it (`TITAN_ADMIN=on` in `.env` enables it for the Node server; hosting it needs its own setup).

## First-time setup (once)

1. Log in: `npx wrangler login` (opens the browser — click **Allow**).
2. Create the project: `npx wrangler pages project create titan-metalls --production-branch main`
3. Store the Telegram settings in the project — never in the site files:

   ```
   npx wrangler pages secret put TELEGRAM_BOT_TOKEN --project-name titan-metalls
   npx wrangler pages secret put TELEGRAM_CHAT_IDS  --project-name titan-metalls
   npx wrangler pages secret put TELEGRAM_LANG      --project-name titan-metalls
   ```

   `TELEGRAM_CHAT_IDS` is a comma-separated list, e.g. `5277202876,109840922`. `TELEGRAM_LANG` is `ru`, `en` or `uz`.

## Publishing a new version

```
npm run deploy
```

Builds with the public address baked in (`https://titan-metalls.pages.dev` by default) and uploads
`dist/` and `functions/`. With a company domain connected, publish with
`SITE_ORIGIN=https://example.uz npm run deploy` so canonical links and the sitemap use it.

## Adding a person who receives requests

They open the bot in Telegram and press **Start**. Add their chat ID to `TELEGRAM_CHAT_IDS`
(repeat step 3 for that variable with the full list) and run `npm run deploy` again.

## Going live on a real domain

- Connect the domain in the Cloudflare dashboard (Pages project → Custom domains).
- Set `indexable: true` in `src/data/site.ts` so search engines may index the site.
- Publish with `SITE_ORIGIN` set to the domain.
