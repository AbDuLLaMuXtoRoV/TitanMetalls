import { Hono } from 'hono';
import {
  INQUIRY_STATUSES,
  LANGS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  type Lang,
  type ProductSnap,
  type Role,
} from '../shared/types.ts';
import { PAGES } from '../shared/pages.ts';
import {
  can,
  clearRateLimit,
  clientIp,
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
import {
  contentVersion,
  logActivity,
  mediaChanged,
  publishEntity,
  publishSingleton,
  restoreVersion,
  setStatus,
  versionsOf,
} from './content.ts';
import { all, get, now, run, tx } from './db.ts';
import {
  TABLES,
  ValidationError,
  createEntity,
  entityLabel,
  loadEntity,
  loadSingleton,
  saveEntity,
  saveSingleton,
  validateEntity,
  validateSingleton,
  type EntityType,
  type SingletonType,
} from './entities.ts';
import { UploadError, createMedia, deleteMediaFiles, mediaRefs, replaceMedia, toRef, type MediaRow } from './media.ts';
import { broadcast, eventsSince } from './events.ts';
import { eventStream, unreadInquiries } from './routes-public.ts';

/* ================================================================== auth */

export const authApi = new Hono<AppEnv>();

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
  // Same message for unknown email, wrong password and disabled account.
  if (!user || !verifyPassword(password, user.password_hash) || !user.active) {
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
  const count = (sql: string) => get<{ n: number }>(sql)?.n ?? 0;
  return c.json({
    counts: {
      products: count('SELECT COUNT(*) AS n FROM products'),
      productsPublished: count("SELECT COUNT(*) AS n FROM products WHERE status = 'published'"),
      productsDraft: count("SELECT COUNT(*) AS n FROM products WHERE status = 'draft'"),
      pages: count('SELECT COUNT(*) AS n FROM pages'),
      newsPublished: count("SELECT COUNT(*) AS n FROM news WHERE status = 'published'"),
      inquiriesUnread: unreadInquiries(),
      pendingChanges:
        count('SELECT (SELECT COUNT(*) FROM products WHERE has_changes = 1 AND status != \'archived\') + (SELECT COUNT(*) FROM pages WHERE has_changes = 1) + (SELECT COUNT(*) FROM news WHERE has_changes = 1 AND status != \'archived\') + (SELECT COUNT(*) FROM product_categories WHERE has_changes = 1) + (SELECT COUNT(*) FROM industries WHERE has_changes = 1) + (SELECT COUNT(*) FROM singletons WHERE has_changes = 1) AS n'),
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

/* ------------------------------------------------------------------ list summaries */

function listEntities(type: EntityType) {
  const media = mediaRefs();
  const thumb = (id: number | null) => (id ? toRef(media.get(id), 'en')?.srcSet.split(', ')[0]?.split(' ')[0] ?? null : null);
  if (type === 'product') {
    return all<Record<string, unknown> & { image_id: number | null }>(
      `SELECT p.id, p.slug, p.status, p.has_changes, p.updated_at, p.sort_order, p.image_id, p.featured, p.category_id,
              t.name, ct.name AS category, (SELECT GROUP_CONCAT(lang || ':' || (name != '' AND short != '')) FROM product_translations WHERE product_id = p.id) AS langs
         FROM products p
         LEFT JOIN product_translations t ON t.product_id = p.id AND t.lang = 'en'
         LEFT JOIN product_category_translations ct ON ct.category_id = p.category_id AND ct.lang = 'en'
        ORDER BY p.sort_order, p.id`,
    ).map((r) => ({ ...r, thumb: thumb(r.image_id) }));
  }
  if (type === 'category') {
    return all<Record<string, unknown> & { image_id: number | null }>(
      `SELECT c.id, c.slug, c.status, c.has_changes, c.updated_at, c.sort_order, c.image_id, t.name,
              (SELECT COUNT(*) FROM products WHERE category_id = c.id) AS products,
              (SELECT GROUP_CONCAT(lang || ':' || (name != '')) FROM product_category_translations WHERE category_id = c.id) AS langs
         FROM product_categories c LEFT JOIN product_category_translations t ON t.category_id = c.id AND t.lang = 'en'
        ORDER BY c.sort_order, c.id`,
    ).map((r) => ({ ...r, thumb: thumb(r.image_id) }));
  }
  if (type === 'industry') {
    return all<Record<string, unknown> & { image_id: number | null }>(
      `SELECT i.id, i.slug, i.status, i.has_changes, i.updated_at, i.sort_order, i.image_id, t.name,
              (SELECT GROUP_CONCAT(lang || ':' || (name != '')) FROM industry_translations WHERE industry_id = i.id) AS langs
         FROM industries i LEFT JOIN industry_translations t ON t.industry_id = i.id AND t.lang = 'en'
        ORDER BY i.sort_order, i.id`,
    ).map((r) => ({ ...r, thumb: thumb(r.image_id) }));
  }
  if (type === 'news') {
    return all<Record<string, unknown> & { image_id: number | null }>(
      `SELECT n.id, n.slug, n.status, n.has_changes, n.updated_at, n.published_on, n.author, n.category, n.is_demo, n.image_id, t.title AS name,
              (SELECT GROUP_CONCAT(lang || ':' || (title != '' AND excerpt != '')) FROM news_translations WHERE news_id = n.id) AS langs
         FROM news n LEFT JOIN news_translations t ON t.news_id = n.id AND t.lang = 'en'
        ORDER BY n.published_on DESC, n.id DESC`,
    ).map((r) => ({ ...r, thumb: thumb(r.image_id) }));
  }
  const rows = all<{ id: number; key: string; status: string; has_changes: number; updated_at: string }>('SELECT id, key, status, has_changes, updated_at FROM pages');
  return PAGES.map((def) => {
    const row = rows.find((r) => r.key === def.key);
    return { ...row, name: def.label, path: def.path, sections: def.sections.length };
  }).filter((r) => r.id);
}

/* ------------------------------------------------------------------ generic entity routes */

const ROUTES: Record<string, EntityType> = { products: 'product', categories: 'category', industries: 'industry', news: 'news', pages: 'page' };

for (const [path, type] of Object.entries(ROUTES)) {
  const table = TABLES[type];
  const meta = (id: number) =>
    get<{ status: string; has_changes: number; updated_at: string; published_version_id: number | null; updated_by_name: string | null }>(
      `SELECT t.status, t.has_changes, t.updated_at, t.published_version_id, u.name AS updated_by_name FROM ${table} t LEFT JOIN users u ON u.id = t.updated_by WHERE t.id = ?`,
      id,
    );

  adminApi.get(`/${path}`, requirePermission('content.read'), (c) => c.json({ items: listEntities(type) }));

  adminApi.get(`/${path}/:id`, requirePermission('content.read'), (c) => {
    const id = idParam(c.req.param('id'));
    const info = meta(id);
    if (!info) return c.json({ error: 'Not found.' }, 404);
    return c.json({ id, snap: loadEntity(type, id), meta: info, versions: versionsOf(type, id) });
  });

  if (type !== 'page') {
    adminApi.post(`/${path}`, requirePermission('content.write'), async (c) => {
      const user = c.get('user');
      const snap = validateEntity(type, await jsonBody(c), null);
      const id = createEntity(type, snap, user.id);
      logActivity(user.id, 'created', type, id, entityLabel(type, snap));
      return c.json({ id }, 201);
    });

    adminApi.delete(`/${path}/:id`, requirePermission('content.publish'), (c) => {
      const user = c.get('user');
      const id = idParam(c.req.param('id'));
      const snap = loadEntity(type, id);
      if (type === 'category') {
        const used = get<{ n: number }>('SELECT COUNT(*) AS n FROM products WHERE category_id = ?', id)?.n ?? 0;
        if (used) return c.json({ error: `This category still contains ${used} product${used === 1 ? '' : 's'}. Move them to another category first.` }, 409);
      }
      const wasLive = get<{ status: string }>(`SELECT status FROM ${table} WHERE id = ?`, id)?.status === 'published';
      tx(() => {
        run(`DELETE FROM ${table} WHERE id = ?`, id);
        run('DELETE FROM content_versions WHERE entity_type = ? AND entity_id = ?', type, id);
        logActivity(user.id, 'deleted', type, null, entityLabel(type, snap));
      });
      if (wasLive) mediaChanged();
      return c.json({ ok: true });
    });

    adminApi.post(`/${path}/reorder`, requirePermission('content.write'), async (c) => {
      const body = (await jsonBody(c)) as { ids?: unknown };
      const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Number.isInteger) : [];
      tx(() => ids.forEach((id, index) => run(`UPDATE ${table} SET sort_order = ? WHERE id = ?`, index, id)));
      logActivity(c.get('user').id, 'reordered', type, null, `${path}`);
      mediaChanged(); // order applies to the live site immediately
      return c.json({ ok: true });
    });
  }

  adminApi.put(`/${path}/:id`, requirePermission('content.write'), async (c) => {
    const user = c.get('user');
    const id = idParam(c.req.param('id'));
    if (!meta(id)) return c.json({ error: 'Not found.' }, 404);
    const snap = validateEntity(type, await jsonBody(c), id);
    saveEntity(type, id, snap, user.id);
    logActivity(user.id, 'updated', type, id, entityLabel(type, snap));
    return c.json({ ok: true, meta: meta(id) });
  });

  adminApi.post(`/${path}/:id/publish`, requirePermission('content.publish'), (c) => {
    const id = idParam(c.req.param('id'));
    publishEntity(type, id, c.get('user').id);
    return c.json({ ok: true, meta: meta(id), versions: versionsOf(type, id) });
  });

  adminApi.post(`/${path}/:id/unpublish`, requirePermission('content.publish'), (c) => {
    const id = idParam(c.req.param('id'));
    setStatus(type, id, 'draft', c.get('user').id);
    return c.json({ ok: true, meta: meta(id) });
  });

  adminApi.post(`/${path}/:id/archive`, requirePermission('content.publish'), (c) => {
    const id = idParam(c.req.param('id'));
    setStatus(type, id, 'archived', c.get('user').id);
    return c.json({ ok: true, meta: meta(id) });
  });

  adminApi.post(`/${path}/:id/versions/:vid/restore`, requirePermission('content.write'), (c) => {
    const id = idParam(c.req.param('id'));
    restoreVersion(type, id, idParam(c.req.param('vid')), c.get('user').id);
    return c.json({ ok: true, snap: loadEntity(type, id), meta: meta(id) });
  });
}

adminApi.post('/products/:id/duplicate', requirePermission('content.write'), (c) => {
  const user = c.get('user');
  const source = loadEntity('product', idParam(c.req.param('id'))) as ProductSnap;
  let slug = `${source.slug}-copy`;
  for (let n = 2; get('SELECT id FROM products WHERE slug = ?', slug); n++) slug = `${source.slug}-copy-${n}`;
  const copy: ProductSnap = structuredClone(source);
  copy.slug = slug;
  copy.featured = false;
  for (const lang of LANGS) copy.tr[lang].name = copy.tr[lang].name ? `${copy.tr[lang].name} (copy)` : '';
  const id = createEntity('product', copy, user.id);
  logActivity(user.id, 'duplicated', 'product', id, copy.tr.en.name);
  return c.json({ id }, 201);
});

/* ------------------------------------------------------------------ singletons: navigation, settings, translations */

const SINGLETON_PERMISSION: Record<SingletonType, 'content.write' | 'settings.write'> = {
  navigation: 'content.write',
  settings: 'settings.write',
  translations: 'content.write',
};

for (const type of ['navigation', 'settings', 'translations'] as SingletonType[]) {
  const meta = () =>
    get<{ has_changes: number; updated_at: string; updated_by_name: string | null; published_version_id: number | null }>(
      'SELECT s.has_changes, s.updated_at, s.published_version_id, u.name AS updated_by_name FROM singletons s LEFT JOIN users u ON u.id = s.updated_by WHERE s.key = ?',
      type,
    ) ?? { has_changes: 1, updated_at: now(), updated_by_name: null, published_version_id: null };

  adminApi.get(`/${type}`, requirePermission('content.read'), (c) => c.json({ snap: loadSingleton(type), meta: meta(), versions: versionsOf(type, 0) }));

  adminApi.put(`/${type}`, requirePermission(SINGLETON_PERMISSION[type]), async (c) => {
    const user = c.get('user');
    saveSingleton(type, validateSingleton(type, await jsonBody(c)), user.id);
    logActivity(user.id, 'updated', type, null, type === 'settings' ? 'General settings' : type === 'navigation' ? 'Navigation' : 'Translations');
    return c.json({ ok: true, meta: meta() });
  });

  adminApi.post(`/${type}/publish`, requirePermission(type === 'settings' ? 'settings.write' : 'content.publish'), (c) => {
    publishSingleton(type, c.get('user').id);
    return c.json({ ok: true, meta: meta(), versions: versionsOf(type, 0) });
  });

  adminApi.post(`/${type}/versions/:vid/restore`, requirePermission(SINGLETON_PERMISSION[type]), (c) => {
    restoreVersion(type, 0, idParam(c.req.param('vid')), c.get('user').id);
    return c.json({ ok: true, snap: loadSingleton(type), meta: meta() });
  });
}

/* ------------------------------------------------------------------ media */

function mediaUsage(id: number): { type: string; label: string; where: 'draft' | 'published' }[] {
  const uses: { type: string; label: string; where: 'draft' | 'published' }[] = [];
  const draft = (type: string, rows: { label: string | null }[]) => rows.forEach((r) => uses.push({ type, label: r.label ?? '', where: 'draft' }));
  draft('Product', all(`SELECT t.name AS label FROM products p LEFT JOIN product_translations t ON t.product_id = p.id AND t.lang = 'en' WHERE p.image_id = ? OR p.id IN (SELECT product_id FROM product_images WHERE media_id = ?)`, id, id));
  draft('Category', all(`SELECT t.name AS label FROM product_categories c LEFT JOIN product_category_translations t ON t.category_id = c.id AND t.lang = 'en' WHERE c.image_id = ?`, id));
  draft('Industry', all(`SELECT t.name AS label FROM industries i LEFT JOIN industry_translations t ON t.industry_id = i.id AND t.lang = 'en' WHERE i.image_id = ?`, id));
  draft('News', all(`SELECT t.title AS label FROM news n LEFT JOIN news_translations t ON t.news_id = n.id AND t.lang = 'en' WHERE n.image_id = ?`, id));
  draft('Page', all(`SELECT DISTINCT p.key AS label FROM pages p JOIN page_sections s ON s.page_id = p.id JOIN page_section_images i ON i.section_id = s.id WHERE i.media_id = ? UNION SELECT p.key FROM pages p JOIN seo_metadata m ON m.page_id = p.id WHERE m.og_image_id = ?`, id, id));
  draft('Settings', all(`SELECT key AS label FROM company_settings WHERE key IN ('logoId', 'faviconId') AND value = ?`, String(id)));
  // Live versions may still reference it even if the draft no longer does.
  const live = all<{ entity_type: string; data: string }>(
    `SELECT v.entity_type, v.data FROM content_versions v WHERE v.id IN (
       SELECT published_version_id FROM products WHERE status = 'published' UNION SELECT published_version_id FROM product_categories WHERE status = 'published'
       UNION SELECT published_version_id FROM industries WHERE status = 'published' UNION SELECT published_version_id FROM news WHERE status = 'published'
       UNION SELECT published_version_id FROM pages WHERE status = 'published' UNION SELECT published_version_id FROM singletons)`,
  );
  const pattern = new RegExp(`"(imageId|ogImageId|logoId|faviconId)":"?${id}"?[,}]|"(images|gallery)":\\[[^\\]]*\\b${id}\\b`);
  for (const v of live) if (pattern.test(v.data)) uses.push({ type: v.entity_type, label: 'Published version', where: 'published' });
  return uses;
}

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
  mediaChanged();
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
  mediaChanged();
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
  logActivity(me.id, 'changed password', 'user', me.id, me.name);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ SEO overview */

type SeoLangState = { title: string; description: string; fallbackTitle: string; fallbackDescription: string };

/** Search-engine readiness of every page, product and news article (draft values), plus the site defaults. */
adminApi.get('/seo', requirePermission('content.read'), (c) => {
  const empty = (): Record<Lang, SeoLangState> =>
    Object.fromEntries(LANGS.map((l) => [l, { title: '', description: '', fallbackTitle: '', fallbackDescription: '' }])) as Record<Lang, SeoLangState>;
  type Row = { kind: 'page' | 'product' | 'news'; id: number; label: string; path: string; status: string; noindex: boolean; langs: Record<Lang, SeoLangState> };
  const rows: Row[] = [];

  const pageRows = all<{ id: number; key: string; status: string; noindex: number | null }>(
    'SELECT p.id, p.key, p.status, m.noindex FROM pages p LEFT JOIN seo_metadata m ON m.page_id = p.id',
  );
  const pageTr = all<{ page_id: number; lang: Lang; title: string; description: string }>('SELECT page_id, lang, title, description FROM seo_metadata_translations');
  for (const def of PAGES) {
    const p = pageRows.find((r) => r.key === def.key);
    if (!p) continue;
    const langs = empty();
    for (const t of pageTr.filter((t) => t.page_id === p.id)) Object.assign(langs[t.lang], { title: t.title, description: t.description });
    rows.push({ kind: 'page', id: p.id, label: def.label, path: def.path, status: p.status, noindex: !!p.noindex, langs });
  }

  const products = all<{ id: number; slug: string; status: string }>('SELECT id, slug, status FROM products ORDER BY sort_order, id');
  const productTr = all<{ product_id: number; lang: Lang; name: string; short: string; meta_title: string; meta_description: string }>(
    'SELECT product_id, lang, name, short, meta_title, meta_description FROM product_translations',
  );
  for (const p of products) {
    const langs = empty();
    for (const t of productTr.filter((t) => t.product_id === p.id)) {
      langs[t.lang] = { title: t.meta_title, description: t.meta_description, fallbackTitle: t.name, fallbackDescription: t.short };
    }
    rows.push({ kind: 'product', id: p.id, label: langs.en.fallbackTitle || p.slug, path: `/products/${p.slug}`, status: p.status, noindex: false, langs });
  }

  const news = all<{ id: number; slug: string; status: string }>('SELECT id, slug, status FROM news ORDER BY published_on DESC, id DESC');
  const newsTr = all<{ news_id: number; lang: Lang; title: string; excerpt: string; meta_title: string; meta_description: string }>(
    'SELECT news_id, lang, title, excerpt, meta_title, meta_description FROM news_translations',
  );
  for (const n of news) {
    const langs = empty();
    for (const t of newsTr.filter((t) => t.news_id === n.id)) {
      langs[t.lang] = { title: t.meta_title, description: t.meta_description, fallbackTitle: t.title, fallbackDescription: t.excerpt };
    }
    rows.push({ kind: 'news', id: n.id, label: langs.en.fallbackTitle || n.slug, path: `/news/${n.slug}`, status: n.status, noindex: false, langs });
  }

  const setting = (key: string) => get<{ value: string }>('SELECT value FROM company_settings WHERE key = ?', key)?.value ?? '';
  const settingTr = all<{ key: string; lang: Lang; value: string }>("SELECT key, lang, value FROM company_setting_translations WHERE key IN ('seoTitle', 'seoDescription')");
  const defaults = Object.fromEntries(
    LANGS.map((l) => [
      l,
      {
        title: settingTr.find((s) => s.key === 'seoTitle' && s.lang === l)?.value ?? '',
        description: settingTr.find((s) => s.key === 'seoDescription' && s.lang === l)?.value ?? '',
      },
    ]),
  );
  return c.json({ indexing: setting('indexing') === '1', defaults, rows });
});
