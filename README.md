# TITAN METALLS — website

Public website of TITAN METALLS, a metal trading and supply company in Uzbekistan (steel pipes and
metal products, delivery across the country). English, Russian and Uzbek (Latin).

- **Stack:** Vite + React + TypeScript, prerendered to static HTML for every page and language.
- **Quote form:** requests go to the company's Telegram bot (server side only; the token is never in the site).
- **Admin panel:** under `/admin` on the Node server, switched with `TITAN_ADMIN` in `.env` — see below.

## Run locally

```
npm install
cp .env.example .env      # fill in the Telegram settings
npm run build             # builds and prerenders the site into dist/
npm start                 # serves it on http://127.0.0.1:4173
```

`npm run dev` starts the Vite dev server on :5173 (run `npm start` alongside it for the quote endpoint).

## Admin panel

With `TITAN_ADMIN=on` in `.env` (rebuild after changing it), `npm start` also serves the admin panel at
`/admin` and renders every page from the content published there.

- **What it edits:** the texts of every page in EN / RU / UZ, the nine product categories (texts,
  photograph, specifications, visibility, order) plus new categories, the photographs in fixed places of
  the site, and the company settings (phone, Telegram, TIN, map, address). It also keeps the request
  inbox, the media library, users with roles, and an activity log.
- **How it works:** the website keeps its complete built-in content (`src/i18n/dictionaries/`,
  `src/data/`). The panel stores only what differs, as a draft and a published copy per document
  (`site_docs` in `storage/titan.db`). Save keeps a draft, Preview shows it on the real page, Publish
  puts it live; every publish is kept in History.
- **First administrator:** `npm run admin:create -- --email you@company.uz --name "Your Name"` prints a
  generated password once. Running it again for the same email resets the password. There is no public
  registration.
- **Data:** everything the panel writes is in `storage/` (database and uploaded images) — back it up.
- **Static hosting:** the Cloudflare Pages build (`npm run deploy`) carries the built-in content only.
  Edits made in the panel appear on the site served by the Node server, not on the static copy.

## Hosting

Two ways, both in [HOSTING.md](HOSTING.md): Cloudflare Pages (the website only, with the quote endpoint as a Pages Function), or a Node server (the website with the admin panel and the request inbox).

## Where things are

| | |
|---|---|
| Pages | `src/pages/` |
| Shared parts (header, footer, CTA block, buttons) | `src/components/` |
| Texts in EN / RU / UZ | `src/i18n/dictionaries/` |
| Company facts, catalog, pipe sizes | `src/data/` |
| Styles | `src/styles/` |
| Quote → Telegram | `shared/quote.ts`, `server/routes-quote.ts`, `functions/api/public/quote.ts` |
| Page HTML, sitemap, robots (build time and server) | `shared/page-html.ts`, `scripts/prerender.mjs`, `server/render.ts` |
| Admin panel (screens) | `src/admin/` |
| Admin content: documents, validation, publishing | `server/site-docs.ts`, `server/routes-admin.ts` |
| Published content laid over the built-in content | `shared/overlay.ts`, `src/content.ts` |
| Logos | `brand/` |
