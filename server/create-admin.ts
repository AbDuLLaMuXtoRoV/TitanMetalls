/**
 * Creates an administrator from the command line (never through a public form).
 *
 *   npm run admin:create -- --email you@company.uz --name "Your Name" [--role super_admin] [--password ...]
 *
 * Without --password a strong one is generated and printed once. Running it again for an
 * existing email sets a new password for that account.
 */
import crypto from 'node:crypto';
import { ROLE_LABELS, type Role } from '../shared/types.ts';
import { hashPassword, passwordProblem } from './auth.ts';
import { get, run } from './db.ts';
import './migrate.ts';

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const email = (arg('email') ?? '').trim().toLowerCase();
const name = (arg('name') ?? 'Administrator').trim();
const role = (arg('role') ?? 'super_admin') as Role;
const generated = !arg('password');
const password = arg('password') ?? `${crypto.randomBytes(9).toString('base64url')}7a`;

if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error('Usage: npm run admin:create -- --email you@company.uz --name "Your Name" [--role super_admin|editor|viewer] [--password ...]');
  process.exit(1);
}
if (!(role in ROLE_LABELS)) {
  console.error(`Unknown role "${role}". Use super_admin, editor or viewer.`);
  process.exit(1);
}
const problem = passwordProblem(password);
if (problem) {
  console.error(problem);
  process.exit(1);
}
if (get('SELECT id FROM users WHERE email = ?', email)) {
  run('UPDATE users SET password_hash = ?, name = ?, role = ?, active = 1 WHERE email = ?', hashPassword(password), name, role, email);
  run('DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)', email);
  console.log(`Updated ${email} (${ROLE_LABELS[role]}).`);
} else {
  run('INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)', email, name, hashPassword(password), role);
  console.log(`Created ${email} (${ROLE_LABELS[role]}).`);
}
if (generated) console.log(`Password: ${password}\nStore it now; it is not shown again.`);
