-- A video cover belongs to a video, not to the song (Eugene, 2026-11-04): a bound video
-- may have covers (optional, any number; one picture may serve several videos), a post
-- picks one of its video's. No video, no covers: unbinding a video drops its covers.
-- 0025's table was per song and never held a row (no [CoverVideo] file existed yet).
DROP TABLE song_video_covers;

CREATE TABLE song_video_covers (
  id            TEXT PRIMARY KEY,
  item_id       TEXT NOT NULL,
  video_file_id TEXT NOT NULL,                 -- the bound video (song_videos.file_id) it is a cover of
  file_id       TEXT NOT NULL,                 -- the picture's Drive file id (stable across renames)
  name          TEXT NOT NULL,
  path          TEXT NOT NULL DEFAULT '',
  mime_type     TEXT NOT NULL,
  size_bytes    INTEGER,
  width         INTEGER,
  height        INTEGER,
  modified_time TEXT,
  confirmed_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (item_id, video_file_id, file_id),
  FOREIGN KEY (item_id, video_file_id) REFERENCES song_videos (item_id, file_id) ON DELETE CASCADE
);

CREATE INDEX song_video_covers_video ON song_video_covers (item_id, video_file_id);
