-- Posts: a song on one platform. Each has its own text (title where the platform
-- has one, description / caption, tags), its platform options and its state.
-- The song editor shows one tab per post; the We Sang site itself is the song row.
--   draft     — prepared here, not sent yet
--   sent      — in the platform's hands but not public yet (TikTok inbox draft)
--   published — public (or scheduled) on the platform; remote_url is its link
CREATE TABLE posts (
  id           TEXT PRIMARY KEY,
  item_id      TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  platform     TEXT NOT NULL,
  title        TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  tags         TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  options      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(options)),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'published')),
  remote_id    TEXT,
  remote_url   TEXT,
  published_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (item_id, platform)
);

CREATE INDEX posts_item ON posts (item_id);

-- Existing songs: a link on a platform we publish to = a published post with the song's text.
INSERT OR IGNORE INTO posts (id, item_id, platform, title, description, tags, status, remote_url, published_at)
SELECT lower(hex(randomblob(16))), i.id,
       CASE l.platform WHEN 'youtube-shorts' THEN 'youtube' ELSE l.platform END,
       i.title, COALESCE(i.description, ''), i.tags, 'published', l.url, i.published_at
FROM items i JOIN item_links l ON l.item_id = i.id
WHERE i.kind = 'song' AND l.platform IN ('youtube', 'youtube-shorts', 'tiktok', 'instagram')
ORDER BY CASE l.platform WHEN 'youtube' THEN 0 ELSE 1 END;

-- Finished uploads without such a link (a TikTok inbox draft has none): their text and options.
INSERT OR IGNORE INTO posts (id, item_id, platform, title, description, tags, options, status, remote_id, remote_url, published_at)
SELECT lower(hex(randomblob(16))), r.item_id, t.platform, r.title, r.description, r.tags, t.options,
       CASE t.platform WHEN 'tiktok' THEN 'sent' ELSE 'published' END, t.remote_id, t.remote_url, t.updated_at
FROM release_targets t JOIN releases r ON r.id = t.release_id
WHERE t.status = 'done' AND r.item_id IS NOT NULL
ORDER BY t.updated_at DESC;
