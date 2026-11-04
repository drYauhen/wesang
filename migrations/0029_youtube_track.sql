-- The song on YouTube: the id of its Art Track, the video YouTube makes from the
-- release DistroKid delivers (on the artist's "- Topic" channel, merged into the
-- Official Artist Channel; the same id plays on YouTube Music). Found by its title,
-- or pasted. A long video's description links to it ({song}).
ALTER TABLE items ADD COLUMN youtube_track TEXT;
