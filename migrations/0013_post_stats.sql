-- Statistics of published posts. Snapshots keep the platform's cumulative totals
-- as they were at taken_at and are never overwritten: a late recount by the
-- platform lands in the next snapshot, totals stay right, the per-day series is
-- derived when shown. YouTube also gives real per-day numbers (Analytics), kept
-- per day and refreshed while they still settle (the last ~3 days).
CREATE TABLE post_snapshots (
  id        TEXT PRIMARY KEY,
  post_id   TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  taken_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  views     INTEGER,
  likes     INTEGER,
  comments  INTEGER,
  shares    INTEGER,
  saves     INTEGER,
  reach     INTEGER
);

CREATE INDEX post_snapshots_post ON post_snapshots (post_id, taken_at);

CREATE TABLE youtube_daily (
  post_id         TEXT NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  day             TEXT NOT NULL,               -- YYYY-MM-DD (YouTube's day, Pacific time)
  views           INTEGER,
  likes           INTEGER,
  comments        INTEGER,
  shares          INTEGER,
  minutes_watched INTEGER,
  fetched_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (post_id, day)
);

-- One row per collection run: what each platform answered (for Settings → Statistics).
CREATE TABLE stats_runs (
  id          TEXT PRIMARY KEY,
  started_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  finished_at TEXT,
  trigger     TEXT NOT NULL,                   -- 'cron' | 'manual'
  summary     TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(summary))
);
