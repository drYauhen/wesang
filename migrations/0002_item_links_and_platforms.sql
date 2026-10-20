-- An item can have links on several platforms.
-- Link order: per-item override first (item_links.sort_order), then the
-- global platform priority (platforms.sort_order). Both are edited in the admin.

CREATE TABLE platforms (
  id         TEXT PRIMARY KEY,               -- 'youtube', 'tiktok', ...
  label      TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0      -- global priority, lower first
);

INSERT INTO platforms (id, label, sort_order) VALUES
  ('youtube', 'YouTube', 0),
  ('tiktok', 'TikTok', 1),
  ('suno', 'Suno', 2),
  ('instagram', 'Instagram', 3),
  ('spotify', 'Spotify', 4);

CREATE TABLE item_links (
  id         TEXT PRIMARY KEY,               -- crypto.randomUUID()
  item_id    TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  platform   TEXT NOT NULL REFERENCES platforms (id),
  url        TEXT NOT NULL,
  sort_order INTEGER,                        -- NULL = follow the global priority
  UNIQUE (item_id, platform)
);

CREATE INDEX item_links_item ON item_links (item_id);

-- Move existing single links over, then drop the old columns.
INSERT OR IGNORE INTO platforms (id, label, sort_order)
  SELECT DISTINCT platform, platform, 100 FROM items;

INSERT INTO item_links (id, item_id, platform, url)
  SELECT lower(hex(randomblob(16))), id, platform, url FROM items;

ALTER TABLE items DROP COLUMN url;
ALTER TABLE items DROP COLUMN platform;
