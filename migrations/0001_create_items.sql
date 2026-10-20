-- Profiles (YouTube channel, TikTok, Suno, ...) and individual clips.
CREATE TABLE items (
  id            TEXT PRIMARY KEY,                -- crypto.randomUUID()
  kind          TEXT NOT NULL CHECK (kind IN ('profile', 'clip')),
  title         TEXT NOT NULL,
  description   TEXT,
  platform      TEXT NOT NULL,                   -- 'youtube', 'tiktok', 'suno', ...
  url           TEXT NOT NULL,
  thumbnail_key TEXT,                            -- R2 object key
  published_at  TEXT,                            -- ISO 8601
  tags          TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX items_kind_sort ON items (kind, sort_order);
