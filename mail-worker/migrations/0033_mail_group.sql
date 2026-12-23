-- Group addresses: mail to `email` is delivered to every member's mailbox.
-- members is a JSON list of mailbox addresses on this site. allow says who may
-- write to it: 0 anyone, 1 anyone on this site, 2 members only.
-- Rollback: DROP TABLE psg_mail_group;
CREATE TABLE IF NOT EXISTS psg_mail_group (
  group_id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  allow INTEGER NOT NULL DEFAULT 0,
  members TEXT NOT NULL DEFAULT '[]',
  create_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
