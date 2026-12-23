import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import emailService from './email-service';
import permService from './perm-service';
import mailRuleService from './mail-rule-service';
import followupService from './followup-service';
import fileUtils from '../utils/file-utils';
import verifyUtils from '../utils/verify-utils';
import { isSafeOutboundUrl } from '../utils/url-guard';
import { headerValue, escapeHtml } from '../utils/inbound-mail';
import { parseInvite, buildInviteReply } from '../utils/ics';

// Actions a received mail offers: unsubscribe, read receipt, calendar
// invitation. Table psg_mail_extra (migrations/0030), written on receipt.

const MAX_ICS = 64 * 1024;
const UNSUBSCRIBE_TIMEOUT_MS = 10_000;
const REPLIES = {
	ACCEPTED: '已接受 / Accepted',
	TENTATIVE: '暂定 / Tentative',
	DECLINED: '已拒绝 / Declined',
};

function toText(content) {
	if (typeof content === 'string') {
		const base64 = content.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
		return new TextDecoder().decode(fileUtils.base64ToUint8Array(base64));
	}
	return new TextDecoder().decode(content);
}

function findIcs(attachments = []) {
	const isCalendar = a => /^(text\/calendar|application\/ics)\b/i.test(a?.mimeType || a?.contentType || a?.type || '')
		|| /\.ics$/i.test(a?.filename || '');
	for (const att of attachments || []) {
		if (!isCalendar(att) || !att.content) continue;
		try {
			const text = toText(att.content);
			if (text.length <= MAX_ICS && parseInvite(text)) return text;
		} catch {}
	}
	return '';
}

// "<mailto:a@b>, <https://c/d>" → the links worth keeping.
export function parseUnsubscribe(value) {
	const links = [...String(value || '').matchAll(/<([^<>\s]+)>/g)].map(m => m[1]).filter(url => url.length <= 2048);
	return {
		url: links.find(url => isSafeOutboundUrl(url)) || links.find(url => isSafeOutboundUrl(url, { allowHttp: true })) || '',
		mailto: links.find(url => /^mailto:/i.test(url)) || '',
	};
}

function parseMailto(value) {
	const url = new URL(value);
	const address = decodeURIComponent(url.pathname).trim();
	if (!verifyUtils.isEmail(address)) return null;
	return { address, subject: url.searchParams.get('subject') || 'unsubscribe', body: url.searchParams.get('body') || 'unsubscribe' };
}

export function extractExtras({ headers = [], attachments = [], receiptTo = '' }) {
	const mail = { headers };
	const { url, mailto } = parseUnsubscribe(headerValue(mail, 'list-unsubscribe'));
	const oneClick = url.startsWith('https:') && /list-unsubscribe\s*=\s*one-click/i.test(headerValue(mail, 'list-unsubscribe-post'));
	const wanted = receiptTo || headerValue(mail, 'disposition-notification-to');
	const receipt = (wanted.match(/<([^<>\s]+)>/)?.[1] || wanted).trim();
	return {
		unsub: url || mailto ? JSON.stringify({ url, mailto }) : '',
		oneClick,
		receiptTo: verifyUtils.isEmail(receipt) ? receipt : '',
		ics: findIcs(attachments),
	};
}

