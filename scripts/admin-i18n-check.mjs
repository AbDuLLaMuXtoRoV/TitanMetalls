// Checks the admin translations: every English text used in the admin (t('…'), tr('…'), msg('…')
// in src/admin, plus SERVER_TEXTS) must have a Russian and an Uzbek translation that keeps the same
// {placeholders} and has the right number of plural forms.
//
//   node scripts/admin-i18n-check.mjs              report, exit 1 when something is missing
//   node scripts/admin-i18n-check.mjs --keys f.json  also write the sorted list of keys to f.json
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const adminDir = path.join(root, 'src', 'admin');
const args = process.argv.slice(2);

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'locales' ? [] : files(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

// String literal as the first argument of t( / tr( / msg(. Template literals with ${} are skipped.
const CALL = /\b(?:t|tr|msg)\(\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\$]|\\.)*`)/g;
const keys = new Map();
for (const file of files(adminDir)) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(CALL)) {
    const text = new Function(`return ${m[1]}`)();
    if (!keys.has(text)) keys.set(text, path.relative(root, file).replace(/\\/g, '/'));
  }
}
const { SERVER_TEXTS } = await import(pathToFileURL(path.join(adminDir, 'locales', 'server-texts.ts')).href);
for (const text of SERVER_TEXTS) if (!keys.has(text)) keys.set(text, 'server');

const dicts = {
  ru: (await import(pathToFileURL(path.join(adminDir, 'locales', 'ru.ts')).href)).RU,
  uz: (await import(pathToFileURL(path.join(adminDir, 'locales', 'uz.ts')).href)).UZ,
};
const FORMS = { en: 2, ru: 3, uz: 2 };

const names = (s) => [...new Set([...s.matchAll(/\{(\w+)(?:\|[^}]*)?\}/g)].map((m) => m[1]))].sort().join(',');
const plurals = (s) => [...s.matchAll(/\{\w+\|([^}]*)\}/g)].map((m) => m[1].split('|').length);

let problems = 0;
for (const [text, where] of keys) {
  for (const n of plurals(text)) if (n !== FORMS.en) { problems++; console.log(`EN plural needs ${FORMS.en} forms: ${JSON.stringify(text)} (${where})`); }
}
for (const [lang, dict] of Object.entries(dicts)) {
  const missing = [...keys.keys()].filter((k) => !(k in dict));
  const unused = Object.keys(dict).filter((k) => !keys.has(k));
  const bad = [];
  for (const [k, v] of Object.entries(dict)) {
    if (!keys.has(k)) continue;
    if (typeof v !== 'string' || !v.trim()) bad.push(`empty: ${JSON.stringify(k)}`);
    else if (names(k) !== names(v)) bad.push(`placeholders differ: ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
    else for (const n of plurals(v)) if (n !== FORMS[lang]) bad.push(`plural needs ${FORMS[lang]} forms: ${JSON.stringify(v)}`);
  }
  problems += missing.length + bad.length;
  console.log(`\n${lang.toUpperCase()}: ${keys.size - missing.length}/${keys.size} translated, ${missing.length} missing, ${bad.length} invalid, ${unused.length} unused`);
  for (const k of missing.slice(0, 40)) console.log(`  missing: ${JSON.stringify(k)} (${keys.get(k)})`);
  if (missing.length > 40) console.log(`  … and ${missing.length - 40} more`);
  for (const b of bad) console.log(`  ${b}`);
  for (const k of unused.slice(0, 20)) console.log(`  unused: ${JSON.stringify(k)}`);
}

const out = args.indexOf('--keys');
if (out >= 0) {
  const list = [...keys.keys()].sort((a, b) => a.localeCompare(b));
  fs.writeFileSync(args[out + 1], JSON.stringify(list, null, 1));
  console.log(`\nwrote ${list.length} keys to ${args[out + 1]}`);
}
process.exit(problems ? 1 : 0);
