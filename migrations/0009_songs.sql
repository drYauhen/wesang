-- Items of kind 'clip' become 'song': the record of one song (its videos on every
-- platform, its links, its uploads). SQLite cannot change a CHECK constraint, so
-- the table is rebuilt.
--
-- D1 keeps foreign keys on, and dropping `items` runs its ON DELETE actions
-- (item_links rows deleted, releases.item_id set to NULL) even with deferred
-- checks. Both are copied first and restored after the rename.

PRAGMA defer_foreign_keys = on;

CREATE TABLE items_new (
  id                TEXT PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('profile', 'song')),
  title             TEXT NOT NULL,
  description       TEXT,
  thumbnail_key     TEXT,
  published_at      TEXT,
  tags              TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  cover_width       INTEGER,
  cover_height      INTEGER,
  frame_keys        TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(frame_keys) AND json_type(frame_keys) = 'array'),
  preview_video_key TEXT,
  is_published      INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1))
);

INSERT INTO items_new (id, kind, title, description, thumbnail_key, published_at, tags, sort_order, created_at,
                       updated_at, cover_width, cover_height, frame_keys, preview_video_key, is_published)
SELECT id, CASE kind WHEN 'clip' THEN 'song' ELSE kind END, title, description, thumbnail_key, published_at, tags,
       sort_order, created_at, updated_at, cover_width, cover_height, frame_keys, preview_video_key, is_published
FROM items;

CREATE TABLE item_links_backup AS SELECT * FROM item_links;
CREATE TABLE release_items_backup AS SELECT id, item_id FROM releases WHERE item_id IS NOT NULL;

DROP TABLE items;
ALTER TABLE items_new RENAME TO items;

INSERT INTO item_links (id, item_id, platform, url, sort_order)
SELECT id, item_id, platform, url, sort_order FROM item_links_backup;
UPDATE releases SET item_id = (SELECT item_id FROM release_items_backup b WHERE b.id = releases.id)
WHERE id IN (SELECT id FROM release_items_backup);

DROP TABLE item_links_backup;
DROP TABLE release_items_backup;

CREATE INDEX items_kind_sort ON items (kind, sort_order);
CREATE INDEX items_published ON items (is_published, kind, sort_order);
