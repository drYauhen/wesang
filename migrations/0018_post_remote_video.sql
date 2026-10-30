-- A post that went out remembers its video's frame and length as the platform reports them
-- (YouTube: fileDetails + contentDetails, read by the check): JSON { width, height, durationSeconds }.
-- The video on the platform never changes, so it is read once; a failed check keeps the stored one.

ALTER TABLE posts ADD COLUMN remote_video TEXT CHECK (remote_video IS NULL OR json_valid(remote_video));
