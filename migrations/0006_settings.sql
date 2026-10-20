-- Site settings as key → JSON value. Defaults live in code (@wesang/shared
-- DEFAULT_SETTINGS), so a missing row means "default" and new settings need no migration.
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value))
);
