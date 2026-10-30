-- A post remembers its video as one of the song's videos (song_videos.file_id): the Drive id
-- survives a rename, the name does not. video_name stays as the file's name when it was chosen.
-- Posts whose name matches one of their song's videos get its id.

ALTER TABLE posts ADD COLUMN video_file_id TEXT;

UPDATE posts SET video_file_id = (
  SELECT sv.file_id FROM song_videos sv
  WHERE sv.item_id = posts.item_id
    AND (CASE WHEN sv.path = '' THEN sv.name ELSE sv.path || '/' || sv.name END) = posts.video_name
)
WHERE video_name IS NOT NULL;
