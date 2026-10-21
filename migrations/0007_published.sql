-- Hidden items stay in the admin but are not shown on the site.
-- Existing items stay visible.
ALTER TABLE items ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0, 1));
CREATE INDEX items_published ON items (is_published, kind, sort_order);
