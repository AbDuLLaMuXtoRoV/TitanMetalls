import crypto from 'node:crypto';
import { Hono } from 'hono';
import { INQUIRY_STATUSES, LANGS, ROLE_LABELS, ROLE_PERMISSIONS, type Lang, type Role } from '../shared/types.ts';
import {
  can,
  clearRateLimit,
  clientIp,
  endOtherSessions,
  endSession,
  hashPassword,
  passwordProblem,
  rateLimit,
  requirePermission,
  requireUser,
  sessionUser,
  startSession,
  userById,
  verifyPassword,
  type AppEnv,
} from './auth.ts';
import { all, get, now, run, tx } from './db.ts';
import { UploadError, createMedia, deleteMediaFiles, mediaRefs, replaceMedia, toRef, type MediaRow } from './media.ts';
import { broadcast, eventsSince } from './events.ts';
import { eventStream, unreadInquiries } from './routes-public.ts';
import {
  PAGE_DOCS,
  ValidationError,
  catalogCounts,
  contentChanged,
  contentVersion,
  createProduct,
  deleteProduct,
  docInfo,
  docLabel,
  logActivity,
  mediaUsage,
  pageDoc,
  pageList,
  pageSections,
  pageSnap,
  pendingChanges,
  photosDoc,
  productExists,
  productList,
  productOptions,
  productOriginalPhoto,
  productSnap,
  publishDoc,
  reorderProducts,
  restoreDoc,
  saveProduct,
  savePage,
  savePhotos,
  saveSettings,
  settingsSections,
  settingsSnap,
} from './site-docs.ts';

/* ================================================================== auth */

export const authApi = new Hono<AppEnv>();

/** Checked in place of a real hash when the email has no account. */
const UNKNOWN_USER_HASH = hashPassword(crypto.randomBytes(24).toString('base64'));

