-- LU Business initial schema (see Business Plan section 09).
-- Money is stored as integer minor units (cents). Timestamps are ISO-8601 UTC text.

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,            -- institutional email, NEVER returned publicly
  role              TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  email_verified_at TEXT,
  student_status    TEXT NOT NULL DEFAULT 'unverified'
                    CHECK (student_status IN ('unverified', 'pending_review', 'approved', 'rejected')),
  created_at        TEXT NOT NULL
);

CREATE TABLE businesses (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL UNIQUE REFERENCES users(id),  -- one business per student in MVP
  name          TEXT NOT NULL,
  slug          TEXT NOT NULL UNIQUE,
  bio           TEXT NOT NULL DEFAULT '',
  contact_type  TEXT NOT NULL CHECK (contact_type IN ('email', 'website', 'instagram', 'other_link')),
  contact_value TEXT NOT NULL,                       -- https:// URL or email address the seller chose to make public
  status        TEXT NOT NULL DEFAULT 'pending_review'
                CHECK (status IN ('pending_review', 'published', 'suspended')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  enabled    INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE listings (
  id                  TEXT PRIMARY KEY,
  business_id         TEXT NOT NULL REFERENCES businesses(id),
  category_id         TEXT NOT NULL REFERENCES categories(id),
  type                TEXT NOT NULL CHECK (type IN ('product', 'service', 'digital', 'event')),
  title               TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
  description         TEXT NOT NULL DEFAULT '',
  price_mode          TEXT NOT NULL CHECK (price_mode IN ('fixed', 'starting_at', 'range', 'quote', 'free')),
  price_minor         INTEGER CHECK (price_minor IS NULL OR price_minor >= 0),
  price_max_minor     INTEGER CHECK (price_max_minor IS NULL OR price_max_minor >= 0),
  currency            TEXT NOT NULL DEFAULT 'USD',
  availability_status TEXT NOT NULL DEFAULT 'available'
                      CHECK (availability_status IN ('available', 'limited', 'sold_out', 'by_request')),
  fulfillment_notes   TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'pending_review', 'published', 'suspended', 'archived')),
  -- Event-only fields (FR-09)
  event_starts_at     TEXT,
  event_venue         TEXT,
  event_rsvp_url      TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  published_at        TEXT,
  -- Price shape must match the mode
  CHECK (
    (price_mode IN ('quote', 'free') AND price_minor IS NULL AND price_max_minor IS NULL) OR
    (price_mode IN ('fixed', 'starting_at') AND price_minor IS NOT NULL AND price_max_minor IS NULL) OR
    (price_mode = 'range' AND price_minor IS NOT NULL AND price_max_minor IS NOT NULL AND price_max_minor >= price_minor)
  ),
  CHECK (type = 'event' OR (event_starts_at IS NULL AND event_venue IS NULL AND event_rsvp_url IS NULL))
);

CREATE TABLE listing_images (
  id         TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,                   -- R2 key; binaries never stored in D1
  alt_text   TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE reports (
  id               TEXT PRIMARY KEY,
  listing_id       TEXT NOT NULL REFERENCES listings(id),
  reporter_contact TEXT,
  reason           TEXT NOT NULL CHECK (reason IN ('prohibited', 'misleading', 'scam', 'offensive', 'not_student', 'other')),
  details          TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at       TEXT NOT NULL,
  resolved_at      TEXT
);

CREATE TABLE contact_events (
  id                TEXT PRIMARY KEY,
  listing_id        TEXT NOT NULL REFERENCES listings(id),
  occurred_at       TEXT NOT NULL,
  anonymized_source TEXT                             -- e.g. 'listing_page'; no persistent visitor IDs
);

CREATE TABLE audit_logs (
  id            TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT NOT NULL,
  details       TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX idx_listings_public   ON listings (status, published_at DESC, id DESC);
CREATE INDEX idx_listings_category ON listings (category_id, status);
CREATE INDEX idx_listings_business ON listings (business_id, status);
CREATE INDEX idx_listing_images    ON listing_images (listing_id, sort_order);
CREATE INDEX idx_reports_status    ON reports (status, created_at);
CREATE INDEX idx_contact_events    ON contact_events (listing_id, occurred_at);
CREATE INDEX idx_audit_entity      ON audit_logs (entity_type, entity_id);
