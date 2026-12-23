// The 2026-12 features: two-step sign-in, unsubscribe, block sender, calendar
// invitations, read receipts and follow-up reminders.
import { env } from 'cloudflare:test';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { setupFullSchema, makeCtx } from './helpers/full-schema';
import emailService from '../src/service/email-service';
import settingService from '../src/service/setting-service';
import permService from '../src/service/perm-service';
import roleService from '../src/service/role-service';
import publicService from '../src/service/public-service';
import loginService from '../src/service/login-service';
import twoFactorService from '../src/service/two-factor-service';
import mailExtraService, { extractExtras, parseUnsubscribe } from '../src/service/mail-extra-service';
import mailRuleService, { ruleMatches } from '../src/service/mail-rule-service';
import followupService from '../src/service/followup-service';
import cryptoUtils from '../src/utils/crypto-utils';
import jwtUtils from '../src/utils/jwt-utils';
import { base32Encode, base32Decode, totpAt, matchTotp } from '../src/utils/totp';
import { parseInvite, buildInviteReply } from '../src/utils/ics';

const USER = 8801, ACC = 8811, MATE = 8802, MATE_ACC = 8812;
const DAY = 86_400_000;

function loginCtx() {
	const store = new Map();
	return { env: { ...env, jwt_secret: 'test-secret' }, get: k => store.get(k), set: (k, v) => store.set(k, v),
		req: { header: () => '198.51.100.9' } };
}

async function addMail(fields = {}) {
	const f = { account_id: ACC, user_id: USER, type: 0, is_del: 0, subject: 's', send_email: 'x@out.test', to_email: 'me@psg.test',
		message_id: '', in_reply_to: '', relation: '', recipient: '[]', ...fields };
	const cols = Object.keys(f);
	const row = await env.db.prepare(`INSERT INTO email (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) RETURNING email_id`)
		.bind(...Object.values(f)).first();
	return row.email_id;
}

async function mockSending() {
	const real = await settingService.query(makeCtx());
	vi.spyOn(settingService, 'query').mockResolvedValue({ ...real, send: 0, domainList: ['@psg.test'], resendTokens: { 'psg.test': 're_test' } });
	vi.spyOn(roleService, 'selectById').mockResolvedValue({ sendType: 'count', sendCount: 0, availDomain: '' });
	return vi.spyOn(emailService, 'sendByResend').mockResolvedValue({ data: { id: 'r1' } });
}

beforeAll(async () => {
	await setupFullSchema();
	const role = await env.db.prepare('SELECT role_id FROM role LIMIT 1').first();
	await env.db.prepare(`UPDATE role SET ban_email = '', avail_domain = '' WHERE role_id = ?`).bind(role.role_id).run();
	const { salt, hash } = await cryptoUtils.hashPassword('correct horse');
	for (const [uid, acc, mail] of [[USER, ACC, 'me@psg.test'], [MATE, MATE_ACC, 'mate@psg.test']]) {
		await env.db.prepare('INSERT INTO user (user_id, email, password, salt, type) VALUES (?, ?, ?, ?, ?)').bind(uid, mail, hash, salt, role.role_id).run();
		await env.db.prepare('INSERT INTO account (account_id, email, user_id, name) VALUES (?, ?, ?, ?)').bind(acc, mail, uid, mail).run();
	}
});

afterEach(() => vi.restoreAllMocks());

