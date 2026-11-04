-- A song's video covers on Google Drive: pictures of its bound folder whose role is
-- `CoverVideo` ("Off Duty [CoverVideo, 9x16].jpg"), confirmed in the files dialog like
-- its videos (or all of them by an agent's create_song_from_folder / bind_video_covers).
-- Optional; any number (a vertical one, a horizontal one…). A platform's post may use
-- one when it is published (the post's choice, off by default).
CREATE TABLE song_video_covers (
  id            TEXT PRIMARY KEY,
  item_id       TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  file_id       TEXT NOT NULL,                 -- Drive file id (stable across renames)
  name          TEXT NOT NULL,
  path          TEXT NOT NULL DEFAULT '',
  mime_type     TEXT NOT NULL,
  size_bytes    INTEGER,
  width         INTEGER,
  height        INTEGER,
  modified_time TEXT,
  confirmed_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (item_id, file_id)
);

CREATE INDEX song_video_covers_item ON song_video_covers (item_id);
