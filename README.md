# TITAN METALLS — website

Public website of TITAN METALLS, a metal trading and supply company in Uzbekistan (steel pipes and
metal products, delivery across the country). English, Russian and Uzbek (Latin).

- **Stack:** Vite + React + TypeScript, prerendered to static HTML for every page and language.
- **Quote form:** requests go to the company's Telegram bot (server side only; the token is never in the site).
- **Admin panel:** included in the code but switched **off** (`TITAN_ADMIN=off`) until the client asks for it.

## Run locally

```
npm install
cp .env.example .env      # fill in the Telegram settings
npm run build             # builds and prerenders the site into dist/
npm start                 # serves it on http://127.0.0.1:4173
```

`npm run dev` starts the Vite dev server on :5173 (run `npm start` alongside it for the quote endpoint).

## Hosting

Cloudflare Pages, with the quote endpoint as a Pages Function — see [HOSTING.md](HOSTING.md).

## Where things are

| | |
|---|---|
| Pages | `src/pages/` |
| Shared parts (header, footer, CTA block, buttons) | `src/components/` |
| Texts in EN / RU / UZ | `src/i18n/dictionaries/` |
| Company facts, catalog, pipe sizes | `src/data/` |
| Styles | `src/styles/` |
| Quote → Telegram | `shared/quote.ts`, `server/routes-quote.ts`, `functions/api/public/quote.ts` |
| Build-time prerender | `scripts/prerender.mjs` |
| Logos | `brand/` |
