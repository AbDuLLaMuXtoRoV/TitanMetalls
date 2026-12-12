-- Content documents for the redesigned website (server/site-docs.ts).
--
-- The website ships with complete built-in content. The admin panel stores only what was changed,
-- one row per document: a page's texts, a product category, the site photographs, the company
-- settings. `draft` is what the editors see; `published` is what the website shows. Every publish
-- is also frozen in content_versions (entity_type 'doc:<key>', entity_id 0) for the history.
--
-- The tables of the previous content model (pages, products, news, industries, navigation, …)
-- are left untouched and are no longer read.
CREATE TABLE site_docs (
  key                  TEXT PRIMARY KEY,
  draft                TEXT NOT NULL DEFAULT '{}',
  published            TEXT,
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 0 CHECK (has_changes IN (0, 1)),
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

-- Roles used to be inserted by the content seed; a fresh database needs them before the first administrator.
INSERT OR IGNORE INTO roles (key, label) VALUES ('super_admin', 'Super Admin'), ('editor', 'Editor'), ('viewer', 'Viewer');
