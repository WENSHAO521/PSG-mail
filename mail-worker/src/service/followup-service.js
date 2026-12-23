import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import emailService from './email-service';
import { emailConst, isDel } from '../const/entity-const';
import notificationEventService from './notification-event-service';
import notificationService from './notification-service';
import { notifyNewMail } from '../realtime/realtime';

// "Remind me if nobody replies" for sent mail. Table psg_followup
// (migrations/0031). Whether a reply came is only looked up when the reminder
// is due or the mail is opened, so receiving mail costs nothing extra.

const DAY_MS = 86_400_000;
const MAX_DAYS = 30;
const REPLY_PREFIX = /^\s*(?:(?:re|aw|sv|antw|回复|回覆|答复|答覆)\s*(?:\[\d+\])?\s*[:：]\s*)+/i;

const baseSubject = subject => String(subject || '').replace(REPLY_PREFIX, '').replace(/\s+/g, ' ').trim().toLowerCase();

function recipientsOf(mail) {
	const list = [];
	for (const field of [mail.recipient, mail.cc, mail.bcc]) {
		try { list.push(...JSON.parse(field || '[]').map(r => String(r.address || '').toLowerCase())); } catch {}
	}
	return new Set(list.filter(Boolean));
}

const followupService = {

	async set(c, { emailId, days }, userId) {
		days = Number(days);
		if (!Number.isInteger(days) || days < 0 || days > MAX_DAYS) throw new BizError(t('followUpInvalid'), 400);
		const mail = await emailService.getOwned(c, emailId, userId);
		if (!mail || mail.type !== emailConst.type.SEND) throw new BizError(t('emailNotExist'), 404);
		if (!days) {
			await this.remove(c, mail.email_id);
			return null;
		}
		return this.add(c, mail.email_id, userId, days);
	},

	async add(c, emailId, userId, days) {
		const due = Date.now() + days * DAY_MS;
		await c.env.db.prepare('INSERT OR REPLACE INTO psg_followup (email_id, user_id, due, state) VALUES (?, ?, ?, 0)')
			.bind(emailId, userId, due).run();
		return { due, state: 0 };
	},

	async remove(c, emailId) {
		await c.env.db.prepare('DELETE FROM psg_followup WHERE email_id = ?').bind(emailId).run();
	},

	// A mail received by the same mailbox after `mail` counts as its reply when
	// it names the sent Message-ID, or comes from one of the recipients under
	// the same subject. (Providers don't always tell us the Message-ID.)
	async hasReply(c, mail) {
		const ids = [mail.message_id, mail.resend_email_id].map(id => String(id || '').replace(/[<>]/g, '')).filter(id => id.includes('@'));
		// Narrowed down in SQL: a busy mailbox gets thousands of other mails.
		const { results } = await c.env.db.prepare(
			`SELECT subject, EXISTS (SELECT 1 FROM json_each(?1) WHERE instr(coalesce(in_reply_to, '') || ' ' || coalesce(relation, ''), value)) AS refers
			 FROM email
			 WHERE account_id = ?2 AND type = ?3 AND is_del IN (0, 1) AND email_id > ?4
			   AND (refers OR lower(send_email) IN (SELECT value FROM json_each(?5)))`
		).bind(JSON.stringify(ids), mail.account_id, emailConst.type.RECEIVE, mail.email_id, JSON.stringify([...recipientsOf(mail)])).all();
		const subject = baseSubject(mail.subject);
		return results.some(row => row.refers || baseSubject(row.subject) === subject);
	},

	// For the reader; a reminder whose reply has arrived is dropped here.
	async current(c, mail, userId) {
		let row;
		try {
			row = await c.env.db.prepare('SELECT due, state FROM psg_followup WHERE email_id = ? AND user_id = ?')
				.bind(mail.email_id, userId).first();
		} catch {
			return null; // table not migrated yet
		}
		if (!row) return null;
		if (await this.hasReply(c, mail)) {
			await this.remove(c, mail.email_id);
			return null;
		}
		return row;
	},

	async attach(c, list, userId) {
		if (!list.length) return;
		try {
			const { results } = await c.env.db.prepare(
				`SELECT email_id, due, state FROM psg_followup WHERE user_id = ? AND email_id IN (${list.map(() => '?').join(',')})`
			).bind(userId, ...list.map(item => item.emailId)).all();
			const found = new Map(results.map(r => [r.email_id, { due: r.due, state: r.state }]));
			list.forEach(item => { item.followUp = found.get(item.emailId) || null; });
		} catch {}
	},

	// Five-minute cron.
	async processDue(c) {
		let due;
		try {
			({ results: due } = await c.env.db.prepare(
				'SELECT email_id, user_id FROM psg_followup WHERE state = 0 AND due <= ? ORDER BY due LIMIT 50'
			).bind(Date.now()).all());
		} catch {
			return 0; // table not migrated yet
		}
		let reminded = 0;
		for (const { email_id: emailId, user_id: userId } of due) {
			try {
				const mail = await c.env.db.prepare('SELECT * FROM email WHERE email_id = ? AND is_del = ?').bind(emailId, isDel.NORMAL).first();
				if (!mail || await this.hasReply(c, mail)) {
					await this.remove(c, emailId);
					continue;
				}
				// Marked first: a failed push must not repeat the reminder every five minutes.
				await c.env.db.prepare('UPDATE psg_followup SET state = 1 WHERE email_id = ?').bind(emailId).run();
				reminded++;
				const event = {
					env: c.env, userId, accountId: mail.account_id,
					email: { emailId, name: '尚未收到回复 · No reply yet', sendEmail: mail.send_email, subject: mail.subject || '' },
				};
				await notificationEventService.createNewMail(event);
				await Promise.all([
					notificationService.dispatchNewMail(event),
					notifyNewMail(c.env, { userId, accountId: mail.account_id, emailId }),
				]);
			} catch (e) {
				console.error('follow-up reminder failed', emailId, e?.message);
			}
		}
		return reminded;
	},
};

export default followupService;
