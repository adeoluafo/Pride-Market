-- Admin approval of student sellers (FR-10) and seller dashboard metrics (FR-05/FR-08).

-- Who reviewed the student's status, when, and an optional note shown to the student.
ALTER TABLE users ADD COLUMN reviewed_at TEXT;
ALTER TABLE users ADD COLUMN reviewed_by TEXT REFERENCES users(id);
ALTER TABLE users ADD COLUMN review_note TEXT;

-- Simple listing-detail view counter shown on the seller dashboard (not unique visitors).
ALTER TABLE listings ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX idx_users_student_status ON users (student_status, created_at);
