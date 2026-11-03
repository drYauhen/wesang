-- The day the release was submitted to DistroKid (YYYY-MM-DD), from the song's package (release.submittedOn):
-- the start of the clock for "the release should be in the stores by now".
ALTER TABLE items ADD COLUMN release_submitted_on TEXT;
