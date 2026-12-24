// "Mark as unread" in the reader calls PUT /email/unread; it used to 404.
import { env } from 'cloudflare:test';
import { describe, it, expect, beforeAll } from 'vitest';
import emailService from '../src/service/email-service';
import { emailConst } from '../src/const/entity-const';

function makeCtx() {
	const store = new Map();
	return { env, get: k => store.get(k), set: (k, v) => store.set(k, v) };
}

beforeAll(async () => {
	await env.db.prepare(`CREATE TABLE IF NOT EXISTS email (
		email_id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
		subject TEXT, unread INTEGER DEFAULT 0 NOT NULL, is_del INTEGER DEFAULT 0 NOT NULL)`).run();
	await env.db.prepare(`CREATE TABLE IF NOT EXISTS account_share (
		id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL, user_id INTEGER NOT NULL, create_time TEXT)`).run();
	for (const [id, user] of [[8001, 1], [8002, 2]]) {
		await env.db.prepare('INSERT INTO email (email_id, account_id, user_id, subject, unread) VALUES (?,?,?,?,?)')
			.bind(id, id, user, 's', emailConst.unread.READ).run();
	}
});

describe('email.unread', () => {
	it('marks the caller\'s own mail unread and leaves other users\' mail alone', async () => {
		await emailService.unread(makeCtx(), { emailIds: [8001, 8002] }, 1);
		const mine = await env.db.prepare('SELECT unread FROM email WHERE email_id = 8001').first();
		const theirs = await env.db.prepare('SELECT unread FROM email WHERE email_id = 8002').first();
		expect(mine.unread).toBe(emailConst.unread.UNREAD);
		expect(theirs.unread).toBe(emailConst.unread.READ);
	});

	it('read() still marks mail read', async () => {
		await emailService.read(makeCtx(), { emailIds: [8001] }, 1);
		const mine = await env.db.prepare('SELECT unread FROM email WHERE email_id = 8001').first();
		expect(mine.unread).toBe(emailConst.unread.READ);
	});

	it('read() clears the bell notifications of those mails only, for that user only', async () => {
		await env.db.prepare(`CREATE TABLE IF NOT EXISTS notification_event (
			id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, account_id INTEGER NOT NULL DEFAULT 0,
			email_id INTEGER NOT NULL DEFAULT 0, event_type TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
			body TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL DEFAULT '{}', read_at TEXT,
			created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run();
		for (const [id, user, emailId] of [[1, 1, 8001], [2, 1, 9999], [3, 2, 8001]]) {
			await env.db.prepare(`INSERT INTO notification_event (id, user_id, email_id, event_type) VALUES (?,?,?,'new_mail')`)
				.bind(id, user, emailId).run();
		}
		await emailService.read(makeCtx(), { emailIds: [8001] }, 1);
		const rows = await env.db.prepare('SELECT id, read_at FROM notification_event ORDER BY id').all();
		const readById = Object.fromEntries(rows.results.map(r => [r.id, !!r.read_at]));
		expect(readById).toEqual({ 1: true, 2: false, 3: false });
	});
});
