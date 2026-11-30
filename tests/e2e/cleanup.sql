-- Remove accounts created by automated testing (local DB only). The user's own account is untouched.
-- Test users: new.seller@, test.student@, ui.test.*, ui.test2.*, e2e.* (all @example.edu)

DELETE FROM push_subscriptions WHERE user_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM contact_events WHERE listing_id IN (
  SELECT l.id FROM listings l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
  WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM reports WHERE listing_id IN (
  SELECT l.id FROM listings l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
  WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM audit_logs WHERE
  actor_user_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu')
  OR entity_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu')
  OR entity_id IN (SELECT l.id FROM listings l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
    WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
-- Reviews written BY test users, and reviews ON test storefronts (their reports go first).
DELETE FROM review_reports WHERE review_id IN (SELECT r.id FROM reviews r
  WHERE r.author_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu')
     OR r.business_id IN (SELECT b.id FROM businesses b JOIN users u ON u.id = b.owner_id WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu'));
DELETE FROM reviews
  WHERE author_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu')
     OR business_id IN (SELECT b.id FROM businesses b JOIN users u ON u.id = b.owner_id WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM auth_failures WHERE key LIKE 'review:%' OR key LIKE 'review-report-ip:%';
DELETE FROM listing_images WHERE listing_id IN (
  SELECT l.id FROM listings l JOIN businesses b ON b.id = l.business_id JOIN users u ON u.id = b.owner_id
  WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM listings WHERE business_id IN (
  SELECT b.id FROM businesses b JOIN users u ON u.id = b.owner_id
  WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM business_links WHERE business_id IN (SELECT b.id FROM businesses b JOIN users u ON u.id = b.owner_id WHERE u.email IN ('new.seller@example.edu','test.student@example.edu') OR u.email LIKE 'ui.test%@example.edu' OR u.email LIKE 'e2e.%@example.edu');
DELETE FROM businesses WHERE owner_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM email_verifications WHERE user_id IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM auth_failures WHERE key LIKE 'email:%@example.edu';
UPDATE users SET reviewed_by = NULL WHERE reviewed_by IN (SELECT id FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu');
DELETE FROM users WHERE email IN ('new.seller@example.edu','test.student@example.edu') OR email LIKE 'ui.test%@example.edu' OR email LIKE 'e2e.%@example.edu';

