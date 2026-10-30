-- The cover's small copy (128 px square WebP) for lists: the avatar beside a song's title.
-- Made from the cover when it is stored (Images binding); NULL = none yet (lists show the cover itself).
ALTER TABLE items ADD COLUMN cover_small_key TEXT;
