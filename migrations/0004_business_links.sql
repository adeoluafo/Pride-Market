-- Extra storefront links (TikTok, booking page, Linktree, portfolio…), up to 5 per business.
-- The main contact method stays on businesses.contact_type / contact_value.
CREATE TABLE business_links (
  id          TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  url         TEXT NOT NULL,          -- validated https:// URL (re-validated whenever it's shown)
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_business_links ON business_links (business_id, sort_order);
