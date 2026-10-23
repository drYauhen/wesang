-- Which platform account a connection is, and which account a post went out from
-- (YouTube channel id, Instagram user id, TikTok open_id). A post whose account
-- differs from the connected one is flagged; older rows fill in on their first check.
ALTER TABLE connections ADD COLUMN account_id TEXT;
ALTER TABLE posts ADD COLUMN account_id TEXT;
