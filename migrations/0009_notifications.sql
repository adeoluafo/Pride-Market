-- In-app notifications: shown under the header bell and as a banner when something new happens.
-- `data` is a small JSON object; the wording is built from `kind` + `data` (shared/notifications.ts).
-- `group_key` lets repeated events (e.g. several contact taps on one listing) collapse into one unread
-- notification with a `count`, instead of flooding the list.

CREATE TABLE notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  data       TEXT NOT NULL DEFAULT '{}',
  link       TEXT NOT NULL DEFAULT '/',
  group_key  TEXT,
  count      INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  read_at    TEXT
);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE INDEX idx_notifications_group ON notifications (user_id, group_key, read_at);
