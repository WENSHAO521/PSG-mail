// Group addresses: one address, every member gets the mail.
import { env } from 'cloudflare:test';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { setupFullSchema, makeCtx } from './helpers/full-schema';
import { email as receiveMail } from '../src/email/email';
import emailService from '../src/service/email-service';
import settingService from '../src/service/setting-service';
import roleService from '../src/service/role-service';
import accountService from '../src/service/account-service';
import mailGroupService, { ALLOW } from '../src/service/mail-group-service';

const PEOPLE = [[9101, 9111, 'ann@example.com'], [9102, 9112, 'Bo@example.com'], [9103, 9113, 'cy@example.com']];
const GROUP = 'editors@example.com';
const ctx = () => ({ ...makeCtx(), env: { ...env, domain: ['example.com'] } });

const inboxOf = async accountId => (await env.db.prepare('SELECT * FROM email WHERE account_id = ? AND type = 0').bind(accountId).all()).results;

async function receive(from, { to = GROUP, subject = 'Hello' } = {}) {
	const raw = `From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\nMessage-ID: <${crypto.randomUUID()}@x.test>\r\n\r\nBody\r\n`;
	const setReject = vi.fn();
	const pending = [];
	await receiveMail({ from, to, raw: new Blob([raw]).stream(), setReject, forward: vi.fn() }, env, { waitUntil: p => pending.push(p) });
	await Promise.allSettled(pending);
	return setReject;
}

async function mockSending() {
	const real = await settingService.query(makeCtx());
	vi.spyOn(settingService, 'query').mockResolvedValue({ ...real, send: 0, noRecipient: 1, domainList: ['@example.com'], resendTokens: {} });
	vi.spyOn(roleService, 'selectById').mockResolvedValue({ sendType: 'count', sendCount: 0, availDomain: '' });
}

async function save(allow, extra = {}) {
	const [old] = await mailGroupService.byAddresses(ctx(), [GROUP]);
	return await mailGroupService.save(ctx(), { groupId: old?.groupId, email: GROUP, name: 'Editors', allow, members: PEOPLE.map(p => p[2]), ...extra });
}

beforeAll(async () => {
	await setupFullSchema();
	const role = await env.db.prepare('SELECT role_id FROM role LIMIT 1').first();
	await env.db.prepare(`UPDATE role SET ban_email = '', avail_domain = '' WHERE role_id = ?`).bind(role.role_id).run();
	for (const [uid, acc, mail] of PEOPLE) {
		await env.db.prepare('INSERT INTO user (user_id, email, password, salt, type) VALUES (?, ?, ?, ?, ?)').bind(uid, mail, 'x', 'x', role.role_id).run();
		await env.db.prepare('INSERT INTO account (account_id, email, user_id, name) VALUES (?, ?, ?, ?)').bind(acc, mail, uid, mail).run();
	}
});

afterEach(async () => {
	vi.restoreAllMocks();
	await env.db.prepare('DELETE FROM email').run();
});

describe('group settings', () => {
	it('keeps the mailbox spelling of members and refuses unknown ones', async () => {
		const group = await save(ALLOW.ANYONE, { members: ['ANN@example.com', 'bo@example.com', 'bo@example.com'] });
		expect(group.members.sort()).toEqual(['Bo@example.com', 'ann@example.com']);
		await expect(save(ALLOW.ANYONE, { members: ['nobody@example.com'] })).rejects.toThrow();
		await expect(save(ALLOW.ANYONE, { members: [] })).rejects.toThrow();
	});

	it('never shares an address with a mailbox', async () => {
		await expect(mailGroupService.save(ctx(), { email: 'ann@example.com', allow: 0, members: ['cy@example.com'] })).rejects.toThrow();
		// Mail to ann+team@ belongs to ann@.
		await expect(mailGroupService.save(ctx(), { email: 'ann+team@example.com', allow: 0, members: ['cy@example.com'] })).rejects.toThrow();
		await save(ALLOW.ANYONE);
		await expect(mailGroupService.assertFree(ctx(), 'Editors@Example.com')).rejects.toThrow();
		await expect(mailGroupService.assertFree(ctx(), 'free@example.com')).resolves.toBeUndefined();
	});
});

describe('mail from outside', () => {
	it('reaches every member once', async () => {
		await save(ALLOW.ANYONE);
		expect(await receive('author@out.test')).not.toHaveBeenCalled();
		for (const [, acc] of PEOPLE) {
			const mails = await inboxOf(acc);
			expect(mails).toHaveLength(1);
			expect(mails[0]).toMatchObject({ subject: 'Hello', send_email: 'author@out.test' });
			expect(mails[0].recipient).toContain(GROUP);
		}
	});

	it('is refused by a closed group, also with a forged member address', async () => {
		await save(ALLOW.MEMBERS);
		expect(await receive('author@out.test')).toHaveBeenCalled();
		expect(await receive('ann@example.com')).toHaveBeenCalled();
		await save(ALLOW.SITE);
		expect(await receive('ann@example.com')).toHaveBeenCalled();
		expect(await inboxOf(PEOPLE[2][1])).toHaveLength(0);
	});
});

describe('mail between mailboxes', () => {
	const send = (from, receiveEmail) => {
		const [uid, acc] = PEOPLE.find(p => p[2] === from);
		return emailService.send(makeCtx(), { accountId: acc, receiveEmail, subject: 'Minutes', text: 'x', content: '<p>x</p>' }, uid);
	};

	it('goes to the other members, and once to someone also named directly', async () => {
		await save(ALLOW.MEMBERS);
		await mockSending();
		const [sent] = await send('ann@example.com', [GROUP, 'cy@example.com']);
		expect(await inboxOf(PEOPLE[0][1])).toHaveLength(0);
		expect(await inboxOf(PEOPLE[1][1])).toHaveLength(1);
		expect(await inboxOf(PEOPLE[2][1])).toHaveLength(1);
		const row = await env.db.prepare('SELECT status FROM email WHERE email_id = ?').bind(sent.emailId).first();
		expect(row.status).toBe(2);
	});

	it('runs the site-wide forwarding once, not once per member', async () => {
		await save(ALLOW.MEMBERS);
		await mockSending();
		const dispatched = vi.spyOn(emailService, 'dispatchOnSite').mockResolvedValue();
		const forwarded = () => dispatched.mock.calls.filter(([, , , setting]) => setting.webhookStatus === 0).length;
		const setting = await settingService.query();
		settingService.query.mockResolvedValue({ ...setting, webhookStatus: 0 });
		await send('ann@example.com', [GROUP]);
		expect(dispatched).toHaveBeenCalledTimes(2);
		expect(forwarded()).toBe(1);
		dispatched.mockClear();
		await send('ann@example.com', [GROUP, 'cy@example.com']);
		expect(dispatched).toHaveBeenCalledTimes(2);
		expect(forwarded()).toBe(1);
	});

	it('is refused before sending when the sender may not write to the group', async () => {
		await save(ALLOW.MEMBERS, { members: ['Bo@example.com'] });
		await mockSending();
		await expect(send('ann@example.com', [GROUP])).rejects.toThrow();
		expect((await env.db.prepare('SELECT COUNT(*) n FROM email').first()).n).toBe(0);
	});
});
