-- A song's audio release (DistroKid): ISRC (the recording) and UPC (the release),
-- and the last check of where it is live (JSON: stores with their small covers).
ALTER TABLE items ADD COLUMN isrc TEXT;
ALTER TABLE items ADD COLUMN upc TEXT;
ALTER TABLE items ADD COLUMN release_check TEXT CHECK (release_check IS NULL OR json_valid(release_check));
