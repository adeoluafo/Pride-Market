-- DEMO DATA for local development and usability testing only.
-- All businesses, people and contact details below are fictional (example.com).
-- Re-runnable: clears existing rows first.

DELETE FROM contact_events;
DELETE FROM reports;
DELETE FROM listing_images;
DELETE FROM listings;
DELETE FROM businesses;
DELETE FROM categories;
DELETE FROM audit_logs;
DELETE FROM users;

INSERT INTO categories (id, name, slug, enabled, sort_order) VALUES
  ('cat_beauty',   'Beauty',   'beauty',   1, 1),
  ('cat_fashion',  'Fashion',  'fashion',  1, 2),
  ('cat_food',     'Food',     'food',     1, 3),
  ('cat_services', 'Services', 'services', 1, 4),
  ('cat_digital',  'Digital',  'digital',  1, 5),
  ('cat_events',   'Events',   'events',   1, 6);

INSERT INTO users (id, email, role, email_verified_at, student_status, created_at) VALUES
  ('usr_admin', 'admin@example.edu',   'admin',   '2026-09-01T12:00:00Z', 'approved', '2026-09-01T12:00:00Z'),
  ('usr_001',   'seller1@example.edu', 'student', '2026-09-02T12:00:00Z', 'approved', '2026-09-02T12:00:00Z'),
  ('usr_002',   'seller2@example.edu', 'student', '2026-09-03T12:00:00Z', 'approved', '2026-09-03T12:00:00Z'),
  ('usr_003',   'seller3@example.edu', 'student', '2026-09-04T12:00:00Z', 'approved', '2026-09-04T12:00:00Z'),
  ('usr_004',   'seller4@example.edu', 'student', '2026-09-05T12:00:00Z', 'approved', '2026-09-05T12:00:00Z'),
  ('usr_005',   'seller5@example.edu', 'student', '2026-09-06T12:00:00Z', 'approved', '2026-09-06T12:00:00Z'),
  ('usr_006',   'seller6@example.edu', 'student', '2026-09-07T12:00:00Z', 'pending_review', '2026-09-07T12:00:00Z');

INSERT INTO businesses (id, owner_id, name, slug, bio, contact_type, contact_value, status, created_at, updated_at) VALUES
  ('biz_001', 'usr_001', 'Crown & Coil Studio', 'crown-and-coil-studio',
   'Protective styles, knotless braids and twists done in a clean, comfortable space near campus. Book a week ahead during homecoming season.',
   'instagram', 'https://instagram.com/example_crownandcoil', 'published', '2026-09-02T12:00:00Z', '2026-09-02T12:00:00Z'),
  ('biz_002', 'usr_002', 'Threadline Apparel', 'threadline-apparel',
   'Custom screen-printed hoodies and tees for orgs, teams and friend groups. Small batches welcome.',
   'website', 'https://example.com/threadline', 'published', '2026-09-03T12:00:00Z', '2026-09-03T12:00:00Z'),
  ('biz_003', 'usr_003', 'Golden Hour Portraits', 'golden-hour-portraits',
   'Graduation, headshot and couples portraits. Edited gallery delivered within a week.',
   'email', 'goldenhour@example.com', 'published', '2026-09-04T12:00:00Z', '2026-09-04T12:00:00Z'),
  ('biz_004', 'usr_004', 'Late Night Plates', 'late-night-plates',
   'Weekend plates and baked goods, pickup only. Menu changes weekly; order by Thursday night.',
   'instagram', 'https://instagram.com/example_latenightplates', 'published', '2026-09-05T12:00:00Z', '2026-09-05T12:00:00Z'),
  ('biz_005', 'usr_005', 'Byte Tutoring Collective', 'byte-tutoring-collective',
   'Peer tutoring in intro CS, calculus and statistics, plus resume templates for tech internships.',
   'website', 'https://example.com/byte-tutoring', 'published', '2026-09-06T12:00:00Z', '2026-09-06T12:00:00Z'),
  -- Pending seller: must NOT appear publicly
  ('biz_006', 'usr_006', 'Unreviewed Shop', 'unreviewed-shop',
   'This business is awaiting review and should never be visible.',
   'website', 'https://example.com/unreviewed', 'pending_review', '2026-09-07T12:00:00Z', '2026-09-07T12:00:00Z');

