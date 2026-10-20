-- Test data for local development only: npm run db:seed:local
DELETE FROM item_links;
DELETE FROM items;

INSERT INTO items (id, kind, title, description, published_at, tags, sort_order) VALUES
  ('00000000-0000-4000-8000-000000000001', 'profile', 'We Sang on YouTube', 'Music videos', NULL, '[]', 0),
  ('00000000-0000-4000-8000-000000000002', 'profile', 'We Sang on TikTok', NULL, NULL, '[]', 1),
  ('00000000-0000-4000-8000-000000000003', 'profile', 'We Sang on Suno', 'Songs', NULL, '[]', 2),
  ('00000000-0000-4000-8000-000000000101', 'clip', 'Test clip one', 'On every platform', '2026-09-01T00:00:00Z', '["test","disco"]', 0),
  ('00000000-0000-4000-8000-000000000102', 'clip', 'Test clip two', 'No YouTube: TikTok becomes the default', '2026-09-15T00:00:00Z', '["test"]', 1),
  ('00000000-0000-4000-8000-000000000103', 'clip', 'Test clip three', 'Per-item override: Suno first', '2026-10-01T00:00:00Z', '[]', 2);

INSERT INTO item_links (id, item_id, platform, url, sort_order) VALUES
  ('l-001', '00000000-0000-4000-8000-000000000001', 'youtube', 'https://www.youtube.com/', NULL),
  ('l-002', '00000000-0000-4000-8000-000000000002', 'tiktok', 'https://www.tiktok.com/', NULL),
  ('l-003', '00000000-0000-4000-8000-000000000003', 'suno', 'https://suno.com/', NULL),
  ('l-101', '00000000-0000-4000-8000-000000000101', 'youtube', 'https://www.youtube.com/', NULL),
  ('l-102', '00000000-0000-4000-8000-000000000101', 'tiktok', 'https://www.tiktok.com/', NULL),
  ('l-103', '00000000-0000-4000-8000-000000000101', 'suno', 'https://suno.com/', NULL),
  ('l-201', '00000000-0000-4000-8000-000000000102', 'tiktok', 'https://www.tiktok.com/', NULL),
  ('l-202', '00000000-0000-4000-8000-000000000102', 'suno', 'https://suno.com/', NULL),
  ('l-301', '00000000-0000-4000-8000-000000000103', 'youtube', 'https://www.youtube.com/', NULL),
  ('l-302', '00000000-0000-4000-8000-000000000103', 'suno', 'https://suno.com/', 0);
