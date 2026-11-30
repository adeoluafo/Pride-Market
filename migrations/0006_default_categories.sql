-- The marketplace's starting categories. These are real site data (not demo data), so every
-- environment gets them, including production. OR IGNORE keeps this safe to run on databases that
-- already have them (e.g. a local copy that was loaded from db/seed.sql).
INSERT OR IGNORE INTO categories (id, name, slug, enabled, sort_order) VALUES
  ('cat_beauty',   'Beauty',   'beauty',   1, 1),
  ('cat_fashion',  'Fashion',  'fashion',  1, 2),
  ('cat_food',     'Food',     'food',     1, 3),
  ('cat_services', 'Services', 'services', 1, 4),
  ('cat_digital',  'Digital',  'digital',  1, 5),
  ('cat_events',   'Events',   'events',   1, 6);
