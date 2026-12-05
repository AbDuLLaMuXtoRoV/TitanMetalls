import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { DATA_DIR, DB_PATH, ROOT } from './config.ts';

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

type Params = SQLInputValue[];

export function all<T>(sql: string, ...params: Params): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function get<T>(sql: string, ...params: Params): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: Params): { changes: number; lastId: number } {
  const result = db.prepare(sql).run(...params);
  return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
}

let depth = 0;
/** Runs `fn` in a transaction; nested calls join the outer one. */
export function tx<T>(fn: () => T): T {
  if (depth > 0) return fn();
  depth++;
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    depth--;
  }
}

/** Applies every migration in server/migrations that has not run yet, in file-name order. */
export function migrate(): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`);
  const dir = path.join(ROOT, 'server', 'migrations');
  const applied = new Set(all<{ version: string }>('SELECT version FROM schema_migrations').map((row) => row.version));
  const done: string[] = [];
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    if (applied.has(file)) continue;
    tx(() => {
      db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
      run('INSERT INTO schema_migrations (version) VALUES (?)', file);
    });
    done.push(file);
  }
  return done;
}

export function now(): string {
  return new Date().toISOString();
}

export function meta(key: string): string | undefined {
  return get<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', key)?.value;
}

export function setMeta(key: string, value: string): void {
  run('INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}