INSERT INTO listings (id, business_id, category_id, type, title, description, price_mode, price_minor, price_max_minor,
  availability_status, fulfillment_notes, status, event_starts_at, event_venue, event_rsvp_url, created_at, updated_at, published_at) VALUES
  ('lst_001', 'biz_001', 'cat_beauty', 'service', 'Knotless braids',
   'Small, medium or large knotless braids. Hair included for medium and large. Price depends on length and size.',
   'starting_at', 4500, NULL, 'available', 'Appointments near campus. 50% deposit to hold your slot.',
   'published', NULL, NULL, NULL, '2026-09-10T12:00:00Z', '2026-09-10T12:00:00Z', '2026-09-10T12:00:00Z'),
  ('lst_002', 'biz_001', 'cat_beauty', 'service', 'Two-strand twists',
   'Natural hair two-strand twists, wash and blow-dry included.',
   'range', 3500, 6000, 'limited', 'Limited weekend slots.',
   'published', NULL, NULL, NULL, '2026-09-11T12:00:00Z', '2026-09-11T12:00:00Z', '2026-09-11T12:00:00Z'),
  ('lst_003', 'biz_002', 'cat_fashion', 'product', 'Custom embroidered hoodie',
   'Heavyweight hoodie with your org name or design. Sizes S–3XL. Send artwork or we can help design it.',
   'starting_at', 2500, NULL, 'available', 'Ready 7–10 days after order. Campus pickup.',
   'published', NULL, NULL, NULL, '2026-09-12T12:00:00Z', '2026-09-12T12:00:00Z', '2026-09-12T12:00:00Z'),
  ('lst_004', 'biz_002', 'cat_fashion', 'product', 'Org bulk tee order (12+)',
   'Screen-printed tees for clubs and teams. One or two colour designs.',
   'quote', NULL, NULL, 'by_request', 'Quote depends on quantity and colours.',
   'published', NULL, NULL, NULL, '2026-09-13T12:00:00Z', '2026-09-13T12:00:00Z', '2026-09-13T12:00:00Z'),
  ('lst_005', 'biz_003', 'cat_services', 'service', 'Graduation portrait session',
   '45-minute session at a campus location of your choice. 15 edited photos.',
   'fixed', 6000, NULL, 'available', 'Gallery delivered within 7 days.',
   'published', NULL, NULL, NULL, '2026-09-14T12:00:00Z', '2026-09-14T12:00:00Z', '2026-09-14T12:00:00Z'),
  ('lst_006', 'biz_003', 'cat_services', 'service', 'Professional headshots',
   'Quick 20-minute headshot session for LinkedIn and internship applications. 3 edited photos.',
   'fixed', 2500, NULL, 'available', '',
   'published', NULL, NULL, NULL, '2026-09-15T12:00:00Z', '2026-09-15T12:00:00Z', '2026-09-15T12:00:00Z'),
  ('lst_007', 'biz_004', 'cat_food', 'product', 'Weekend wing plate',
   'Six wings, fries and a drink. Flavors rotate weekly.',
   'fixed', 1200, NULL, 'limited', 'Pickup only, Saturday 6–9pm. Order by Thursday.',
   'published', NULL, NULL, NULL, '2026-09-16T12:00:00Z', '2026-09-16T12:00:00Z', '2026-09-16T12:00:00Z'),
  ('lst_008', 'biz_004', 'cat_food', 'product', 'Banana pudding cups',
   'Homemade banana pudding, single cup or box of four.',
   'range', 500, 1800, 'sold_out', 'Restocks Friday.',
   'published', NULL, NULL, NULL, '2026-09-17T12:00:00Z', '2026-09-17T12:00:00Z', '2026-09-17T12:00:00Z'),
  ('lst_009', 'biz_005', 'cat_services', 'service', 'Intro CS tutoring (1 hour)',
   'One-on-one help with Python, Java and data structures homework concepts. No doing assignments for you.',
   'fixed', 2000, NULL, 'available', 'Library study rooms or online.',
   'published', NULL, NULL, NULL, '2026-09-18T12:00:00Z', '2026-09-18T12:00:00Z', '2026-09-18T12:00:00Z'),
  ('lst_010', 'biz_005', 'cat_digital', 'digital', 'Tech internship resume template',
   'Editable one-page resume template with a short guide on writing project bullets.',
   'fixed', 800, NULL, 'available', 'Delivered by email as a document link.',
   'published', NULL, NULL, NULL, '2026-09-19T12:00:00Z', '2026-09-19T12:00:00Z', '2026-09-19T12:00:00Z'),
  ('lst_011', 'biz_005', 'cat_events', 'event', 'Free hackathon prep workshop',
   'Two-hour workshop on forming a team, scoping a project and demoing. Bring a laptop.',
   'free', NULL, NULL, 'available', '',
   'published', '2026-12-05T23:00:00Z', 'Student center, room TBD', 'https://example.com/rsvp/hackathon-prep',
   '2026-09-20T12:00:00Z', '2026-09-20T12:00:00Z', '2026-09-20T12:00:00Z'),
  ('lst_012', 'biz_002', 'cat_events', 'event', 'Holiday pop-up market',
   'Student vendors selling apparel, art and treats. Threadline will have hoodies on site.',
   'free', NULL, NULL, 'available', 'Cash and card accepted by individual vendors.',
   'published', '2026-12-12T20:00:00Z', 'Campus quad (weather permitting)', 'https://example.com/rsvp/popup',
   '2026-09-21T12:00:00Z', '2026-09-21T12:00:00Z', '2026-09-21T12:00:00Z'),
  -- Non-public states: must NOT appear publicly
  ('lst_013', 'biz_001', 'cat_beauty', 'service', 'Draft: loc retwist',
   'Still drafting this listing.', 'quote', NULL, NULL, 'by_request', '',
   'draft', NULL, NULL, NULL, '2026-09-22T12:00:00Z', '2026-09-22T12:00:00Z', NULL),
  ('lst_014', 'biz_004', 'cat_food', 'product', 'Suspended listing',
   'Suspended by moderation.', 'fixed', 1000, NULL, 'available', '',
   'suspended', NULL, NULL, NULL, '2026-09-23T12:00:00Z', '2026-09-23T12:00:00Z', '2026-09-23T12:00:00Z'),
  ('lst_015', 'biz_006', 'cat_fashion', 'product', 'Listing from unapproved business',
   'Published listing but the business is pending review.', 'fixed', 1000, NULL, 'available', '',
   'published', NULL, NULL, NULL, '2026-09-24T12:00:00Z', '2026-09-24T12:00:00Z', '2026-09-24T12:00:00Z');
