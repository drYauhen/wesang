-- What a post shows viewers, as the platform last said (a check, a statistics run): see PostVisibility in
-- @wesang/shared. NULL = not said since the post last went out or changed there (then what we sent counts).
ALTER TABLE posts ADD COLUMN visibility TEXT;
ALTER TABLE posts ADD COLUMN visibility_checked_at TEXT;
