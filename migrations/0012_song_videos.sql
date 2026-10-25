-- A song's videos on Google Drive: the song is bound to one folder (inside the
-- root folder shared with the service account) and to the video files of it
-- Eugene confirmed. Nothing is bound automatically: a new file in the folder
-- takes part only after it is checked and confirmed.
ALTER TABLE items ADD COLUMN drive_folder_id TEXT;
ALTER TABLE items ADD COLUMN drive_folder_name TEXT;

CREATE TABLE song_videos (
  id            TEXT PRIMARY KEY,
  item_id       TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  file_id       TEXT NOT NULL,                 -- Drive file id (stable across renames)
  name          TEXT NOT NULL,
  path          TEXT NOT NULL DEFAULT '',      -- subfolders inside the song's folder, 'shorts/final'
  mime_type     TEXT NOT NULL,
  size_bytes    INTEGER,
  duration_ms   INTEGER,
  width         INTEGER,
  height        INTEGER,
  md5           TEXT,
  modified_time TEXT,
  confirmed_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (item_id, file_id)
);

CREATE INDEX song_videos_item ON song_videos (item_id);
