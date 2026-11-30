-- Password reset reuses the one-time code table. `purpose` keeps reset codes separate from
-- email-verification codes, so requesting one never cancels the other.
ALTER TABLE email_verifications ADD COLUMN purpose TEXT NOT NULL DEFAULT 'verify'
  CHECK (purpose IN ('verify', 'reset'));

CREATE INDEX idx_email_verifications_purpose ON email_verifications (user_id, purpose, created_at);
