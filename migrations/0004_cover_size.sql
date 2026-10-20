-- Natural size of the cover image, so layouts can reserve space before it loads.
ALTER TABLE items ADD COLUMN cover_width INTEGER;
ALTER TABLE items ADD COLUMN cover_height INTEGER;
