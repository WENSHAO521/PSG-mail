-- "Remind me if nobody replies": a sent mail and when to check it (epoch ms).
-- The cron looks for a reply at that moment; without one the row turns to
-- state 1 (reminded) and the sender gets a notification.
-- Rollback: DROP TABLE psg_followup;
CREATE TABLE IF NOT EXISTS psg_followup (
  email_id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  due INTEGER NOT NULL,
  state INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_psg_followup_due ON psg_followup (state, due);
