-- Links on platforms with no API of ours (HyperFollow, SoundCloud…): a published post, kept and checked, never sent.
-- source: how the post's link got here — 'api' (published or read through a platform's API), 'hand' (pasted in the
-- admin), 'package' (the song's package on Drive). added_by: who, where known.
ALTER TABLE posts ADD COLUMN source TEXT NOT NULL DEFAULT 'api';
ALTER TABLE posts ADD COLUMN added_by TEXT;

INSERT OR IGNORE INTO platforms (id, label, sort_order)
  SELECT 'hyperfollow', 'HyperFollow', COALESCE(MAX(sort_order), 0) + 1 FROM platforms;

-- Every change of a post's link, append-only. Filled by the triggers below, so no code path can forget it.
-- No foreign keys on purpose: the log outlives the post and the song it speaks of.
CREATE TABLE link_log (
  id        TEXT PRIMARY KEY,
  item_id   TEXT NOT NULL,
  post_id   TEXT NOT NULL,
  platform  TEXT NOT NULL,
  action    TEXT NOT NULL,                    -- 'known' (there when the log began) | 'added' | 'changed' | 'removed'
  old_url   TEXT,
  new_url   TEXT,
  source    TEXT,
  added_by  TEXT,
  at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX link_log_post ON link_log (post_id, at);
CREATE INDEX link_log_item ON link_log (item_id, at);

INSERT INTO link_log (id, item_id, post_id, platform, action, new_url, source)
  SELECT lower(hex(randomblob(16))), item_id, id, platform, 'known', remote_url, source FROM posts WHERE remote_url IS NOT NULL;

CREATE TRIGGER link_log_insert AFTER INSERT ON posts WHEN NEW.remote_url IS NOT NULL
BEGIN
  INSERT INTO link_log (id, item_id, post_id, platform, action, new_url, source, added_by)
  VALUES (lower(hex(randomblob(16))), NEW.item_id, NEW.id, NEW.platform, 'added', NEW.remote_url, NEW.source, NEW.added_by);
END;

CREATE TRIGGER link_log_update AFTER UPDATE OF remote_url ON posts WHEN OLD.remote_url IS NOT NEW.remote_url
BEGIN
  INSERT INTO link_log (id, item_id, post_id, platform, action, old_url, new_url, source, added_by)
  VALUES (
    lower(hex(randomblob(16))), NEW.item_id, NEW.id, NEW.platform,
    CASE WHEN OLD.remote_url IS NULL THEN 'added' WHEN NEW.remote_url IS NULL THEN 'removed' ELSE 'changed' END,
    OLD.remote_url, NEW.remote_url, NEW.source, NEW.added_by
  );
END;

CREATE TRIGGER link_log_delete AFTER DELETE ON posts WHEN OLD.remote_url IS NOT NULL
BEGIN
  INSERT INTO link_log (id, item_id, post_id, platform, action, old_url, source, added_by)
  VALUES (lower(hex(randomblob(16))), OLD.item_id, OLD.id, OLD.platform, 'removed', OLD.remote_url, OLD.source, OLD.added_by);
END;