authApi.post('/login', async (c) => {
  if (c.req.header('x-requested-with') !== 'titan-admin') return c.json({ error: 'Missing request header.' }, 403);
  let body: { email?: unknown; password?: unknown; remember?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid request.' }, 400);
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : '';
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const key = `login:${clientIp(c)}:${email}`;
  const wait = rateLimit(key, 6, 15 * 60_000);
  if (wait) return c.json({ error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} min.` }, 429);
  const user = get<{ id: number; password_hash: string; active: number; name: string }>('SELECT id, password_hash, active, name FROM users WHERE email = ?', email);
  // Same message for unknown email, wrong password and disabled account — and the same amount of
  // work, so the response time does not reveal which emails have an account.
  const matches = verifyPassword(password, user?.password_hash ?? UNKNOWN_USER_HASH);
  if (!user || !matches || !user.active) {
    return c.json({ error: 'Email or password is incorrect.' }, 401);
  }
  clearRateLimit(key);
  startSession(c, user.id, body.remember === true);
  logActivity(user.id, 'signed in', 'user', user.id, user.name);
  return c.json({ user: userById(user.id), ok: true });
});

authApi.post('/logout', (c) => {
  endSession(c);
  return c.json({ ok: true });
});

authApi.get('/me', (c) => {
  const user = sessionUser(c);
  if (!user) return c.json({ user: null });
  return c.json({ user });
});

/* ================================================================== admin */

export const adminApi = new Hono<AppEnv>();
adminApi.use('*', requireUser);

adminApi.get('/events', eventStream('admin'));
// Polling fallback for connections where the event stream does not get through. Without ?after it returns the current cursor.
adminApi.get('/changes', (c) => {
  const after = c.req.query('after') ?? '';
  if (!/^\d+$/.test(after)) return c.json({ last: eventsSince('admin', 0).last, events: [], reset: false });
  return c.json(eventsSince('admin', Number(after)));
});

function idParam(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Invalid id.');
  return id;
}

async function jsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ValidationError('Invalid request body.');
  }
}

/* ------------------------------------------------------------------ overview */

adminApi.get('/overview', (c) => {
  const catalog = catalogCounts();
  return c.json({
    counts: {
      products: catalog.total,
      productsVisible: catalog.visible,
      pages: PAGE_DOCS.length,
      inquiriesUnread: unreadInquiries(),
      inquiriesTotal: get<{ n: number }>('SELECT COUNT(*) AS n FROM inquiries')?.n ?? 0,
      pendingChanges: pendingChanges(),
    },
    activity: all<{ id: number; action: string; entity_type: string; entity_id: number | null; entity_label: string; created_at: string; user: string | null }>(
      'SELECT a.*, u.name AS user FROM activity_logs a LEFT JOIN users u ON u.id = a.user_id WHERE a.action != \'signed in\' ORDER BY a.id DESC LIMIT 12',
    ),
    inquiries: all('SELECT id, full_name, company, product_label, status, read_at, created_at FROM inquiries ORDER BY id DESC LIMIT 6'),
    contentVersion: contentVersion(),
  });
});

/* ------------------------------------------------------------------ audit log */

adminApi.get('/activity', requirePermission('content.read'), (c) => {
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const size = 50;
  const type = c.req.query('type') ?? '';
  const where = /^[a-z_]+$/.test(type) ? 'WHERE a.entity_type = ?' : '';
  const params = where ? [type] : [];
  const total = get<{ n: number }>(`SELECT COUNT(*) AS n FROM activity_logs a ${where}`, ...params)?.n ?? 0;
  const items = all(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.entity_label, a.created_at, u.name AS user
       FROM activity_logs a LEFT JOIN users u ON u.id = a.user_id ${where}
      ORDER BY a.id DESC LIMIT ? OFFSET ?`,
    ...params, size, (page - 1) * size,
  );
  return c.json({ items, total, page, pages: Math.max(1, Math.ceil(total / size)) });
});

/* ------------------------------------------------------------------ pages: the texts of the website */

adminApi.get('/pages', requirePermission('content.read'), (c) => c.json({ items: pageList() }));

adminApi.get('/pages/:key', requirePermission('content.read'), (c) => {
  const def = pageDoc(c.req.param('key'));
  if (!def) return c.json({ error: 'Not found.' }, 404);
  const { prefixes: _prefixes, ...page } = def;
  return c.json({ snap: pageSnap(def), page, sections: pageSections(def), ...docInfo('page', def.key) });
});

adminApi.put('/pages/:key', requirePermission('content.write'), async (c) => {
  const def = pageDoc(c.req.param('key'));
  if (!def) return c.json({ error: 'Not found.' }, 404);
  const user = c.get('user');
  savePage(def, await jsonBody(c), user.id);
  logActivity(user.id, 'updated', 'page', null, def.label);
  return c.json({ ok: true, meta: docInfo('page', def.key).meta });
});

adminApi.post('/pages/:key/publish', requirePermission('content.publish'), (c) => {
  const def = pageDoc(c.req.param('key'));
  if (!def) return c.json({ error: 'Not found.' }, 404);
  publishDoc('page', def.key, c.get('user').id);
  return c.json({ ok: true, ...docInfo('page', def.key) });
});

adminApi.post('/pages/:key/versions/:vid/restore', requirePermission('content.write'), (c) => {
  const def = pageDoc(c.req.param('key'));
  if (!def) return c.json({ error: 'Not found.' }, 404);
  restoreDoc('page', def.key, idParam(c.req.param('vid')), c.get('user').id);
  return c.json({ ok: true, snap: pageSnap(def), meta: docInfo('page', def.key).meta });
});

/* ------------------------------------------------------------------ products: the catalogue categories */

adminApi.get('/products', requirePermission('content.read'), (c) => c.json({ items: productList(), options: productOptions() }));

adminApi.post('/products', requirePermission('content.write'), async (c) => {
  const user = c.get('user');
  const snap = createProduct(await jsonBody(c), user.id);
  logActivity(user.id, 'created', 'product', null, snap.tr.en.name || snap.slug);
  return c.json({ id: snap.slug }, 201);
});

adminApi.post('/products/reorder', requirePermission('content.publish'), async (c) => {
  const body = (await jsonBody(c)) as { slugs?: unknown };
  reorderProducts(body.slugs);
  logActivity(c.get('user').id, 'reordered', 'catalogue', null, 'the catalogue');
  return c.json({ ok: true });
});

adminApi.get('/products/:slug', requirePermission('content.read'), (c) => {
  const slug = c.req.param('slug');
  const snap = productExists(slug) ? productSnap(slug) : null;
  if (!snap) return c.json({ error: 'Not found.' }, 404);
  return c.json({ snap, options: productOptions(), original: productOriginalPhoto(slug), ...docInfo('product', slug) });
});

adminApi.put('/products/:slug', requirePermission('content.write'), async (c) => {
  const slug = c.req.param('slug');
  if (!productExists(slug)) return c.json({ error: 'Not found.' }, 404);
  const user = c.get('user');
  const snap = saveProduct(slug, await jsonBody(c), user.id);
  logActivity(user.id, 'updated', 'product', null, snap.tr.en.name || slug);
  return c.json({ ok: true, meta: docInfo('product', slug).meta });
});

adminApi.post('/products/:slug/publish', requirePermission('content.publish'), (c) => {
  const slug = c.req.param('slug');
  if (!productExists(slug)) return c.json({ error: 'Not found.' }, 404);
  publishDoc('product', slug, c.get('user').id);
  return c.json({ ok: true, ...docInfo('product', slug) });
});

adminApi.post('/products/:slug/versions/:vid/restore', requirePermission('content.write'), (c) => {
  const slug = c.req.param('slug');
  if (!productExists(slug)) return c.json({ error: 'Not found.' }, 404);
  restoreDoc('product', slug, idParam(c.req.param('vid')), c.get('user').id);
  return c.json({ ok: true, snap: productSnap(slug), meta: docInfo('product', slug).meta });
});

adminApi.delete('/products/:slug', requirePermission('content.publish'), (c) => {
  const slug = c.req.param('slug');
  if (!productExists(slug)) return c.json({ error: 'Not found.' }, 404);
  const label = docLabel('product', slug);
  deleteProduct(slug);
  logActivity(c.get('user').id, 'deleted', 'product', null, label);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ site photographs and company settings */

adminApi.get('/photos', requirePermission('content.read'), (c) => c.json({ ...photosDoc(), ...docInfo('photos', '') }));

adminApi.put('/photos', requirePermission('content.write'), async (c) => {
  const user = c.get('user');
  savePhotos(await jsonBody(c), user.id);
  logActivity(user.id, 'updated', 'photos', null, 'Site photographs');
  return c.json({ ok: true, meta: docInfo('photos', '').meta });
});

adminApi.post('/photos/publish', requirePermission('content.publish'), (c) => {
  publishDoc('photos', '', c.get('user').id);
  return c.json({ ok: true, ...docInfo('photos', '') });
});

adminApi.post('/photos/versions/:vid/restore', requirePermission('content.write'), (c) => {
  restoreDoc('photos', '', idParam(c.req.param('vid')), c.get('user').id);
  return c.json({ ok: true, snap: photosDoc().snap, meta: docInfo('photos', '').meta });
});

adminApi.get('/settings', requirePermission('content.read'), (c) => c.json({ snap: settingsSnap(), sections: settingsSections(), ...docInfo('settings', '') }));

adminApi.put('/settings', requirePermission('settings.write'), async (c) => {
  const user = c.get('user');
  saveSettings(await jsonBody(c), user.id);
  logActivity(user.id, 'updated', 'settings', null, 'Company settings');
  return c.json({ ok: true, meta: docInfo('settings', '').meta });
});

adminApi.post('/settings/publish', requirePermission('settings.write'), (c) => {
  publishDoc('settings', '', c.get('user').id);
  return c.json({ ok: true, ...docInfo('settings', '') });
});

adminApi.post('/settings/versions/:vid/restore', requirePermission('settings.write'), (c) => {
  restoreDoc('settings', '', idParam(c.req.param('vid')), c.get('user').id);
  return c.json({ ok: true, snap: settingsSnap(), meta: docInfo('settings', '').meta });
});

/* ------------------------------------------------------------------ media */

adminApi.get('/media', requirePermission('content.read'), (c) => {
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  const rows = all<MediaRow & { alt_en: string; alt_ru: string; alt_uz: string }>(
    `SELECT m.*, (SELECT alt FROM media_translations WHERE media_id = m.id AND lang = 'en') AS alt_en,
            (SELECT alt FROM media_translations WHERE media_id = m.id AND lang = 'ru') AS alt_ru,
            (SELECT alt FROM media_translations WHERE media_id = m.id AND lang = 'uz') AS alt_uz
       FROM media m ORDER BY m.id DESC`,
  );
  const refs = mediaRefs();
  const items = rows
    .filter((r) => !q || `${r.filename} ${r.alt_en} ${r.alt_ru} ${r.alt_uz}`.toLowerCase().includes(q))
    .map((r) => ({
      id: r.id, filename: r.filename, mime: r.mime, bytes: r.bytes, width: r.width, height: r.height, created_at: r.created_at,
      updated_at: r.updated_at, source_url: r.source_url, alt: { en: r.alt_en ?? '', ru: r.alt_ru ?? '', uz: r.alt_uz ?? '' },
      ref: toRef(refs.get(r.id), 'en'),
    }));
  return c.json({ items });
});

adminApi.get('/media/:id/usage', requirePermission('content.read'), (c) => c.json({ uses: mediaUsage(idParam(c.req.param('id'))) }));

adminApi.post('/media', requirePermission('media.write'), async (c) => {
  const user = c.get('user');
  const wait = rateLimit(`upload:${user.id}`, 60, 10 * 60_000);
  if (wait) return c.json({ error: 'Too many uploads at once. Wait a few minutes.' }, 429);
  const form = await c.req.parseBody({ all: true });
  const files = ([] as unknown[]).concat(form.file ?? form['file[]'] ?? []).filter((f): f is File => f instanceof File);
  if (!files.length) return c.json({ error: 'Choose at least one image.' }, 422);
  if (files.length > 20) return c.json({ error: 'Upload at most 20 images at a time.' }, 422);
  const created: number[] = [];
  const failed: { name: string; error: string }[] = [];
  for (const file of files) {
    try {
      const id = await createMedia(file, user.id);
      created.push(id);
      logActivity(user.id, 'uploaded', 'media', id, file.name);
    } catch (error) {
      failed.push({ name: file.name, error: error instanceof UploadError ? error.message : 'Could not process this image.' });
    }
  }
  return c.json({ created, failed }, created.length ? 201 : 422);
});

adminApi.put('/media/:id', requirePermission('media.write'), async (c) => {
  const id = idParam(c.req.param('id'));
  const body = (await jsonBody(c)) as { alt?: Partial<Record<Lang, unknown>> };
  if (!get('SELECT id FROM media WHERE id = ?', id)) return c.json({ error: 'Not found.' }, 404);
  for (const lang of LANGS) {
    const alt = typeof body.alt?.[lang] === 'string' ? (body.alt[lang] as string).trim().slice(0, 300) : '';
    run('INSERT OR REPLACE INTO media_translations (media_id, lang, alt) VALUES (?, ?, ?)', id, lang, alt);
  }
  run('UPDATE media SET updated_at = ? WHERE id = ?', now(), id);
  logActivity(c.get('user').id, 'updated', 'media', id, 'Alt text');
  contentChanged();
  return c.json({ ok: true });
});

adminApi.post('/media/:id/replace', requirePermission('media.write'), async (c) => {
  const id = idParam(c.req.param('id'));
  const form = await c.req.parseBody();
  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: 'Choose an image.' }, 422);
  try {
    await replaceMedia(id, file);
  } catch (error) {
    return c.json({ error: error instanceof UploadError ? error.message : 'Could not process this image.' }, 422);
  }
  logActivity(c.get('user').id, 'replaced', 'media', id, file.name);
  contentChanged();
  return c.json({ ok: true });
});

adminApi.delete('/media/:id', requirePermission('media.write'), (c) => {
  const id = idParam(c.req.param('id'));
  const row = get<MediaRow>('SELECT * FROM media WHERE id = ?', id);
  if (!row) return c.json({ error: 'Not found.' }, 404);
  const uses = mediaUsage(id);
  if (uses.length) return c.json({ error: 'This image is in use.', uses }, 409);
  run('DELETE FROM media WHERE id = ?', id);
  deleteMediaFiles(row);
  logActivity(c.get('user').id, 'deleted', 'media', null, row.filename);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ inquiries */

adminApi.get('/inquiries', requirePermission('inquiries.read'), (c) => {
  const status = c.req.query('status') ?? '';
  const q = `%${(c.req.query('q') ?? '').trim()}%`;
  const order = c.req.query('sort') === 'oldest' ? 'ASC' : 'DESC';
  const where = (INQUIRY_STATUSES as readonly string[]).includes(status) ? 'AND status = ?' : status === 'open' ? "AND status NOT IN ('completed', 'archived')" : '';
  const params = (INQUIRY_STATUSES as readonly string[]).includes(status) ? [q, q, q, q, status] : [q, q, q, q];
  const items = all(
    `SELECT id, full_name, company, phone, email, product_label, status, read_at, created_at,
            (SELECT COUNT(*) FROM inquiry_notes WHERE inquiry_id = inquiries.id) AS notes
       FROM inquiries
      WHERE (full_name LIKE ? OR company LIKE ? OR phone LIKE ? OR message LIKE ?) ${where}
      ORDER BY created_at ${order}, id ${order} LIMIT 500`,
    ...params,
  );
  return c.json({ items, unread: unreadInquiries() });
});

adminApi.get('/inquiries/:id', requirePermission('inquiries.read'), (c) => {
  const id = idParam(c.req.param('id'));
  const inquiry = get<Record<string, unknown>>('SELECT * FROM inquiries WHERE id = ?', id);
  if (!inquiry) return c.json({ error: 'Not found.' }, 404);
  if (!inquiry.read_at && can(c.get('user'), 'inquiries.write')) {
    run('UPDATE inquiries SET read_at = ? WHERE id = ?', now(), id);
    inquiry.read_at = now();
    broadcast('admin', 'inquiry-updated', { id });
  }
  const notes = all('SELECT n.id, n.body, n.created_at, u.name AS author FROM inquiry_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.inquiry_id = ? ORDER BY n.id', id);
  return c.json({ inquiry, notes, unread: unreadInquiries() });
});

adminApi.patch('/inquiries/:id', requirePermission('inquiries.write'), async (c) => {
  const id = idParam(c.req.param('id'));
  const body = (await jsonBody(c)) as { status?: unknown; read?: unknown };
  if (!get('SELECT id FROM inquiries WHERE id = ?', id)) return c.json({ error: 'Not found.' }, 404);
  if (body.status !== undefined) {
    if (!(INQUIRY_STATUSES as readonly unknown[]).includes(body.status)) throw new ValidationError('Unknown status.');
    run('UPDATE inquiries SET status = ?, updated_at = ? WHERE id = ?', body.status as string, now(), id);
    logActivity(c.get('user').id, `marked ${String(body.status).replace('_', ' ')}`, 'inquiry', id, get<{ full_name: string }>('SELECT full_name FROM inquiries WHERE id = ?', id)?.full_name ?? '');
  }
  if (body.read === false) run('UPDATE inquiries SET read_at = NULL WHERE id = ?', id);
  broadcast('admin', 'inquiry-updated', { id });
  return c.json({ ok: true, unread: unreadInquiries() });
});

adminApi.post('/inquiries/:id/notes', requirePermission('inquiries.write'), async (c) => {
  const id = idParam(c.req.param('id'));
  const body = (await jsonBody(c)) as { body?: unknown };
  const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';
  if (!text) throw new ValidationError('Write a note first.');
  if (!get('SELECT id FROM inquiries WHERE id = ?', id)) return c.json({ error: 'Not found.' }, 404);
  run('INSERT INTO inquiry_notes (inquiry_id, user_id, body) VALUES (?, ?, ?)', id, c.get('user').id, text);
  broadcast('admin', 'inquiry-updated', { id });
  return c.json({ notes: all('SELECT n.id, n.body, n.created_at, u.name AS author FROM inquiry_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.inquiry_id = ? ORDER BY n.id', id) }, 201);
});

adminApi.delete('/inquiries/:id', requirePermission('inquiries.write'), (c) => {
  const id = idParam(c.req.param('id'));
  const row = get<{ full_name: string }>('SELECT full_name FROM inquiries WHERE id = ?', id);
  if (!row) return c.json({ error: 'Not found.' }, 404);
  run('DELETE FROM inquiries WHERE id = ?', id);
  logActivity(c.get('user').id, 'deleted', 'inquiry', null, row.full_name);
  broadcast('admin', 'inquiry-updated', { id, deleted: true });
  return c.json({ ok: true, unread: unreadInquiries() });
});

/* ------------------------------------------------------------------ users & roles */

const users = new Hono<AppEnv>();
users.use('*', requirePermission('users.manage'));

const superAdmins = () => get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'super_admin' AND active = 1")?.n ?? 0;

users.get('/', (c) =>
  c.json({
    items: all('SELECT id, email, name, role, active, created_at, last_login_at FROM users ORDER BY id'),
    roles: Object.entries(ROLE_LABELS).map(([key, label]) => ({ key, label, permissions: ROLE_PERMISSIONS[key as Role] })),
  }),
);

users.post('/', async (c) => {
  const body = (await jsonBody(c)) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  const role = body.role as Role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError('Enter a valid email address.', 'email');
  if (!name) throw new ValidationError('Enter a name.', 'name');
  if (!(role in ROLE_LABELS)) throw new ValidationError('Choose a role.', 'role');
  const problem = passwordProblem(body.password as string);
  if (problem) throw new ValidationError(problem, 'password');
  if (get('SELECT id FROM users WHERE email = ?', email)) throw new ValidationError('A user with this email already exists.', 'email');
  const { lastId } = run('INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)', email, name, hashPassword(body.password as string), role);
  logActivity(c.get('user').id, 'created', 'user', lastId, `${name} (${ROLE_LABELS[role]})`);
  return c.json({ id: lastId }, 201);
});

users.patch('/:id', async (c) => {
  const me = c.get('user');
  const id = idParam(c.req.param('id'));
  const target = get<{ id: number; role: Role; active: number; name: string }>('SELECT id, role, active, name FROM users WHERE id = ?', id);
  if (!target) return c.json({ error: 'Not found.' }, 404);
  const body = (await jsonBody(c)) as Record<string, unknown>;
  const losingSuper = target.role === 'super_admin' && ((body.role !== undefined && body.role !== 'super_admin') || body.active === false);
  if (losingSuper && superAdmins() <= 1) throw new ValidationError('Keep at least one active Super Admin.');
  if (id === me.id && (body.active === false || (body.role !== undefined && body.role !== me.role))) throw new ValidationError('You cannot change your own role or disable yourself.');
  tx(() => {
    if (typeof body.name === 'string' && body.name.trim()) run('UPDATE users SET name = ? WHERE id = ?', body.name.trim().slice(0, 100), id);
    if (body.role !== undefined) {
      if (!((body.role as string) in ROLE_LABELS)) throw new ValidationError('Choose a role.', 'role');
      run('UPDATE users SET role = ? WHERE id = ?', body.role as string, id);
    }
    if (body.active !== undefined) {
      run('UPDATE users SET active = ? WHERE id = ?', body.active ? 1 : 0, id);
      if (!body.active) run('DELETE FROM sessions WHERE user_id = ?', id);
    }
    if (body.password !== undefined) {
      const problem = passwordProblem(body.password as string);
      if (problem) throw new ValidationError(problem, 'password');
      run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.password as string), id);
      if (id !== me.id) run('DELETE FROM sessions WHERE user_id = ?', id);
    }
  });
  logActivity(me.id, 'updated', 'user', id, target.name);
  return c.json({ ok: true });
});

users.delete('/:id', (c) => {
  const me = c.get('user');
  const id = idParam(c.req.param('id'));
  if (id === me.id) throw new ValidationError('You cannot delete your own account.');
  const target = get<{ role: Role; name: string }>('SELECT role, name FROM users WHERE id = ?', id);
  if (!target) return c.json({ error: 'Not found.' }, 404);
  if (target.role === 'super_admin' && superAdmins() <= 1) throw new ValidationError('Keep at least one active Super Admin.');
  run('DELETE FROM users WHERE id = ?', id);
  logActivity(me.id, 'deleted', 'user', null, target.name);
  return c.json({ ok: true });
});

adminApi.route('/users', users);

/* ------------------------------------------------------------------ own account */

adminApi.post('/account/password', async (c) => {
  const me = c.get('user');
  const body = (await jsonBody(c)) as { current?: unknown; password?: unknown };
  const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', me.id);
  if (!row || typeof body.current !== 'string' || !verifyPassword(body.current, row.password_hash)) throw new ValidationError('Current password is incorrect.', 'current');
  const problem = passwordProblem(body.password as string);
  if (problem) throw new ValidationError(problem, 'password');
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(body.password as string), me.id);
  // Whoever else was signed in with the old password is signed out; this browser stays in.
  endOtherSessions(c, me.id);
  logActivity(me.id, 'changed password', 'user', me.id, me.name);
  return c.json({ ok: true });
});
