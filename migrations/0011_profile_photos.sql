-- Profile pictures. The photo lives in the private R2 bucket at avatars/<avatar_id>; a new upload gets a new
-- id, so the URL changes and browsers never show an old cached picture. NULL = no photo (initial shown).
ALTER TABLE users ADD COLUMN avatar_id TEXT;
