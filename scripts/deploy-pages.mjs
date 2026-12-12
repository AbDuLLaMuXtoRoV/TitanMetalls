/**
 * Publishes the public website to Cloudflare Pages: `npm run deploy`.
 *
 * 1. Builds with the site's public address baked in (SITE_ORIGIN), so canonical links, hreflang,
 *    the sitemap and robots.txt point at the hosted site.
 * 2. Uploads dist/ plus the quote endpoint in functions/ (wrangler bundles it).
 *
 * The Telegram settings are not uploaded from here: they are stored once in the Pages project as
 * secrets (see HOSTING.md). The admin panel is not part of the hosted site: the hosted pages carry the
 * website's built-in content, not edits published through the panel.
 * 3. Builds once more with the local settings, so a local server with the admin panel on keeps working.
 *
 * Optional environment: PAGES_PROJECT (default titan-metalls), SITE_ORIGIN (default
 * https://<project>.pages.dev — set it to the company domain once one is connected).
 */
import { execSync } from 'node:child_process';

const project = process.env.PAGES_PROJECT ?? 'titan-metalls';
const origin = process.env.SITE_ORIGIN ?? `https://${project}.pages.dev`;
const run = (command, env = {}) => execSync(command, { stdio: 'inherit', env: { ...process.env, ...env } });

console.log(`[deploy] building for ${origin}`);
run('npm run build', { SITE_ORIGIN: origin, TITAN_ADMIN: 'off' });
console.log(`[deploy] uploading to Cloudflare Pages project "${project}"`);
run(`npx wrangler pages deploy dist --project-name ${project} --branch main --commit-dirty=true`);
console.log('[deploy] rebuilding for the local server');
run('npm run build');
