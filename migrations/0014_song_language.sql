-- The song's languages (BCP-47): of its title and text, and of what is sung.
-- The song is the master record its platform posts are filled from
-- (YouTube's defaultLanguage / defaultAudioLanguage).
ALTER TABLE items ADD COLUMN language TEXT;
ALTER TABLE items ADD COLUMN audio_language TEXT;
