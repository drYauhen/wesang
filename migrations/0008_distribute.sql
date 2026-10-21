-- Distribute: connected platform accounts and the log of uploads.

-- One connected account per platform. Tokens are AES-GCM encrypted with the
-- admin Worker's TOKEN_ENCRYPTION_KEY secret (base64 of iv + ciphertext).
CREATE TABLE connections (
  platform      TEXT PRIMARY KEY,
  account_name  TEXT,
  token_data    TEXT NOT NULL,
  connected_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One upload of one video, with the common fields.
CREATE TABLE releases (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags        TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags)),
  item_id     TEXT REFERENCES items (id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One row per platform of a release; a failed one can be retried alone.
CREATE TABLE release_targets (
  id          TEXT PRIMARY KEY,
  release_id  TEXT NOT NULL REFERENCES releases (id) ON DELETE CASCADE,
  platform    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'uploading', 'processing', 'done', 'failed')),
  options     TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(options)),
  remote_id   TEXT,
  remote_url  TEXT,
  error       TEXT,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (release_id, platform)
);

CREATE INDEX release_targets_release ON release_targets (release_id);
