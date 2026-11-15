-- Texts for a song's videos (video-texts.ts): when a clip tells a story of its own, the song's description, tags
-- and hooks stay about the song (the audio pages, the site) and the videos whose names carry a text's marks take
-- that text instead. JSON list of { label, marks, description, tags, hooks }; NULL = none (every post takes the song's).
ALTER TABLE items ADD COLUMN video_texts TEXT;
