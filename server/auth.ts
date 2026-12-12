import crypto from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { ROLE_PERMISSIONS, type Permission, type Role } from '../shared/types.ts';
import { REMEMBER_DAYS, SESSION_HOURS } from './config.ts';
import { get, now, run } from './db.ts';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  permissions: Permission[];
}

export type AppEnv = { Variables: { user: SessionUser } };

const COOKIE = 'tm_session';
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

/* ------------------------------------------------------------------ passwords */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return crypto.timingSafeEqual(actual, expected);
}

/** A password a person can type: 8+ chars with a letter and a digit. */
export function passwordProblem(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 200) return 'Password is too long.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password must contain letters and digits.';
  return null;
}

/* ------------------------------------------------------------------ sessions */

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

/** Loopback and private-network addresses: a connection from one of these comes from a proxy on this host or network. */
export function isLocalAddress(address: string): boolean {
  const ip = address.replace(/^::ffff:/, '');
  return (
    ip === '::1' ||
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^f[cd][0-9a-f]{2}:/i.test(ip)
  );
}

/** The address the connection itself comes from: the visitor, or the proxy in front of this server. */
export function socketAddress(c: Context): string {
  const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
  return incoming?.socket?.remoteAddress ?? 'unknown';
}

/**
 * The visitor's address, used as the key for rate limits.
 * Forwarding headers are believed only when the connection itself comes from a local proxy (a tunnel
 * or nginx on this host): a visitor connecting directly could put anything in them and step around
 * the limits. From X-Forwarded-For the last entry counts, the one the nearest proxy added.
 */
export function clientIp(c: Context): string {
  const socket = socketAddress(c);
  if (!isLocalAddress(socket)) return socket;
  const forwarded = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || c.req.header('cf-connecting-ip')?.trim();
  return forwarded || socket;
}

function isHttps(c: Context): boolean {
  return c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:';
}

export function startSession(c: Context, userId: number, remember: boolean): void {
  const token = crypto.randomBytes(32).toString('base64url');
  const ttlMs = remember ? REMEMBER_DAYS * 86400_000 : SESSION_HOURS * 3600_000;
  const expires = new Date(Date.now() + ttlMs);
  run(
    'INSERT INTO sessions (id, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)',
    sha256(token),
    userId,
    expires.toISOString(),
    clientIp(c),
    (c.req.header('user-agent') ?? '').slice(0, 300),
  );
  run('UPDATE users SET last_login_at = ? WHERE id = ?', now(), userId);
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: isHttps(c),
    path: '/',
    ...(remember ? { expires } : {}),
  });
}

export function endSession(c: Context): void {
  const token = getCookie(c, COOKIE);
  if (token) run('DELETE FROM sessions WHERE id = ?', sha256(token));
  deleteCookie(c, COOKIE, { path: '/' });
}

/** Signs the user out everywhere except the browser making this request (after a password change). */
export function endOtherSessions(c: Context, userId: number): void {
  const token = getCookie(c, COOKIE);
  run('DELETE FROM sessions WHERE user_id = ? AND id != ?', userId, token ? sha256(token) : '');
}

export function sessionUser(c: Context): SessionUser | null {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const row = get<{ id: number; email: string; name: string; role: Role; active: number; expires_at: string }>(
    `SELECT u.id, u.email, u.name, u.role, u.active, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    sha256(token),
  );
  if (!row) return null;
  if (!row.active || row.expires_at < now()) {
    run('DELETE FROM sessions WHERE id = ?', sha256(token));
    return null;
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role, permissions: ROLE_PERMISSIONS[row.role] ?? [] };
}

/** The signed-in shape of a user, by id (used right after login, before the cookie round-trips). */
export function userById(id: number): SessionUser | null {
  const row = get<{ id: number; email: string; name: string; role: Role }>('SELECT id, email, name, role FROM users WHERE id = ?', id);
  return row ? { ...row, permissions: ROLE_PERMISSIONS[row.role] ?? [] } : null;
}

export function purgeExpiredSessions(): void {
  run('DELETE FROM sessions WHERE expires_at < ?', now());
}

/* ------------------------------------------------------------------ middleware */

/** Requires a signed-in user; mutating requests must also carry the admin header (CSRF guard). */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = sessionUser(c);
  if (!user) return c.json({ error: 'Not signed in.' }, 401);
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    if (c.req.header('x-requested-with') !== 'titan-admin') return c.json({ error: 'Missing request header.' }, 403);
    if (origin) {
      const allowed = [c.req.header('host'), c.req.header('x-forwarded-host'), new URL(c.req.url).host].filter(Boolean);
      let host = '';
      try {
        host = new URL(origin).host;
      } catch {
        /* malformed origin is refused below */
      }
      if (!allowed.includes(host)) return c.json({ error: 'Cross-site request refused.' }, 403);
    }
  }
  c.set('user', user);
  await next();
};

export function can(user: SessionUser, permission: Permission): boolean {
  return user.permissions.includes(permission);
}

export function requirePermission(permission: Permission): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!can(c.get('user'), permission)) return c.json({ error: 'You do not have permission to do this.' }, 403);
    await next();
  };
}

/* ------------------------------------------------------------------ rate limiting */

const buckets = new Map<string, number[]>();

/** Sliding-window limiter. Returns seconds to wait, or 0 when the request may proceed. */
export function rateLimit(key: string, limit: number, windowMs: number): number {
  const time = Date.now();
  const hits = (buckets.get(key) ?? []).filter((at) => time - at < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return Math.ceil((windowMs - (time - hits[0])) / 1000);
  }
  hits.push(time);
  buckets.set(key, hits);
  return 0;
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

setInterval(() => {
  const time = Date.now();
  for (const [key, hits] of buckets) if (hits.every((at) => time - at > 3600_000)) buckets.delete(key);
  purgeExpiredSessions();
}, 600_000).unref();
