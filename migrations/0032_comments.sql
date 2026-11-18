-- First comments (comments.ts, docs/publishing.md → Comments): a song keeps a list of them, discussed with Eugene;
-- each post picks one. Posting it on the platform and pinning it are Eugene's (pinning has no API anywhere); the app
-- knows it is there when it posted it, found the channel's own comment, or was told by hand.

-- JSON list of texts; NULL = none.
ALTER TABLE items ADD COLUMN comments TEXT;

-- The post's comment as chosen (and edited) for it; NULL = none chosen.
ALTER TABLE posts ADD COLUMN comment TEXT;
-- The comment on the platform: its id there (NULL when only marked by hand), when, and how the app knows
-- ('app' posted it, 'found' among the post's comments, 'hand' marked by Eugene). NULL comment_at = not there.
ALTER TABLE posts ADD COLUMN comment_id TEXT;
ALTER TABLE posts ADD COLUMN comment_at TEXT;
ALTER TABLE posts ADD COLUMN comment_by TEXT;
