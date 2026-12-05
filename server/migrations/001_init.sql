-- TITAN METALLS CMS: initial schema.
-- Content tables hold the working (draft) state. Publishing freezes an entity into
-- content_versions; the public site reads only those frozen, published versions.

CREATE TABLE app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ---------------------------------------------------------------- access control
CREATE TABLE roles (
  key   TEXT PRIMARY KEY,
  label TEXT NOT NULL
);

CREATE TABLE permissions (
  key   TEXT PRIMARY KEY,
  label TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role       TEXT NOT NULL REFERENCES roles(key) ON DELETE CASCADE,
  permission TEXT NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role, permission)
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL REFERENCES roles(key),
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_login_at TEXT
);

CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,               -- SHA-256 of the cookie token, never the token itself
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL,
  ip         TEXT,
  user_agent TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

-- ---------------------------------------------------------------- versions
CREATE TABLE content_versions (
  id          INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id   INTEGER NOT NULL,               -- 0 for singletons (navigation, settings, translations)
  version     INTEGER NOT NULL,
  data        TEXT NOT NULL,                  -- frozen snapshot of the structured rows
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (entity_type, entity_id, version)
);

-- ---------------------------------------------------------------- media
CREATE TABLE media (
  id         INTEGER PRIMARY KEY,
  filename   TEXT NOT NULL,
  mime       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  file_key   TEXT NOT NULL UNIQUE,             -- storage name; changes when the file is replaced
  variants   TEXT NOT NULL,                    -- comma-separated widths of generated WebP renditions
  source_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE media_translations (
  media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  lang     TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  alt      TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (media_id, lang)
);

-- ---------------------------------------------------------------- catalogue
CREATE TABLE product_categories (
  id                   INTEGER PRIMARY KEY,
  slug                 TEXT NOT NULL UNIQUE,
  sort_order           INTEGER NOT NULL DEFAULT 0,
  image_id             INTEGER REFERENCES media(id) ON DELETE SET NULL,
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE product_category_translations (
  category_id INTEGER NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  name        TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (category_id, lang)
);

CREATE TABLE products (
  id                   INTEGER PRIMARY KEY,
  slug                 TEXT NOT NULL UNIQUE,
  category_id          INTEGER NOT NULL REFERENCES product_categories(id) ON DELETE RESTRICT,
  sort_order           INTEGER NOT NULL DEFAULT 0,
  image_id             INTEGER REFERENCES media(id) ON DELETE SET NULL,
  image_focus          TEXT NOT NULL DEFAULT '',
  glyph                TEXT NOT NULL DEFAULT 'round',
  featured             INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  price                REAL,
  currency             TEXT NOT NULL DEFAULT 'UZS',
  show_price           INTEGER NOT NULL DEFAULT 0 CHECK (show_price IN (0, 1)),
  availability         TEXT CHECK (availability IN ('in_stock', 'on_order', 'on_request')),
  inquiry_only         INTEGER NOT NULL DEFAULT 1 CHECK (inquiry_only IN (0, 1)),
  has_size_table       INTEGER NOT NULL DEFAULT 0 CHECK (has_size_table IN (0, 1)),
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX products_category ON products(category_id);
CREATE INDEX products_status ON products(status);

CREATE TABLE product_translations (
  product_id       INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lang             TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  name             TEXT NOT NULL DEFAULT '',
  short            TEXT NOT NULL DEFAULT '',
  description      TEXT NOT NULL DEFAULT '',  -- paragraphs separated by a blank line
  material         TEXT NOT NULL DEFAULT '',
  applications     TEXT NOT NULL DEFAULT '',  -- one per line
  specify          TEXT NOT NULL DEFAULT '',  -- one per line: what a customer should state in an inquiry
  meta_title       TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (product_id, lang)
);

CREATE TABLE product_specifications (
  id         INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX product_specifications_product ON product_specifications(product_id);

CREATE TABLE product_specification_translations (
  spec_id INTEGER NOT NULL REFERENCES product_specifications(id) ON DELETE CASCADE,
  lang    TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  label   TEXT NOT NULL DEFAULT '',
  value   TEXT,                                -- NULL renders "On request"
  PRIMARY KEY (spec_id, lang)
);

CREATE TABLE product_images (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_id   INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, media_id)
);

-- ---------------------------------------------------------------- industries
CREATE TABLE industries (
  id                   INTEGER PRIMARY KEY,
  slug                 TEXT NOT NULL UNIQUE,
  sort_order           INTEGER NOT NULL DEFAULT 0,
  image_id             INTEGER REFERENCES media(id) ON DELETE SET NULL,
  image_focus          TEXT NOT NULL DEFAULT '',
  ratio                TEXT NOT NULL DEFAULT '4 / 3',
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE industry_translations (
  industry_id INTEGER NOT NULL REFERENCES industries(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  name        TEXT NOT NULL DEFAULT '',
  lead        TEXT NOT NULL DEFAULT '',
  text        TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (industry_id, lang)
);

CREATE TABLE industry_products (
  industry_id INTEGER NOT NULL REFERENCES industries(id) ON DELETE CASCADE,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (industry_id, product_id)
);

-- ---------------------------------------------------------------- news
CREATE TABLE news (
  id                   INTEGER PRIMARY KEY,
  slug                 TEXT NOT NULL UNIQUE,
  published_on         TEXT NOT NULL,          -- YYYY-MM-DD shown on the site
  category             TEXT NOT NULL DEFAULT 'update' CHECK (category IN ('guide', 'update')),
  author               TEXT NOT NULL DEFAULT '',
  image_id             INTEGER REFERENCES media(id) ON DELETE SET NULL,
  image_focus          TEXT NOT NULL DEFAULT '',
  is_demo              INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE news_translations (
  news_id          INTEGER NOT NULL REFERENCES news(id) ON DELETE CASCADE,
  lang             TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  title            TEXT NOT NULL DEFAULT '',
  excerpt          TEXT NOT NULL DEFAULT '',
  body             TEXT NOT NULL DEFAULT '',  -- "## Heading", paragraphs, "- list item" lines
  meta_title       TEXT NOT NULL DEFAULT '',
  meta_description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (news_id, lang)
);

-- ---------------------------------------------------------------- pages
CREATE TABLE pages (
  id                   INTEGER PRIMARY KEY,
  key                  TEXT NOT NULL UNIQUE,   -- home, about, products, industries, why, news, contacts
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE page_sections (
  id         INTEGER PRIMARY KEY,
  page_id    INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  key        TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible    INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  cta_href   TEXT NOT NULL DEFAULT '',
  cta2_href  TEXT NOT NULL DEFAULT '',
  UNIQUE (page_id, key)
);

CREATE TABLE page_section_translations (
  section_id INTEGER NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE,
  lang       TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  title      TEXT NOT NULL DEFAULT '',
  subtitle   TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',          -- paragraphs separated by a blank line
  cta_label  TEXT NOT NULL DEFAULT '',
  cta2_label TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (section_id, lang)
);

CREATE TABLE page_section_images (
  section_id INTEGER NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL,
  media_id   INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  PRIMARY KEY (section_id, sort_order)
);

CREATE TABLE page_section_items (
  id         INTEGER PRIMARY KEY,
  section_id INTEGER NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX page_section_items_section ON page_section_items(section_id);

CREATE TABLE page_section_item_translations (
  item_id INTEGER NOT NULL REFERENCES page_section_items(id) ON DELETE CASCADE,
  lang    TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  title   TEXT NOT NULL DEFAULT '',
  text    TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (item_id, lang)
);

CREATE TABLE seo_metadata (
  page_id     INTEGER PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  og_image_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  canonical   TEXT NOT NULL DEFAULT '',
  noindex     INTEGER NOT NULL DEFAULT 0 CHECK (noindex IN (0, 1))
);

CREATE TABLE seo_metadata_translations (
  page_id        INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  lang           TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  title          TEXT NOT NULL DEFAULT '',
  description    TEXT NOT NULL DEFAULT '',
  og_title       TEXT NOT NULL DEFAULT '',
  og_description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (page_id, lang)
);

-- ---------------------------------------------------------------- site-wide singletons
CREATE TABLE singletons (
  key                  TEXT PRIMARY KEY CHECK (key IN ('navigation', 'settings', 'translations')),
  published_version_id INTEGER REFERENCES content_versions(id) ON DELETE SET NULL,
  has_changes          INTEGER NOT NULL DEFAULT 1,
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE navigation_items (
  id         INTEGER PRIMARY KEY,
  location   TEXT NOT NULL CHECK (location IN ('main', 'footer')),
  href       TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visible    INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1))
);

CREATE TABLE navigation_translations (
  item_id INTEGER NOT NULL REFERENCES navigation_items(id) ON DELETE CASCADE,
  lang    TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  label   TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (item_id, lang)
);

CREATE TABLE company_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE company_setting_translations (
  key   TEXT NOT NULL,
  lang  TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  value TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (key, lang)
);

CREATE TABLE ui_strings (
  key   TEXT NOT NULL,                         -- dotted path, e.g. common.exploreProducts
  lang  TEXT NOT NULL CHECK (lang IN ('en', 'ru', 'uz')),
  value TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (key, lang)
);

-- ---------------------------------------------------------------- inquiries
CREATE TABLE inquiries (
  id            INTEGER PRIMARY KEY,
  full_name     TEXT NOT NULL,
  company       TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL DEFAULT '',
  product_slug  TEXT NOT NULL DEFAULT '',
  product_label TEXT NOT NULL DEFAULT '',
  message       TEXT NOT NULL,
  lang          TEXT NOT NULL DEFAULT 'en',
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'contacted', 'completed', 'archived')),
  read_at       TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX inquiries_status ON inquiries(status, created_at);

CREATE TABLE inquiry_notes (
  id         INTEGER PRIMARY KEY,
  inquiry_id INTEGER NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX inquiry_notes_inquiry ON inquiry_notes(inquiry_id);

-- ---------------------------------------------------------------- audit
CREATE TABLE activity_logs (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action       TEXT NOT NULL,
  entity_type  TEXT NOT NULL,
  entity_id    INTEGER,
  entity_label TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX activity_logs_created ON activity_logs(created_at);
