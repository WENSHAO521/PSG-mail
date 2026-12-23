import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import verifyUtils from '../utils/verify-utils';
import emailUtils from '../utils/email-utils';

// Group addresses (editors@…): one address, every member gets the mail. Table
// psg_mail_group (migrations/0033).

export const ALLOW = { ANYONE: 0, SITE: 1, MEMBERS: 2 };
const MAX_MEMBERS = 30;

const lower = value => String(value || '').trim().toLowerCase();
const parse = row => ({ groupId: row.group_id, email: row.email, name: row.name, allow: row.allow, members: JSON.parse(row.members), createTime: row.create_time });
// Before the migration is applied there are simply no groups.
const isMissingTable = e => /no such table/i.test(e?.message || '');

const mailGroupService = {

	async list(c) {
		try {
			const { results } = await c.env.db.prepare('SELECT * FROM psg_mail_group ORDER BY email').all();
			return results.map(parse);
		} catch (e) {
			if (isMissingTable(e)) return [];
			throw e;
		}
	},

	async byAddresses(c, addresses) {
		if (!addresses.length) return [];
		try {
			const { results } = await c.env.db.prepare('SELECT * FROM psg_mail_group WHERE email IN (SELECT value FROM json_each(?))')
				.bind(JSON.stringify(addresses.map(lower))).all();
			return results.map(parse);
		} catch (e) {
			if (isMissingTable(e)) return [];
			throw e;
		}
	},

	// A mailbox with a group's address would take over all of its mail.
	async assertFree(c, address) {
		if ((await this.byAddresses(c, [address])).length) throw new BizError(t('groupAddressTaken'), 400);
	},

	canWrite(group, sender, { onSite }) {
		if (group.allow === ALLOW.ANYONE) return true;
		// A From header from outside proves nothing, so only mail written here
		// counts as coming from this site.
		if (!onSite) return false;
		return group.allow === ALLOW.SITE || group.members.some(address => lower(address) === lower(sender));
	},

	// Members to deliver to. The sender already has the mail in Sent.
	recipients(group, sender) {
		return group.members.filter(address => lower(address) !== lower(sender));
	},

	async save(c, { groupId, email, name, allow, members }) {
		email = lower(email);
		name = String(name || '').trim().slice(0, 60);
		allow = Number(allow);
		members = [...new Set((Array.isArray(members) ? members : []).map(lower).filter(Boolean))];
		if (!verifyUtils.isEmail(email)) throw new BizError(t('notEmail'), 400);
		// name+tag@ is delivered to the mailbox name@, now or once one is created.
		if (email.includes('+')) throw new BizError(t('groupPlusAddress'), 400);
		if (!c.env.domain.includes(emailUtils.getDomain(email))) throw new BizError(t('notExistDomain'), 400);
		if (!Object.values(ALLOW).includes(allow)) throw new BizError(t('groupInvalid'), 400);
		if (!members.length || members.length > MAX_MEMBERS) throw new BizError(t('groupMemberCount', { max: MAX_MEMBERS }), 400);

		const { results } = await c.env.db.prepare(
			'SELECT email, is_del FROM account WHERE lower(email) IN (SELECT value FROM json_each(?))'
		).bind(JSON.stringify([email, ...members])).all();
		if (results.some(row => lower(row.email) === email)) throw new BizError(t('isRegAccount'), 400);
		const mailboxes = results.filter(row => !row.is_del).map(row => row.email);
		const missing = members.filter(address => !mailboxes.some(mailbox => lower(mailbox) === address));
		if (missing.length) throw new BizError(t('groupMemberMissing', { list: missing.join(', ') }), 400);

		const same = (await this.byAddresses(c, [email]))[0];
		if (same && same.groupId !== Number(groupId)) throw new BizError(t('groupAddressTaken'), 400);
		const values = [email, name, allow, JSON.stringify(mailboxes)];
		const row = groupId
			? await c.env.db.prepare('UPDATE psg_mail_group SET email = ?, name = ?, allow = ?, members = ? WHERE group_id = ? RETURNING *').bind(...values, Number(groupId)).first()
			: await c.env.db.prepare('INSERT INTO psg_mail_group (email, name, allow, members) VALUES (?, ?, ?, ?) RETURNING *').bind(...values).first();
		if (!row) throw new BizError(t('groupInvalid'), 404);
		return parse(row);
	},

	async remove(c, groupId) {
		await c.env.db.prepare('DELETE FROM psg_mail_group WHERE group_id = ?').bind(Number(groupId)).run();
	},

	// Each member's copy is stored in a request of its own: on the free plan
	// one request may only run 50 database queries.
	hub(env, member) {
		return env.MAIL_HUB.get(env.MAIL_HUB.idFromName(`deliver:${member}`));
	},
};

export default mailGroupService;
