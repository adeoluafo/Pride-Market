-- Accounts, email verification and sessions (FR-04).

ALTER TABLE users ADD COLUMN full_name TEXT NOT NULL DEFAULT '';
-- Format: pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>. NULL for seeded/demo users.
ALTER TABLE users ADD COLUMN password_hash TEXT;
ALTER TABLE users ADD COLUMN updated_at TEXT;

-- Session tokens live only in the user's HttpOnly cookie; we store their SHA-256 hash.
CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,                    -- sha256(token), hex
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions (user_id);
CREATE INDEX idx_sessions_expiry ON sessions (expires_at);

-- One-time 6-digit codes proving the user controls their university inbox.
CREATE TABLE email_verifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,                        -- sha256(code + user id), hex
  attempts    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  consumed_at TEXT
);
CREATE INDEX idx_email_verifications_user ON email_verifications (user_id, created_at);

-- Failed sign-in attempts for simple brute-force throttling. Keys are 'email:<addr>' or 'ip:<addr>'.
CREATE TABLE auth_failures (
  id         TEXT PRIMARY KEY,
  key        TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_auth_failures_key ON auth_failures (key, created_at);
