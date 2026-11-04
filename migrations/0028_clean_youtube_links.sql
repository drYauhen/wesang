-- YouTube video links with a playlist, mix or time after the id (`watch?v=<id>&list=RD…`,
-- pasted from the address bar) become `watch?v=<id>`, as the app keeps them now
-- (cleanVideoLink in @wesang/shared). Found 2026-11-04: Promise Me the Moon's post and
-- its site link. The post's change goes into link_log (trigger).
UPDATE posts SET remote_url = 'https://www.youtube.com/watch?v=' || substr(remote_url, 33, 11)
WHERE remote_url LIKE 'https://www.youtube.com/watch?v=___________&%';

UPDATE item_links SET url = 'https://www.youtube.com/watch?v=' || substr(url, 33, 11)
WHERE url LIKE 'https://www.youtube.com/watch?v=___________&%';
