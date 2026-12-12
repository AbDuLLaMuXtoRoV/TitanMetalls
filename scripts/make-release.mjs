/**
 * Packs the website with the admin panel into one zip for a host that runs Node but has no build
 * tools or little disk space (shared hosting with cPanel "Setup Node.js App"). See HOSTING.md.
 *
 *   npm run release -- --origin https://example.uz           an update: code only
 *   npm run release -- --origin https://example.uz --first   first install: also .env and storage/
 *
 * The site is built here; the zip holds the built pages, the server and a package.json that lists
 * only what the server needs while running. An update zip never contains .env or storage/, so
 * unpacking it over the installed copy leaves the settings, the database and the uploads alone.
 */
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const first = args.includes('--first');
const origin = (args[args.indexOf('--origin') + 1] ?? '').replace(/\/+$/, '');
if (!args.includes('--origin') || !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) {
  console.error('Usage: npm run release -- --origin https://example.uz [--first]');
  process.exit(1);
}

const FOLDER = 'titanmetals';
const releaseDir = path.join(root, 'release');
const out = path.join(releaseDir, FOLDER);
const zip = path.join(releaseDir, first ? 'titanmetals-first-install.zip' : 'titanmetals-update.zip');
const rel = (file) => path.relative(root, file).replaceAll('\\', '/');

console.log('[release] building…');
execSync('npm run build', { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TITAN_ADMIN: 'on', SITE_ORIGIN: '' } });

fs.rmSync(out, { recursive: true, force: true });
fs.rmSync(zip, { force: true });
fs.mkdirSync(out, { recursive: true });

/* ---- the server's own files: everything its two entry points import, followed file by file */
const entries = ['server/index.ts', 'server/create-admin.ts'].map((f) => path.join(root, f));
const sources = new Set();
const packages = new Set();
// import/export … from '…', import '…' and import('…'). Type-only statements are skipped: Node removes them.
const IMPORT = /(?:^|\n)[ \t]*(?:import|export)\s+(type\s+)?[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|(?:^|\n)[ \t]*import\s*['"]([^'"]+)['"]/g;
const packageName = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
const walk = (file) => {
  if (sources.has(file)) return;
  if (!fs.existsSync(file)) throw new Error(`${rel(file)} is imported but does not exist`);
  sources.add(file);
  for (const [, typeOnly, from, dynamic, bare] of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) {
    const spec = from ?? dynamic ?? bare;
    if (typeOnly) continue;
    if (spec.startsWith('.')) walk(path.resolve(path.dirname(file), spec));
    else if (!spec.startsWith('node:')) packages.add(packageName(spec));
  }
};
entries.forEach(walk);
// The page renderer is built separately and loaded at run time; its imports are packages too.
for (const [, spec] of fs.readFileSync(path.join(root, 'dist-ssr', 'entry-server.js'), 'utf8').matchAll(/\bfrom\s*["']([^"'.][^"']*)["']/g)) {
  if (!spec.startsWith('node:')) packages.add(packageName(spec));
}

const copy = (from, to = from) => fs.cpSync(path.join(root, from), path.join(out, to), { recursive: true });
for (const file of sources) copy(rel(file));
copy('server/migrations');
copy('dist');
copy('dist-ssr');
copy('app.cjs');

/* ---- package.json: only what runs on the server, at the versions tested here */
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const dependencies = {};
for (const name of [...packages].sort()) {
  if (!pkg.dependencies?.[name]) throw new Error(`${name} is imported by the server but is not in "dependencies"`);
  dependencies[name] = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
}
fs.writeFileSync(
  path.join(out, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      private: true,
      version: pkg.version,
      type: 'module',
      engines: pkg.engines,
      scripts: { start: 'node app.cjs', 'admin:create': 'node server/create-admin.ts' },
      dependencies,
    },
    null,
    2,
  ) + '\n',
);
console.log(`[release] packages: ${Object.entries(dependencies).map(([n, v]) => `${n}@${v}`).join(', ')}`);
execSync('npm install --package-lock-only --ignore-scripts --no-audit --no-fund', { cwd: out, stdio: ['ignore', 'ignore', 'inherit'] });

/* ---- first install only: settings and the data gathered so far */
if (first) {
  const local = fs.existsSync(path.join(root, '.env'))
    ? Object.fromEntries(
        fs
          .readFileSync(path.join(root, '.env'), 'utf8')
          .split(/\r?\n/)
          .filter((line) => /^[A-Z_]+=/.test(line))
          .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]),
      )
    : {};
  // The admin panel sits behind a private link. Its key is made once and kept in release/admin-link.txt
  // (never in the repository), so building the package again does not change the link.
  const linkFile = path.join(releaseDir, 'admin-link.txt');
  const kept = fs.existsSync(linkFile) ? fs.readFileSync(linkFile, 'utf8').match(/^https:\/\/[^/\s]+\/([A-Za-z0-9_-]{16,64})$/m)?.[1] : undefined;
  const adminKey = kept ?? crypto.randomBytes(15).toString('base64url');
  fs.writeFileSync(
    linkFile,
    [
      'TITAN METALLS admin panel: private link',
      '',
      `${origin}/${adminKey}`,
      '',
      'Open this link once on each computer or phone that should reach the admin panel, then sign in.',
      'After that the panel opens on that device at /admin for 180 days. On any other device /admin shows "page not found".',
      'Keep the link private. To change it, edit ADMIN_KEY in the .env file on the hosting and restart the application.',
      '',
    ].join('\n'),
  );

  const env = {
    TITAN_ADMIN: 'on',
    ADMIN_KEY: adminKey,
    SITE_ORIGIN: origin,
    TRUST_PROXY: 'on',
    TELEGRAM_BOT_TOKEN: local.TELEGRAM_BOT_TOKEN ?? '',
    TELEGRAM_CHAT_IDS: local.TELEGRAM_CHAT_IDS ?? '',
    TELEGRAM_LANG: local.TELEGRAM_LANG || 'ru',
  };
  fs.writeFileSync(path.join(out, '.env'), Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

  const database = path.join(root, 'storage', 'titan.db');
  if (fs.existsSync(database)) {
    fs.mkdirSync(path.join(out, 'storage'));
    const target = path.join(out, 'storage', 'titan.db');
    // A clean single-file copy (no -wal/-shm beside it), without anybody's signed-in sessions.
    const source = new DatabaseSync(database);
    source.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
    source.close();
    const copyDb = new DatabaseSync(target);
    copyDb.exec('DELETE FROM sessions; VACUUM;');
    copyDb.close();
    if (fs.existsSync(path.join(root, 'storage', 'media'))) copy('storage/media');
  }
}

/* ---- one zip, with a single folder inside */
const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
execSync(`"${tar}" -a -cf "${zip}" -C "${releaseDir}" ${FOLDER}`, { stdio: 'inherit' });

let files = 0;
const count = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) entry.isDirectory() ? count(path.join(dir, entry.name)) : files++;
};
count(out);
console.log(`[release] ${rel(zip)} — ${files} files, ${(fs.statSync(zip).size / 1024 / 1024).toFixed(1)} MB${first ? ' (with .env and storage/: first install only)' : ' (code only)'}`);
if (first) console.log('[release] the private link to the admin panel is in release/admin-link.txt');
