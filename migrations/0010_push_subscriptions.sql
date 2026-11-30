-- Phone/browser push notifications. One row per device a signed-in student turned notifications on for.
-- The push carries no content: the device's service worker fetches the newest notification itself
-- (signed in, over HTTPS), so nothing private passes through Apple's or Google's push servers.

CREATE TABLE push_subscriptions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL DEFAULT '',
  auth       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_push_user ON push_subscriptions (user_id);
