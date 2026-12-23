-- Two-step sign-in with an authenticator app (TOTP, RFC 6238).
--   secret:    base32, encrypted when credential_master_key is set
--   enabled:   0 while the user is still confirming the first code
--   last_step: the last accepted 30-second step, so a code works only once
--   backup:    JSON list of SHA-256 hashes of the unused backup codes
-- Rollback: DROP TABLE psg_two_factor;  (everyone signs in with the password only)
CREATE TABLE IF NOT EXISTS psg_two_factor (
  user_id INTEGER PRIMARY KEY,
  secret TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  last_step INTEGER NOT NULL DEFAULT 0,
  backup TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