describe('TOTP', () => {
	const secret = base32Encode(new TextEncoder().encode('12345678901234567890'));

	it('matches the RFC 6238 vectors', async () => {
		expect(new TextDecoder().decode(base32Decode(secret))).toBe('12345678901234567890');
		for (const [time, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']]) {
			expect(await totpAt(secret, Math.floor(time / 30))).toBe(code);
		}
	});

	it('allows one step of drift and never the same step twice', async () => {
		const now = 1_700_000_000_000;
		const step = Math.floor(now / 30000);
		expect(await matchTotp(secret, await totpAt(secret, step - 1), 0, now)).toBe(step - 1);
		expect(await matchTotp(secret, await totpAt(secret, step - 2), 0, now)).toBe(null);
		expect(await matchTotp(secret, await totpAt(secret, step), step, now)).toBe(null);
	});
});

describe('two-step sign-in', () => {
	const credentials = { email: 'me@psg.test', password: 'correct horse' };
	const step = () => Math.floor(Date.now() / 30000);

	it('asks for a code once enabled, and accepts each code and backup code once', async () => {
		const c = loginCtx();
		expect((await loginService.login(c, credentials)).token).toBeTruthy();

		const { secret, uri } = await twoFactorService.setup(c, USER, 'me@psg.test');
		expect(uri).toContain('otpauth://totp/PSG%20Mail%3Ame%40psg.test?secret=' + secret);
		// Not on until a first code is confirmed.
		expect((await loginService.login(c, credentials)).token).toBeTruthy();
		await expect(twoFactorService.enable(c, USER, 'abcdef')).rejects.toThrow();
		const { backupCodes } = await twoFactorService.enable(c, USER, await totpAt(secret, step()));
		expect(backupCodes).toHaveLength(10);

		const first = await loginService.login(c, credentials);
		expect(first.token).toBeUndefined();
		expect(first.twoFactor).toBe(true);

		// The code that enabled it can't be replayed; the next one works, once.
		await expect(loginService.loginTwoFactor(c, { ticket: first.ticket, code: await totpAt(secret, step()) })).rejects.toThrow();
		const next = await totpAt(secret, step() + 1);
		expect((await loginService.loginTwoFactor(c, { ticket: first.ticket, code: next })).token).toBeTruthy();
		await expect(loginService.loginTwoFactor(c, { ticket: first.ticket, code: next })).rejects.toThrow();

		const backup = backupCodes[0].toUpperCase();
		expect((await loginService.loginTwoFactor(c, { ticket: first.ticket, code: backup })).token).toBeTruthy();
		await expect(loginService.loginTwoFactor(c, { ticket: first.ticket, code: backup })).rejects.toThrow();
		expect(await twoFactorService.status(c, USER)).toEqual({ enabled: true, backupLeft: 9 });

		// The ticket is not a session, and a session token is not a ticket.
		const payload = await jwtUtils.verifyToken(c, first.ticket);
		expect(payload.token).toBeUndefined();
		const session = await jwtUtils.generateToken(c, { userId: USER, token: 'x' });
		await expect(loginService.loginTwoFactor(c, { ticket: session, code: backupCodes[1] })).rejects.toThrow();

		// Changing the password from the sign-in page needs a code too.
		await expect(loginService.changePassword(c, { email: 'me@psg.test', currentPassword: 'correct horse', newPassword: 'another one 1' }))
			.rejects.toMatchObject({ code: 428 });

		// A second setup can't replace a secret that is in use.
		await expect(twoFactorService.setup(c, USER, 'me@psg.test')).rejects.toThrow();
		await twoFactorService.disable(c, USER, backupCodes[2]);
		expect((await loginService.login(c, credentials)).token).toBeTruthy();
	});

	it('stops guessing after ten wrong codes', async () => {
		const c = loginCtx();
		const { secret } = await twoFactorService.setup(c, MATE, 'mate@psg.test');
		const { backupCodes } = await twoFactorService.enable(c, MATE, await totpAt(secret, step()));
		for (let i = 0; i < 10; i++) await expect(twoFactorService.verify(c, MATE, 'zzzzz-zzzzz')).rejects.toMatchObject({ code: 400 });
		await expect(twoFactorService.verify(c, MATE, backupCodes[0])).rejects.toMatchObject({ code: 429 });
		await twoFactorService.reset(c, MATE);
		expect(await twoFactorService.isEnabled(c, MATE)).toBe(false);
	});

	it('does not wave a sign-in through when the database fails', async () => {
		const failing = message => ({ env: { db: { prepare: () => ({ bind: () => ({ first: async () => { throw new Error(message); } }) }) } } });
		await expect(twoFactorService.isEnabled(failing('D1_ERROR: overloaded'), 1)).rejects.toThrow();
		expect(await twoFactorService.isEnabled(failing('D1_ERROR: no such table: psg_two_factor'), 1)).toBe(false);
	});
});

describe('unsubscribe', () => {
	const header = value => [{ key: 'list-unsubscribe', value }];

	it('keeps only links it could act on', () => {
		expect(parseUnsubscribe('<mailto:u@n.test?subject=stop>, <https://n.test/u?x=1>')).toEqual({ url: 'https://n.test/u?x=1', mailto: 'mailto:u@n.test?subject=stop' });
		expect(parseUnsubscribe('<https://127.0.0.1/u>, <javascript:alert(1)>')).toEqual({ url: '', mailto: '' });
	});

	it('posts a one-click request and remembers it', async () => {
		const id = await addMail();
		await mailExtraService.save(makeCtx(), id, extractExtras({
			headers: [...header('<https://n.test/u>'), { key: 'list-unsubscribe-post', value: 'List-Unsubscribe=One-Click' }],
		}));
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 202 }));
		expect((await mailExtraService.context(makeCtx(), id, USER)).unsubscribe).toEqual({ kind: 'one-click', done: false });
		expect(await mailExtraService.unsubscribe(makeCtx(), { emailId: id }, USER)).toEqual({ done: true });
		expect(fetchMock).toHaveBeenCalledWith('https://n.test/u', expect.objectContaining({ method: 'POST', body: 'List-Unsubscribe=One-Click', redirect: 'manual' }));
		expect((await mailExtraService.context(makeCtx(), id, USER)).unsubscribe.done).toBe(true);
		await expect(mailExtraService.unsubscribe(makeCtx(), { emailId: id }, MATE)).rejects.toThrow();
	});

	it('hands the page over when one-click fails or is not offered', async () => {
		const id = await addMail();
		await mailExtraService.save(makeCtx(), id, extractExtras({
			headers: [...header('<https://n.test/u>'), { key: 'list-unsubscribe-post', value: 'List-Unsubscribe=One-Click' }],
		}));
		vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
		expect(await mailExtraService.unsubscribe(makeCtx(), { emailId: id }, USER)).toEqual({ done: false, url: 'https://n.test/u' });
		const plain = await addMail();
		await mailExtraService.save(makeCtx(), plain, extractExtras({ headers: header('<https://n.test/p>') }));
		expect(await mailExtraService.unsubscribe(makeCtx(), { emailId: plain }, USER)).toEqual({ done: false, url: 'https://n.test/p' });
	});

	it('sends the mail a mailto link asks for', async () => {
		const id = await addMail();
		await mailExtraService.save(makeCtx(), id, extractExtras({ headers: header('<mailto:leave@n.test?subject=leave%20list>') }));
		const resend = await mockSending();
		expect(await mailExtraService.unsubscribe(makeCtx(), { emailId: id }, USER)).toEqual({ done: true });
		expect(resend.mock.calls[0][1]).toMatchObject({ receiveEmail: ['leave@n.test'], subject: 'leave list', accountEmail: 'me@psg.test' });
	});
});

