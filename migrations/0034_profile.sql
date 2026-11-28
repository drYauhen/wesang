-- A folder's profile (packages/shared/src/profiles/profiles.json): what the folder is; NULL = the registry's default.
ALTER TABLE items ADD COLUMN profile TEXT;
