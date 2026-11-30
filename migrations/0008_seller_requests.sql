-- Accounts are now required to browse, so every student signs up, not only sellers.
-- Selling becomes opt-in: only students who ask to sell (at sign-up or later) join the admin approval queue.
ALTER TABLE users ADD COLUMN seller_requested_at TEXT;

-- Everyone who signed up before this change signed up as a seller.
UPDATE users
SET seller_requested_at = COALESCE(email_verified_at, created_at)
WHERE student_status IN ('pending_review', 'approved', 'rejected');
