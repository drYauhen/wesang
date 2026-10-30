-- What a post's clip is (`CLIP_KINDS` in @wesang/shared: full, song-teaser, video-teaser…): the template's
-- closing line ({more}) follows it. Checked in code, so a new kind needs no migration; NULL = the whole song.

ALTER TABLE posts ADD COLUMN clip_kind TEXT;
