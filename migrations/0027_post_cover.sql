-- A post's video cover: one of its video's covers (song_video_covers.file_id), picked on
-- the platform's tab; null = none (the default: the platform's own frame). Sent where the
-- platform takes a picture (Instagram at publish).
ALTER TABLE posts ADD COLUMN cover_file_id TEXT;
