-- A song may have several posts on one platform (a new video for the same song,
-- a teaser and a full clip…). SQLite cannot drop the UNIQUE (item_id, platform)
-- constraint, so the table is rebuilt. Posts get a label (to tell them apart)
-- and the name of the video that went out; an upload target points at its post.
--
-- D1 keeps foreign keys on, and dropping `posts` runs its ON DELETE actions
-- (post_snapshots and youtube_daily rows deleted). Both are copied first and
-- restored after the rename, as in 0009.

PRAGMA defer_foreign_keys = on;

CREATE TABLE posts_new (
  id           TEXT PRIMARY KEY,
  item_id      TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  platform     TEXT NOT NULL,
  label        TEXT NOT NULL DEFAULT '',
  title        TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  tags         TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  options      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(options)),
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'published')),
  remote_id    TEXT,
  remote_url   TEXT,
  published_at TEXT,
  account_id   TEXT,
  video_name   TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO posts_new (id, item_id, platform, title, description, tags, options, status, remote_id, remote_url,
                       published_at, account_id, created_at, updated_at)
SELECT id, item_id, platform, title, description, tags, options, status, remote_id, remote_url,
       published_at, account_id, created_at, updated_at
FROM posts;

CREATE TABLE post_snapshots_backup AS SELECT * FROM post_snapshots;
CREATE TABLE youtube_daily_backup AS SELECT * FROM youtube_daily;

DROP TABLE posts;
ALTER TABLE posts_new RENAME TO posts;

INSERT INTO post_snapshots SELECT * FROM post_snapshots_backup;
INSERT INTO youtube_daily SELECT * FROM youtube_daily_backup;
DROP TABLE post_snapshots_backup;
DROP TABLE youtube_daily_backup;

CREATE INDEX posts_item_platform ON posts (item_id, platform, created_at);

-- Which post an upload is for. Older uploads: the one post their song had on that platform.
ALTER TABLE release_targets ADD COLUMN post_id TEXT REFERENCES posts (id) ON DELETE SET NULL;
UPDATE release_targets SET post_id = (
  SELECT p.id FROM posts p JOIN releases r ON r.item_id = p.item_id
  WHERE r.id = release_targets.release_id AND p.platform = release_targets.platform
);
