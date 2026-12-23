-- What a received mail asks the reader to do besides reading it: unsubscribe
-- (List-Unsubscribe), a requested read receipt, a calendar invitation. One row
-- per mail that has any of them; most mail has none.
--   receipt_state: 0 not answered, 1 receipt sent, 2 declined
--   invite_reply:  '' / ACCEPTED / TENTATIVE / DECLINED
-- Rollback: DROP TABLE psg_mail_extra;
CREATE TABLE IF NOT EXISTS psg_mail_extra (
  email_id INTEGER PRIMARY KEY,
  unsub TEXT NOT NULL DEFAULT '',
  unsub_one_click INTEGER NOT NULL DEFAULT 0,
  unsub_at INTEGER NOT NULL DEFAULT 0,
  receipt_to TEXT NOT NULL DEFAULT '',
  receipt_state INTEGER NOT NULL DEFAULT 0,
  ics TEXT NOT NULL DEFAULT '',
  invite_reply TEXT NOT NULL DEFAULT ''
);
