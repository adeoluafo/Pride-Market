-- Seller ratings and reviews.
-- Any signed-in student with a verified university email can rate a storefront (1-5 stars) with an
-- optional comment: one review per person per storefront, editable. Sellers can't review themselves,
-- but can post one public reply per review. Anyone can report a review; admins can hide it.

CREATE TABLE reviews (
  id          TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  author_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 1000),
  reply       TEXT CHECK (reply IS NULL OR length(reply) <= 1000),
  replied_at  TEXT,
  status      TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (business_id, author_id)
);
CREATE INDEX idx_reviews_business ON reviews (business_id, status, created_at DESC);

CREATE TABLE review_reports (
  id          TEXT PRIMARY KEY,
  review_id   TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL CHECK (reason IN ('fake', 'offensive', 'personal_info', 'spam', 'other')),
  details     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at  TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX idx_review_reports_status ON review_reports (status, created_at);
