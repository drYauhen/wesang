-- Hooks: optional additions to a song's title for the platforms (hooks.ts in @wesang/shared).
-- items.hooks: the song's list, [{ "kind", "text" }], the first is the default; NULL = none.
-- posts.hook: the post's choice — a kind, 'none', or NULL = the song's first hook.
ALTER TABLE items ADD COLUMN hooks TEXT CHECK (hooks IS NULL OR json_valid(hooks));
ALTER TABLE posts ADD COLUMN hook TEXT;