describe('block sender', () => {
	it('matches the exact address only and sends later mail to Spam', async () => {
		const rule = { conditionType: 'address', conditionValue: 'ann@x.test' };
		expect(ruleMatches(rule, { sendEmail: 'Ann@X.test' })).toBe(true);
		expect(ruleMatches(rule, { sendEmail: 'joann@x.test' })).toBe(false);

		const c = makeCtx();
		const first = await mailRuleService.block(c, USER, 'Ann@x.test');
		expect((await mailRuleService.block(c, USER, 'ann@x.test')).id).toBe(first.id);
		const id = await addMail({ send_email: 'ann@x.test' });
		expect(await mailRuleService.applyIncoming(c, USER, { emailId: id, sendEmail: 'ann@x.test' })).toEqual({ silent: true });
		expect((await env.db.prepare('SELECT is_spam FROM email WHERE email_id = ?').bind(id).first()).is_spam).toBe(1);
		expect((await mailExtraService.context(makeCtx(), id, USER)).blockedRuleId).toBe(first.id);
		await expect(mailRuleService.block(c, USER, 'not an address')).rejects.toThrow();
	});
});

const INVITE = [
	'BEGIN:VCALENDAR', 'METHOD:REQUEST', 'VERSION:2.0',
	'BEGIN:VTIMEZONE', 'TZID:China Standard Time', 'BEGIN:STANDARD', 'DTSTART:16010101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'END:STANDARD', 'END:VTIMEZONE',
	'BEGIN:VEVENT', 'UID:abc-1', 'SEQUENCE:2', 'DTSTART;TZID=China Standard Time:20270105T093000', 'DTEND;TZID=China Standard Time:20270105T103000',
	'SUMMARY:編輯部會議\\, 第一季選題討論以及審稿進度的檢查和下一期刊物的安排', 'LOCATION:Room 3', 'ORGANIZER;CN="Chen, Editor":mailto:chair@out.test',
	'ATTENDEE;PARTSTAT=NEEDS-ACTION;CN=Me:MAILTO:me@psg.test',
	'BEGIN:VALARM', 'ACTION:DISPLAY', 'SUMMARY:not this one', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
].join('\r\n');