const mailExtraService = {

	// Never throws: storing these must not fail the delivery of the mail.
	async save(c, emailId, extras) {
		if (!extras.unsub && !extras.receiptTo && !extras.ics) return;
		try {
			await c.env.db.prepare(
				'INSERT OR REPLACE INTO psg_mail_extra (email_id, unsub, unsub_one_click, receipt_to, ics) VALUES (?, ?, ?, ?, ?)'
			).bind(emailId, extras.unsub, extras.oneClick ? 1 : 0, extras.receiptTo, extras.ics).run();
		} catch (e) {
			console.error('save mail extras failed', e?.message);
		}
	},

	async row(c, emailId) {
		try {
			return await c.env.db.prepare('SELECT * FROM psg_mail_extra WHERE email_id = ?').bind(Number(emailId)).first();
		} catch {
			return null; // table not migrated yet
		}
	},

	// Everything the reader shows around an opened mail, in one request.
	async context(c, emailId, userId) {
		const mail = await emailService.getOwned(c, emailId, userId);
		if (!mail) return { thread: [] };
		const [thread, extra, blockedRuleId, followUp] = await Promise.all([
			emailService.thread(c, emailId, userId),
			mail.type === 0 ? this.row(c, emailId) : null,
			mail.type === 0 && mail.user_id === userId ? mailRuleService.blockedRuleId(c, userId, mail.send_email) : null,
			mail.type === 1 ? followupService.current(c, mail, userId) : null,
		]);
		const unsub = extra?.unsub ? JSON.parse(extra.unsub) : null;
		return {
			thread,
			// A block is a rule of the mailbox owner, so it isn't offered on mail
			// read through a shared mailbox, nor for the owner's own address.
			canBlock: mail.type === 0 && mail.user_id === userId && !!mail.send_email
				&& mail.send_email.toLowerCase() !== String(mail.to_email).toLowerCase(),
			blockedRuleId,
			followUp,
			unsubscribe: unsub ? {
				kind: extra.unsub_one_click ? 'one-click' : unsub.mailto ? 'mail' : 'link',
				done: !!extra.unsub_at,
			} : null,
			receipt: extra?.receipt_to ? { to: extra.receipt_to, state: extra.receipt_state } : null,
			invite: extra?.ics ? { ...parseInvite(extra.ics), reply: extra.invite_reply } : null,
		};
	},

	async owned(c, emailId, userId) {
		const mail = await emailService.getOwned(c, emailId, userId);
		const extra = mail ? await this.row(c, emailId) : null;
		if (!extra) throw new BizError(t('emailNotExist'), 404);
		return { mail, extra };
	},

	// One-click (RFC 8058) is done here, a mailto link by sending that mail. A
	// plain web link needs the person, so it goes back for the browser to open.
	async unsubscribe(c, { emailId }, userId) {
		const { mail, extra } = await this.owned(c, emailId, userId);
		const { url, mailto } = extra.unsub ? JSON.parse(extra.unsub) : {};
		const target = mailto ? parseMailto(mailto) : null;
		if (extra.unsub_one_click && isSafeOutboundUrl(url)) {
			let ok = false;
			try {
				const res = await fetch(url, {
					method: 'POST',
					headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
					body: 'List-Unsubscribe=One-Click',
					redirect: 'manual',
					signal: AbortSignal.timeout(UNSUBSCRIBE_TIMEOUT_MS),
				});
				ok = res.status >= 200 && res.status < 400;
			} catch (e) {
				console.warn('one-click unsubscribe failed', e?.message);
			}
			if (!ok) return { done: false, url };
		} else if (target) {
			await permService.assertCanSend(c, userId);
			await emailService.send(c, {
				accountId: mail.account_id, receiveEmail: [target.address], subject: target.subject,
				text: target.body, content: `<p>${escapeHtml(target.body)}</p>`,
			}, userId);
		} else if (url) {
			return { done: false, url };
		} else {
			throw new BizError(t('unsubscribeFailed'), 400);
		}
		await c.env.db.prepare('UPDATE psg_mail_extra SET unsub_at = ? WHERE email_id = ?').bind(Date.now(), mail.email_id).run();
		return { done: true };
	},

	// Claims the answer before sending, so a double click sends one receipt,
	// and gives it back when the send fails.
	async receipt(c, { emailId, send }, userId) {
		const { mail, extra } = await this.owned(c, emailId, userId);
		if (!extra.receipt_to) throw new BizError(t('emailNotExist'), 404);
		if (send) await permService.assertCanSend(c, userId);
		const state = send ? 1 : 2;
		const claimed = await c.env.db.prepare('UPDATE psg_mail_extra SET receipt_state = ? WHERE email_id = ? AND receipt_state = 0')
			.bind(state, mail.email_id).run();
		if (!claimed.meta.changes) return { state: extra.receipt_state };
		if (send) {
			const subject = mail.subject || '';
			const lines = [
				`您发给 ${mail.to_email} 的邮件“${subject}”已被打开阅读。`,
				`Your message to ${mail.to_email} with the subject "${subject}" has been opened.`,
			];
			try {
				await emailService.send(c, {
					accountId: mail.account_id, sendType: 'reply', emailId: mail.email_id, receiveEmail: [extra.receipt_to],
					subject: `已读 / Read: ${subject}`, text: lines.join('\n'),
					content: lines.map(line => `<p>${escapeHtml(line)}</p>`).join(''), autoSubmitted: true,
				}, userId);
			} catch (e) {
				await c.env.db.prepare('UPDATE psg_mail_extra SET receipt_state = 0 WHERE email_id = ?').bind(mail.email_id).run();
				throw e;
			}
		}
		return { state };
	},

	async replyInvite(c, { emailId, status }, userId) {
		if (!REPLIES[status]) throw new BizError(t('inviteReplyInvalid'), 400);
		await permService.assertCanSend(c, userId);
		const { mail, extra } = await this.owned(c, emailId, userId);
		const invite = extra.ics ? parseInvite(extra.ics) : null;
		if (invite?.method !== 'REQUEST' || !verifyUtils.isEmail(invite.organizer?.email)) {
			throw new BizError(t('inviteReplyInvalid'), 400);
		}
		const ics = buildInviteReply(extra.ics, mail.to_email, status);
		const line = `${mail.to_email}：${REPLIES[status]}`;
		await emailService.send(c, {
			accountId: mail.account_id, sendType: 'reply', emailId: mail.email_id, receiveEmail: [invite.organizer.email],
			subject: `${REPLIES[status]}: ${invite.summary || mail.subject || ''}`,
			text: line, content: `<p>${escapeHtml(line)}</p>`, autoSubmitted: true,
			attachments: [{
				filename: 'invite.ics',
				content: btoa(String.fromCharCode(...new TextEncoder().encode(ics))),
				type: 'text/calendar; charset=utf-8; method=REPLY',
				contentType: 'text/calendar; charset=utf-8; method=REPLY',
			}],
		}, userId);
		await c.env.db.prepare('UPDATE psg_mail_extra SET invite_reply = ? WHERE email_id = ?').bind(status, mail.email_id).run();
		return { reply: status };
	},

	// Daily cron: rows whose mail has been deleted for good.
	async purge(c) {
		for (const table of ['psg_mail_extra', 'psg_followup']) {
			await c.env.db.prepare(`DELETE FROM ${table} WHERE NOT EXISTS (SELECT 1 FROM email e WHERE e.email_id = ${table}.email_id)`).run();
		}
	},
};

export default mailExtraService;
