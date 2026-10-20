-- Hover preview for clips: still frames (default, e.g. from YouTube) or an own short video
-- (overrides the frames). R2 keys under items/<id>/.
ALTER TABLE items ADD COLUMN frame_keys TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(frame_keys) AND json_type(frame_keys) = 'array');
ALTER TABLE items ADD COLUMN preview_video_key TEXT;
