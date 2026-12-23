import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import credentialService from './credential-service';
import jwtUtils from '../utils/jwt-utils';
import { base32Encode, matchTotp } from '../utils/totp';
import { loginThrottleKeys, assertLoginAllowed, recordLoginFailure } from './login-throttle';

// Two-step sign-in with an authenticator app. Table psg_two_factor
// (migrations/0032). Off per user until they confirm a first code.

const CONTEXT = 'user.two_factor_secret';
const TICKET_SECONDS = 5 * 60;
const BACKUP_COUNT = 10;
const ISSUER = 'PSG Mail';

async function sha256(text) {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const normalizeCode = code => String(code ?? '').toLowerCase().replace(/[\s-]/g, '');

// Ten lowercase base32 characters each: 50 bits, so a plain hash is enough.
function newBackupCodes() {
	return Array.from({ length: BACKUP_COUNT }, () => {
		const raw = base32Encode(crypto.getRandomValues(new Uint8Array(7))).toLowerCase().slice(0, 10);
		return `${raw.slice(0, 5)}-${raw.slice(5)}`;
	});
}

const hashAll = codes => Promise.all(codes.map(code => sha256(normalizeCode(code))));

const twoFactorService = {

	async row(c, userId) {
		try {
			return await c.env.db.prepare('SELECT * FROM psg_two_factor WHERE user_id = ?').bind(userId).first();
		} catch (e) {
			// Only a missing table (migration not applied yet) means "off". Any
			// other failure must not let a sign-in skip the second step.
			if (/no such table/i.test(e?.message || '')) return null;
			throw e;
		}
	},

	async isEnabled(c, userId) {
		return !!(await this.row(c, userId))?.enabled;
	},

	async status(c, userId) {
		const row = await this.row(c, userId);
		return { enabled: !!row?.enabled, backupLeft: row?.enabled ? JSON.parse(row.backup).length : 0 };
	},

	async setup(c, userId, email) {
		if (await this.isEnabled(c, userId)) throw new BizError(t('twoFactorAlreadyOn'), 400);
		const secret = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
		await c.env.db.prepare(
			`INSERT INTO psg_two_factor (user_id, secret) VALUES (?, ?)
			 ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, last_step = 0, backup = '[]' WHERE enabled = 0`
		).bind(userId, await credentialService.encrypt(c.env, secret, CONTEXT)).run();
		const label = encodeURIComponent(`${ISSUER}:${email}`);
		return { secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}` };
	},

	// Confirms the first code, turns it on and returns the backup codes. They
	// are shown once; only their hashes are kept.
	async enable(c, userId, code) {
		const row = await this.row(c, userId);
		if (!row || row.enabled) throw new BizError(t('twoFactorNotStarted'), 400);
		const secret = await credentialService.decrypt(c.env, row.secret, CONTEXT);
		const step = secret ? await matchTotp(secret, normalizeCode(code), row.last_step) : null;
		if (step == null) throw new BizError(t('twoFactorWrongCode'), 400);
		const codes = newBackupCodes();
		await c.env.db.prepare('UPDATE psg_two_factor SET enabled = 1, last_step = ?, backup = ? WHERE user_id = ?')
			.bind(step, JSON.stringify(await hashAll(codes)), userId).run();
		return { backupCodes: codes };
	},

	async disable(c, userId, code) {
		await this.verify(c, userId, code);
		await this.reset(c, userId);
	},

	async regenerateBackup(c, userId, code) {
		await this.verify(c, userId, code);
		const codes = newBackupCodes();
		await c.env.db.prepare('UPDATE psg_two_factor SET backup = ? WHERE user_id = ?')
			.bind(JSON.stringify(await hashAll(codes)), userId).run();
		return { backupCodes: codes };
	},

	// Admin "reset two-step sign-in" and the maintenance recovery endpoint.
	async reset(c, userId) {
		try {
			await c.env.db.prepare('DELETE FROM psg_two_factor WHERE user_id = ?').bind(Number(userId)).run();
		} catch (e) {
			if (!/no such table/i.test(e?.message || '')) throw e;
		}
	},

	// Throws unless `code` is a current app code or an unused backup code. Each
	// works once: the UPDATEs only succeed for the first of two racing requests.
	async verify(c, userId, code) {
		const throttle = await loginThrottleKeys(c, `2fa:${userId}`);
		const counts = await assertLoginAllowed(c, throttle);
		const row = await this.row(c, userId);
		if (!row?.enabled) throw new BizError(t('twoFactorNotOn'), 400);

		const value = normalizeCode(code);
		let ok = false;
		if (/^\d{6}$/.test(value)) {
			const secret = await credentialService.decrypt(c.env, row.secret, CONTEXT);
			const step = secret ? await matchTotp(secret, value, row.last_step) : null;
			if (step != null) {
				const used = await c.env.db.prepare('UPDATE psg_two_factor SET last_step = ? WHERE user_id = ? AND last_step < ?')
					.bind(step, userId, step).run();
				ok = used.meta.changes > 0;
			}
		} else if (value) {
			const hash = await sha256(value);
			const backup = JSON.parse(row.backup);
			if (backup.includes(hash)) {
				const used = await c.env.db.prepare('UPDATE psg_two_factor SET backup = ? WHERE user_id = ? AND backup = ?')
					.bind(JSON.stringify(backup.filter(h => h !== hash)), userId, row.backup).run();
				ok = used.meta.changes > 0;
			}
		}
		if (!ok) {
			await recordLoginFailure(c, throttle, counts);
			throw new BizError(t('twoFactorWrongCode'), 400);
		}
		if (counts.acct > 0) await c.env.kv.delete(throttle.acct);
	},

	// Proof that the first step passed, good for five minutes. It is not a
	// session: security.js only accepts tokens listed in the user's sessions.
	issueTicket(c, userId) {
		return jwtUtils.generateToken(c, { twoFactorUserId: userId }, TICKET_SECONDS);
	},

	async readTicket(c, ticket) {
		const payload = await jwtUtils.verifyToken(c, ticket);
		if (!payload?.twoFactorUserId) throw new BizError(t('twoFactorExpired'), 400);
		return payload.twoFactorUserId;
	},
};

export default twoFactorService;
