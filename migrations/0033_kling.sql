-- Kling as a link platform (shorts posted on Kling, a post per clip): its row in platforms, last in the order.
INSERT OR IGNORE INTO platforms (id, label, sort_order)
  SELECT 'kling', 'Kling', COALESCE(MAX(sort_order), 0) + 1 FROM platforms;
