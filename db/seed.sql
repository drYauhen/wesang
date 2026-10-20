-- Test data for local development only: npm run db:seed:local
DELETE FROM items;

INSERT INTO items (id, kind, title, description, platform, url, published_at, tags, sort_order) VALUES
  ('00000000-0000-4000-8000-000000000001', 'profile', 'We Sang on YouTube', 'Music videos', 'youtube', 'https://www.youtube.com/', NULL, '[]', 0),
  ('00000000-0000-4000-8000-000000000002', 'profile', 'We Sang on TikTok', NULL, 'tiktok', 'https://www.tiktok.com/', NULL, '[]', 1),
  ('00000000-0000-4000-8000-000000000003', 'profile', 'We Sang on Suno', 'Songs', 'suno', 'https://suno.com/', NULL, '[]', 2),
  ('00000000-0000-4000-8000-000000000101', 'clip', 'Test clip one', 'First test clip', 'youtube', 'https://www.youtube.com/', '2026-09-01T00:00:00Z', '["test","disco"]', 0),
  ('00000000-0000-4000-8000-000000000102', 'clip', 'Test clip two', NULL, 'youtube', 'https://www.youtube.com/', '2026-09-15T00:00:00Z', '["test"]', 1),
  ('00000000-0000-4000-8000-000000000103', 'clip', 'Test clip three', NULL, 'tiktok', 'https://www.tiktok.com/', '2026-10-01T00:00:00Z', '[]', 2);