describe('calendar invitations', () => {
	it('reads the event, with the zone applied', () => {
		const invite = parseInvite(INVITE);
		expect(invite).toMatchObject({ method: 'REQUEST', location: 'Room 3', organizer: { email: 'chair@out.test', name: 'Chen, Editor' } });
		expect(invite.summary.startsWith('編輯部會議, 第一季')).toBe(true);
		expect(new Date(invite.start.at).toISOString()).toBe('2027-01-05T01:30:00.000Z');
		expect(new Date(invite.end.at).toISOString()).toBe('2027-01-05T02:30:00.000Z');
		expect(parseInvite('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20270105\nEND:VEVENT\nEND:VCALENDAR').start).toEqual({ date: '2027-01-05' });
		const summer = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=America/New_York:20270705T090000\nDURATION:PT45M\nEND:VEVENT\nEND:VCALENDAR';
		expect(new Date(parseInvite(summer).start.at).toISOString()).toBe('2027-07-05T13:00:00.000Z');
		expect(parseInvite(summer).end.at - parseInvite(summer).start.at).toBe(45 * 60000);
		expect(parseInvite('not a calendar')).toBe(null);
	});

	it('answers with the same event identity, folded to 75 octets', () => {
		const reply = buildInviteReply(INVITE, 'me@psg.test', 'ACCEPTED');
		expect(reply).toContain('METHOD:REPLY');
		expect(reply).toContain('UID:abc-1');
		expect(reply).toContain('SEQUENCE:2');
		expect(reply).toContain('ORGANIZER;CN="Chen, Editor":mailto:chair@out.test');
		expect(reply).not.toContain('VALARM');
		expect(reply.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
		const back = parseInvite(reply);
		expect(back.summary).toBe(parseInvite(INVITE).summary);
		expect(back.start).toEqual(parseInvite(INVITE).start);
		expect(back.attendees).toEqual([{ email: 'me@psg.test', name: '', status: 'ACCEPTED' }]);
	});

	it('sends the answer to the organizer and remembers it', async () => {
		const id = await addMail({ send_email: 'chair@out.test' });
		await mailExtraService.save(makeCtx(), id, extractExtras({ attachments: [{ mimeType: 'text/calendar', content: new TextEncoder().encode(INVITE) }] }));
		const resend = await mockSending();
		await expect(mailExtraService.replyInvite(makeCtx(), { emailId: id, status: 'MAYBE' }, USER)).rejects.toThrow();
		await mailExtraService.replyInvite(makeCtx(), { emailId: id, status: 'DECLINED' }, USER);
		const sent = resend.mock.calls[0][1];
		expect(sent.receiveEmail).toEqual(['chair@out.test']);
		expect(sent.attachments[0].contentType).toContain('method=REPLY');
		expect((await mailExtraService.context(makeCtx(), id, USER)).invite.reply).toBe('DECLINED');
	});
});

describe('read receipts', () => {
	it('asks once: a receipt goes out one time, a refusal sends nothing', async () => {
		const extras = extractExtras({ headers: [{ key: 'disposition-notification-to', value: 'Ann <ann@out.test>' }] });
		expect(extras.receiptTo).toBe('ann@out.test');
		const id = await addMail({ subject: 'Proofs', send_email: 'ann@out.test' });
		await mailExtraService.save(makeCtx(), id, extras);
		const resend = await mockSending();

		resend.mockResolvedValueOnce({ error: { message: 'provider down' } });
		await expect(mailExtraService.receipt(makeCtx(), { emailId: id, send: true }, USER)).rejects.toThrow('provider down');
		expect((await mailExtraService.context(makeCtx(), id, USER)).receipt).toEqual({ to: 'ann@out.test', state: 0 });

		await mailExtraService.receipt(makeCtx(), { emailId: id, send: true }, USER);
		await mailExtraService.receipt(makeCtx(), { emailId: id, send: true }, USER);
		expect(resend).toHaveBeenCalledTimes(2);
		expect(resend.mock.calls[1][1]).toMatchObject({ receiveEmail: ['ann@out.test'], autoSubmitted: true });

		const other = await addMail();
		await mailExtraService.save(makeCtx(), other, extras);
		expect(await mailExtraService.receipt(makeCtx(), { emailId: other, send: false }, USER)).toEqual({ state: 2 });
		expect(resend).toHaveBeenCalledTimes(2);
	});

	it('reaches a colleague on this site, whose replies thread', async () => {
		await mockSending();
		const [sent] = await emailService.send(makeCtx(), {
			accountId: ACC, receiveEmail: ['mate@psg.test'], subject: 'on site', content: '<p>x</p>', requestReceipt: true,
		}, USER);
		const copy = await env.db.prepare('SELECT * FROM email WHERE user_id = ? AND subject = ?').bind(MATE, 'on site').first();
		expect(copy.message_id).toBe(sent.messageId);
		expect((await mailExtraService.context(makeCtx(), copy.email_id, MATE)).receipt).toEqual({ to: 'me@psg.test', state: 0 });
		await emailService.send(makeCtx(), {
			accountId: MATE_ACC, receiveEmail: ['me@psg.test'], subject: 'Re: on site', content: '<p>y</p>', sendType: 'reply', emailId: copy.email_id,
		}, MATE);
		const thread = await emailService.thread(makeCtx(), sent.emailId, USER);
		expect(thread.map(m => m.subject)).toEqual(['Re: on site']);
	});
});

describe('a role that may not send mail', () => {
	it('can refuse a receipt but not answer, unsubscribe by mail or reply to an invitation', async () => {
		const id = await addMail({ send_email: 'chair@out.test' });
		await mailExtraService.save(makeCtx(), id, extractExtras({
			headers: [{ key: 'disposition-notification-to', value: 'chair@out.test' }, { key: 'list-unsubscribe', value: '<mailto:leave@out.test>' }],
			attachments: [{ mimeType: 'text/calendar', content: new TextEncoder().encode(INVITE) }],
		}));
		const resend = await mockSending();
		vi.spyOn(permService, 'userPermKeys').mockResolvedValue(['email:delete']);
		await expect(mailExtraService.receipt(makeCtx(), { emailId: id, send: true }, USER)).rejects.toMatchObject({ code: 403 });
		await expect(mailExtraService.unsubscribe(makeCtx(), { emailId: id }, USER)).rejects.toMatchObject({ code: 403 });
		await expect(mailExtraService.replyInvite(makeCtx(), { emailId: id, status: 'ACCEPTED' }, USER)).rejects.toMatchObject({ code: 403 });
		expect(resend).not.toHaveBeenCalled();
		expect(await mailExtraService.receipt(makeCtx(), { emailId: id, send: false }, USER)).toEqual({ state: 2 });
	});
});

describe('follow-up reminders', () => {
	const makeDue = id => env.db.prepare('UPDATE psg_followup SET due = ? WHERE email_id = ?').bind(Date.now() - 1000, id).run();
	const stateOf = async id => (await env.db.prepare('SELECT state FROM psg_followup WHERE email_id = ?').bind(id).first())?.state;
	const sentMail = subject => addMail({ type: 1, subject, send_email: 'me@psg.test', recipient: JSON.stringify([{ address: 'Rev@out.test', name: '' }]) });

	it('is stored with the send and shown in Sent', async () => {
		await mockSending();
		const [sent] = await emailService.send(makeCtx(), {
			accountId: ACC, receiveEmail: ['rev@out.test'], subject: 'Review?', content: '<p>x</p>', followUpDays: 3,
		}, USER);
		const { list } = await emailService.list(makeCtx(), { accountId: ACC, allReceive: 0, type: 1, size: 20, timeSort: 0 }, USER);
		const row = list.find(m => m.emailId === sent.emailId);
		expect(row.followUp.state).toBe(0);
		expect(Math.abs(row.followUp.due - Date.now() - 3 * DAY)).toBeLessThan(60_000);
	});

	it('reminds once when nobody answered, and not at all after an answer', async () => {
		const [silent, answered, quoted, unrelated] = [await sentMail('稿件 A'), await sentMail('稿件 B'), await sentMail('稿件 C'), await sentMail('稿件 D')];
		await env.db.prepare('UPDATE email SET message_id = ? WHERE email_id = ?').bind('<c1@psg.test>', quoted).run();
		for (const id of [silent, answered, quoted, unrelated]) {
			await followupService.set(makeCtx(), { emailId: id, days: 1 }, USER);
			await makeDue(id);
		}
		await addMail({ send_email: 'rev@out.test', subject: '回复：Re: 稿件 B' });
		await addMail({ send_email: 'assistant@out.test', subject: 'Your paper', in_reply_to: '<c1@psg.test>' });
		await addMail({ send_email: 'someone@else.test', subject: 'Re: 稿件 D' });

		expect(await followupService.processDue(makeCtx())).toBe(2);
		expect(await stateOf(silent)).toBe(1);
		expect(await stateOf(answered)).toBeUndefined();
		expect(await stateOf(quoted)).toBeUndefined();
		expect(await stateOf(unrelated)).toBe(1);
		expect(await followupService.processDue(makeCtx())).toBe(0);
		const events = await env.db.prepare('SELECT COUNT(*) AS n FROM notification_event WHERE email_id = ?').bind(silent).first();
		expect(events.n).toBe(1);

		// A busy mailbox doesn't hide the answer.
		await env.db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2100)
			INSERT INTO email (account_id, user_id, type, is_del, subject, send_email) SELECT ?, ?, 0, 0, 'news', 'news@out.test' FROM n`).bind(ACC, USER).run();

		// A late answer clears the note the next time the mail is opened.
		await addMail({ send_email: 'rev@out.test', subject: 'RE: 稿件 A' });
		expect((await mailExtraService.context(makeCtx(), silent, USER)).followUp).toBe(null);
	});

	it('only works on the caller\'s own sent mail, for 1 to 30 days', async () => {
		const id = await sentMail('mine');
		await expect(followupService.set(makeCtx(), { emailId: id, days: 3 }, MATE)).rejects.toThrow();
		await expect(followupService.set(makeCtx(), { emailId: id, days: 31 }, USER)).rejects.toThrow();
		await expect(followupService.set(makeCtx(), { emailId: await addMail(), days: 3 }, USER)).rejects.toThrow();
		await followupService.set(makeCtx(), { emailId: id, days: 3 }, USER);
		expect(await followupService.set(makeCtx(), { emailId: id, days: 0 }, USER)).toBe(null);
		expect(await stateOf(id)).toBeUndefined();
	});
});

describe('Sign-in and public API hardening', () => {
	it('gives one answer for an unknown address and a wrong password', async () => {
		const attempt = email => loginService.login(loginCtx(), { email, password: 'not it at all' }).catch(e => e.message);
		const unknown = await attempt('nobody@psg.test');
		expect(unknown).toBe(await attempt('mate@psg.test'));
	});

	it('stores a hostile User-Agent as text when adding users', async () => {
		const ua = `Mozilla/5.0 (X'); DELETE FROM user; --`;
		const c = { ...loginCtx(), env: { ...env, domain: ['psg.test'] }, req: { header: n => /user-agent/i.test(n || '') ? ua : `198.51.100.9'` } };
		await publicService.addUser(c, { list: [{ email: 'bulk@psg.test' }] });
		const row = await env.db.prepare('SELECT u.active_ip, a.user_id = u.user_id AS linked FROM user u JOIN account a ON a.email = u.email WHERE u.email = ?').bind('bulk@psg.test').first();
		expect(row).toEqual({ active_ip: `198.51.100.9'`, linked: 1 });
	});
});
