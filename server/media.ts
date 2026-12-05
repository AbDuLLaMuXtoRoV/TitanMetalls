import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type Metadata } from 'sharp';
import { LANGS, type Lang, type MediaRef } from '../shared/types.ts';
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, MEDIA_DIR } from './config.ts';
import { all, get, now, run, tx } from './db.ts';

fs.mkdirSync(MEDIA_DIR, { recursive: true });

/** Target widths for responsive renditions; only those not larger than the original are generated. */
const WIDTHS = [480, 960, 1600, 2400];

export interface MediaRow {
  id: number;
  filename: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  file_key: string;
  variants: string;
  source_url: string | null;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ storage (local object store) */

/** Object storage on the server's disk. Swap these two functions for S3/R2 to move storage off-box. */
function putObject(name: string, data: Buffer): void {
  fs.writeFileSync(path.join(MEDIA_DIR, name), data);
}
function deleteObject(name: string): void {
  fs.rmSync(path.join(MEDIA_DIR, name), { force: true });
}

export function variantName(fileKey: string, width: number): string {
  return `${fileKey}-${width}.webp`;
}

export class UploadError extends Error {}

/** Validates an upload by content (not by file name) and renders WebP renditions. */
async function render(buffer: Buffer, declaredType: string) {
  if (buffer.length === 0) throw new UploadError('The file is empty.');
  if (buffer.length > MAX_UPLOAD_BYTES) throw new UploadError('The file is larger than 15 MB.');
  let info: Metadata;
  try {
    info = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw new UploadError('This file is not a readable image.');
  }
  const formatToMime: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heif: 'image/avif' };
  const mime = formatToMime[info.format ?? ''] ?? declaredType;
  if (!ALLOWED_UPLOAD_TYPES.includes(mime)) throw new UploadError('Use a JPEG, PNG, WebP or AVIF image.');
  const rotated = sharp(buffer).rotate(); // apply EXIF orientation
  const swapped = (info.orientation ?? 1) >= 5;
  const width = (swapped ? info.height : info.width) ?? 0;
  const height = (swapped ? info.width : info.height) ?? 0;
  if (width < 200 || height < 200) throw new UploadError('The image must be at least 200 × 200 pixels.');
  const widths = WIDTHS.filter((w) => w <= width);
  if (!widths.length || widths[widths.length - 1] < width) widths.push(Math.min(width, 3000));
  const fileKey = `m${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
  for (const w of [...new Set(widths)]) {
    const out = await rotated.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
    putObject(variantName(fileKey, w), out);
  }
  return { fileKey, width, height, mime, variants: [...new Set(widths)].join(',') };
}

export async function createMedia(file: File, userId: number | null, alt?: Partial<Record<Lang, string>>, sourceUrl?: string) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const r = await render(buffer, file.type);
  const name = (file.name || 'image').replace(/[^\w.\- ]+/g, '').slice(0, 120) || 'image';
  return tx(() => {
    const { lastId } = run(
      `INSERT INTO media (filename, mime, bytes, width, height, file_key, variants, source_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      name,
      r.mime,
      buffer.length,
      r.width,
      r.height,
      r.fileKey,
      r.variants,
      sourceUrl ?? null,
      userId,
    );
    for (const lang of LANGS) run('INSERT INTO media_translations (media_id, lang, alt) VALUES (?, ?, ?)', lastId, lang, alt?.[lang] ?? '');
    return lastId;
  });
}

/** Replaces the file behind a media item; every page that uses it shows the new image. */
export async function replaceMedia(id: number, file: File): Promise<void> {
  const old = get<MediaRow>('SELECT * FROM media WHERE id = ?', id);
  if (!old) throw new UploadError('Media not found.');
  const buffer = Buffer.from(await file.arrayBuffer());
  const r = await render(buffer, file.type);
  run(
    'UPDATE media SET filename = ?, mime = ?, bytes = ?, width = ?, height = ?, file_key = ?, variants = ?, updated_at = ? WHERE id = ?',
    (file.name || old.filename).replace(/[^\w.\- ]+/g, '').slice(0, 120),
    r.mime,
    buffer.length,
    r.width,
    r.height,
    r.fileKey,
    r.variants,
    now(),
    id,
  );
  for (const w of old.variants.split(',')) deleteObject(variantName(old.file_key, Number(w)));
}

export function deleteMediaFiles(row: MediaRow): void {
  for (const w of row.variants.split(',')) deleteObject(variantName(row.file_key, Number(w)));
}

/** Seed helper: registers already-rendered WebP files (one per width) as a media item. */
export function importRendered(files: { width: number; path: string }[], filename: string, size: { width: number; height: number }, alt: Partial<Record<Lang, string>>, sourceUrl?: string): number {
  const fileKey = `s${crypto.randomBytes(5).toString('hex')}`;
  let bytes = 0;
  for (const f of files) {
    const data = fs.readFileSync(f.path);
    bytes = Math.max(bytes, data.length);
    putObject(variantName(fileKey, f.width), data);
  }
  const { lastId } = run(
    'INSERT INTO media (filename, mime, bytes, width, height, file_key, variants, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    filename,
    'image/webp',
    bytes,
    size.width,
    size.height,
    fileKey,
    files.map((f) => f.width).sort((a, b) => a - b).join(','),
    sourceUrl ?? null,
  );
  for (const lang of LANGS) run('INSERT INTO media_translations (media_id, lang, alt) VALUES (?, ?, ?)', lastId, lang, alt[lang] ?? '');
  return lastId;
}

/** Builds lookup of every media item as a public reference, per language. */
export function mediaRefs(): Map<number, { row: MediaRow; alt: Record<Lang, string> }> {
  const rows = all<MediaRow>('SELECT * FROM media');
  const alts = all<{ media_id: number; lang: Lang; alt: string }>('SELECT media_id, lang, alt FROM media_translations');
  const map = new Map<number, { row: MediaRow; alt: Record<Lang, string> }>();
  for (const row of rows) map.set(row.id, { row, alt: { en: '', ru: '', uz: '' } });
  for (const a of alts) {
    const entry = map.get(a.media_id);
    if (entry) entry.alt[a.lang] = a.alt;
  }
  return map;
}

export function toRef(entry: { row: MediaRow; alt: Record<Lang, string> } | undefined, lang: Lang): MediaRef | null {
  if (!entry) return null;
  const widths = entry.row.variants.split(',').map(Number).sort((a, b) => a - b);
  const url = (w: number) => `/media/${variantName(entry.row.file_key, w)}`;
  const mid = widths.find((w) => w >= 1400) ?? widths[widths.length - 1];
  return {
    id: entry.row.id,
    src: url(mid),
    srcSet: widths.map((w) => `${url(w)} ${w}w`).join(', '),
    width: entry.row.width,
    height: entry.row.height,
    alt: entry.alt[lang] || entry.alt.en || '',
  };
}
