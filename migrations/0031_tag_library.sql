-- The tag library (tags.ts, docs/tags.md): our own vocabulary of tags in categories, edited in the admin;
-- tags.json is only how it travels to an agent and back (export / import). Songs keep their tags as text.

CREATE TABLE tag_categories (
  id TEXT PRIMARY KEY,          -- a slug, stable across imports
  name TEXT NOT NULL,
  description TEXT,             -- what belongs here
  sort_order INTEGER NOT NULL
);

CREATE TABLE tags (
  tag_key TEXT PRIMARY KEY,     -- tagKey(tag): the hashtag it makes, lower case (two spellings of one hashtag are one tag)
  tag TEXT NOT NULL,
  category_id TEXT REFERENCES tag_categories (id) ON DELETE SET NULL,  -- NULL = Uncategorised
  aliases TEXT NOT NULL DEFAULT '[]',  -- JSON list: other spellings that find it
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX tags_category ON tags (category_id);

-- The library as it was before each import (tags.json), for undo; the newest few are kept.
CREATE TABLE tag_library_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file TEXT NOT NULL,
  saved_at TEXT NOT NULL DEFAULT (datetime('now')),
  saved_by TEXT
);

INSERT INTO tag_categories (id, name, description, sort_order) VALUES
  ('genre', 'Genre', 'Music genres and subgenres: progressive rock, synthwave.', 0),
  ('mood', 'Mood', 'How it feels: melancholic, uplifting, dreamy.', 1),
  ('relationships', 'Relationships', 'Love and its turns: love, breakup, heartbreak.', 2),
  ('people-identity', 'People & identity', 'Who it is about or for: woman power, friendship.', 3),
  ('themes-story', 'Themes & story', 'What the song or clip tells: racing, space, the sea.', 4),
  ('era-style', 'Era & style', 'Times and looks: retro, 80s, vintage.', 5),
  ('format', 'Format', 'What it is: music video, AI music, Suno, original song.', 6),
  ('audience', 'Audience', 'Generic discovery tags: new music, music lover.', 7);
