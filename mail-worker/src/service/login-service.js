import mailGroupService from './mail-group-service';
import BizError from '../error/biz-error';
import userService from './user-service';
import emailUtils from '../utils/email-utils';
import { isDel, settingConst, userConst } from '../const/entity-const';
import JwtUtils from '../utils/jwt-utils';
import { v4 as uuidv4 } from 'uuid';
import KvConst from '../const/kv-const';
import kvCache, { TTL } from '../cache/kv-cache';
import constant from '../const/constant';
import userContext from '../security/user-context';
import verifyUtils from '../utils/verify-utils';
import accountService from './account-service';
import settingService from './setting-service';
import saltHashUtils from '../utils/crypto-utils';
import cryptoUtils from '../utils/crypto-utils';
import turnstileService from './turnstile-service';
import roleService from './role-service';
import regKeyService from './reg-key-service';
import dayjs from 'dayjs';
import { toUtc } from '../utils/date-uitil';
import { t } from '../i18n/i18n.js';
import verifyRecordService from './verify-record-service';
import telegramService from './telegram-service';
import sessionService from './session-service';
import { toSessionUser } from '../utils/session-user';
import reqUtils from '../utils/req-utils';
import twoFactorService from './two-factor-service';
import { loginThrottleKeys, assertLoginAllowed, recordLoginFailure } from './login-throttle';

const PASSWORD_CHANGE_LIMIT = 8;
const PASSWORD_CHANGE_WINDOW_SECONDS = 15 * 60;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const loginService = {

	async register(c, params, oauth = false) {

		const { email, password, token, code, name } = params;

		let { regKey, register, registerVerify, regVerifyCount, minEmailPrefix, emailPrefixFilter } = await settingService.query(c)

		if (oauth) {
			registerVerify = settingConst.registerVerify.CLOSE;
			register = settingConst.register.OPEN;
		}

		if (register === settingConst.register.CLOSE) {
			throw new BizError(t('regDisabled'));
		}

		if (!verifyUtils.isEmail(email)) {
			throw new BizError(t('notEmail'));
		}

		if (emailUtils.getName(email).length < minEmailPrefix) {
			throw new BizError(t('minEmailPrefix', { msg: minEmailPrefix } ));
		}

		if (emailPrefixFilter.some(content => emailUtils.getName(email).includes(content)))  {
			throw new BizError(t('banEmailPrefix'));
		}

		if (emailUtils.getName(email).length > 64) {
			throw new BizError(t('emailLengthLimit'));
		}

		if (typeof password !== 'string' || password.length > PASSWORD_MAX_LENGTH) {
			throw new BizError(t('pwdLengthLimit'));
		}

		if (password.length < PASSWORD_MIN_LENGTH) {
			throw new BizError(t('pwdMinLength'));
		}

		if (!c.env.domain.includes(emailUtils.getDomain(email))) {
			throw new BizError(t('notEmailDomain'));
		}

		let type = null;
		let regKeyId = 0

		if (regKey === settingConst.regKey.OPEN) {
			const result = await this.handleOpenRegKey(c, regKey, code)
			type = result?.type
			regKeyId = result?.regKeyId
		}

		if (regKey === settingConst.regKey.OPTIONAL) {
			const result = await this.handleOpenOptional(c, regKey, code)
			type = result?.type
			regKeyId = result?.regKeyId
		}

		const accountRow = await accountService.selectByEmailIncludeDel(c, email);

		if (accountRow && accountRow.isDel === isDel.DELETE) {
			throw new BizError(t('isDelUser'));
		}

		if (accountRow) {
			throw new BizError(t('isRegAccount'));
		}
		await mailGroupService.assertFree(c, email);

		let defType = null

		if (!type) {
			const roleRow = await roleService.selectDefaultRole(c);
			defType = roleRow.roleId
		}


		const roleRow = await roleService.selectById(c, type || defType);

		if(!roleService.hasAvailDomainPerm(roleRow.availDomain, email)) {

			if (type) {
				throw new BizError(t('noDomainPermRegKey'),403)
			}

			if (defType) {
				throw new BizError(t('noDomainPermReg'),403)
			}

		}

		let regVerifyOpen = false

		if (registerVerify === settingConst.registerVerify.OPEN) {
			regVerifyOpen = true
			await turnstileService.verify(c,token)
		}

		if (registerVerify === settingConst.registerVerify.COUNT) {
			regVerifyOpen = await verifyRecordService.isOpenRegVerify(c, regVerifyCount);
			if (regVerifyOpen) {
				await turnstileService.verify(c,token)
			}
		}

		const { salt, hash } = await saltHashUtils.hashPassword(password);

		// Claim a use of the key before creating the user, so two concurrent
		// sign-ups can't both pass the count check above on its last use.
		const claimRegKey = regKey !== settingConst.regKey.CLOSE && type;
		if (claimRegKey && !(await regKeyService.reduceCount(c, code, 1))) {
			throw new BizError(t('noRegKeyCount'));
		}

		let userId;
		try {
			userId = await userService.insert(c, { email, regKeyId,password: hash, salt, type: type || defType });
			await accountService.insert(c, { userId: userId, email, name: (name && name.trim()) || emailUtils.getName(email) });
		} catch (e) {
			if (claimRegKey) await regKeyService.restoreCount(c, code, 1);
			throw e;
		}

		await userService.updateUserInfo(c, userId, true);

		telegramService.sendUserRegisteredToBot(c, { email, userId }).catch(() => {});

		if (registerVerify === settingConst.registerVerify.COUNT && !regVerifyOpen) {
			const row = await verifyRecordService.increaseRegCount(c);
			return {regVerifyOpen: row.count >= regVerifyCount}
		}

		return {regVerifyOpen}

	},

	async registerVerify() {

	},

	async handleOpenRegKey(c, regKey, code) {

		if (!code) {
			throw new BizError(t('emptyRegKey'));
		}

		const regKeyRow = await regKeyService.selectByCode(c, code);

		if (!regKeyRow) {
			throw new BizError(t('notExistRegKey'));
		}

		if (regKeyRow.count <= 0) {
			throw new BizError(t('noRegKeyCount'));
		}

		const today = toUtc().tz('Asia/Shanghai').startOf('day')
		const expireTime = toUtc(regKeyRow.expireTime).tz('Asia/Shanghai').startOf('day');

		if (expireTime.isBefore(today)) {
			throw new BizError(t('regKeyExpire'));
		}

		return { type: regKeyRow.roleId, regKeyId: regKeyRow.regKeyId };
	},

	async handleOpenOptional(c, regKey, code) {

		if (!code) {
			return null
		}

		const regKeyRow = await regKeyService.selectByCode(c, code);

		if (!regKeyRow) {
			return null
		}

		const today = toUtc().tz('Asia/Shanghai').startOf('day')
		const expireTime = toUtc(regKeyRow.expireTime).tz('Asia/Shanghai').startOf('day');

		if (regKeyRow.count <= 0 || expireTime.isBefore(today)) {
			return null
		}

		return { type: regKeyRow.roleId, regKeyId: regKeyRow.regKeyId };
	},

	async login(c, params, noVerifyPwd = false) {

		const { email, password } = params;

		if ((!email || !password) && !noVerifyPwd) {
			throw new BizError(t('emailAndPwdEmpty'));
		}

		const throttle = noVerifyPwd ? null : await loginThrottleKeys(c, email);
		const counts = throttle ? await assertLoginAllowed(c, throttle) : null;

		const userRow = await userService.selectByEmailIncludeDel(c, email);

		if (!noVerifyPwd) {
			// One answer, and one password hash of work, whether the address is
			// unknown or the password is wrong: the sign-in page must not tell
			// strangers which mailboxes exist.
			const matches = await cryptoUtils.verifyPassword(password, userRow?.salt ?? '', userRow?.password ?? cryptoUtils.NO_ACCOUNT_HASH);
			if (!userRow || !matches) {
				await recordLoginFailure(c, throttle, counts);
				throw new BizError(t('emailOrPwdIncorrect'));
			}
		} else if (!userRow) {
			throw new BizError(t('notExistUser'));
		}

		if(userRow.isDel === isDel.DELETE) {
			throw new BizError(t('isDelUser'));
		}

		if(userRow.status === userConst.status.BAN) {
			throw new BizError(t('isBanUser'));
		}

		if (!noVerifyPwd) {
			if (counts.acct > 0) await c.env.kv.delete(throttle.acct);
			if (cryptoUtils.needsRehash(userRow.password)) {
				await userService.upgradePasswordHash(c, userRow, password);
			}
		}

		// Two-step sign-in: the first step only earns a short-lived ticket.
		if (await twoFactorService.isEnabled(c, userRow.userId)) {
			return { twoFactor: true, ticket: await twoFactorService.issueTicket(c, userRow.userId) };
		}

		return { token: await this.createSession(c, userRow) };
	},

	async loginTwoFactor(c, { ticket, code }) {
		const userId = await twoFactorService.readTicket(c, ticket);
		const userRow = await userService.selectById(c, userId);
		if (!userRow) throw new BizError(t('notExistUser'));
		if (userRow.status === userConst.status.BAN) throw new BizError(t('isBanUser'));
		await twoFactorService.verify(c, userId, code);
		return { token: await this.createSession(c, userRow) };
	},

	async createSession(c, userRow) {
		const uuid = uuidv4();
		const jwt = await JwtUtils.generateToken(c,{ userId: userRow.userId, token: uuid });

		let authInfo = await c.env.kv.get(KvConst.AUTH_INFO + userRow.userId, { type: 'json' });

		if (authInfo && (authInfo.user.email === userRow.email)) {

			if (authInfo.tokens.length > 10) {
				authInfo.tokens.shift();
			}

			authInfo.tokens.push(uuid);
			authInfo.user = toSessionUser(userRow);

		} else {

			authInfo = {
				tokens: [],
				user: toSessionUser(userRow),
				refreshTime: dayjs().toISOString()
			};

			authInfo.tokens.push(uuid);

		}

		sessionService.remember(c, authInfo, uuid);

		await userService.updateUserInfo(c, userRow.userId);

		const loginKey = KvConst.AUTH_INFO + userRow.userId;
		await c.env.kv.put(loginKey, JSON.stringify(authInfo), { expirationTtl: constant.TOKEN_EXPIRE });
		kvCache.set(loginKey, authInfo, TTL.AUTH);  // warm cache immediately after login
		return jwt;
	},

	async changePassword(c, params = {}) {
		const email = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
		const currentPassword = typeof params.currentPassword === 'string' ? params.currentPassword : '';
		const newPassword = typeof params.newPassword === 'string' ? params.newPassword : '';

		if (!verifyUtils.isEmail(email) || !currentPassword || !newPassword) {
			throw new BizError(t('passwordChangeInvalid'), 400);
		}

		if (newPassword.length < PASSWORD_MIN_LENGTH) {
			throw new BizError(t('pwdMinLength'), 400);
		}

		if (newPassword.length > PASSWORD_MAX_LENGTH) {
			throw new BizError(t('pwdLengthLimit'), 400);
		}

		if (newPassword === currentPassword) {
			throw new BizError(t('passwordChangeSame'), 400);
		}

		const attemptKey = `${KvConst.PASSWORD_CHANGE_ATTEMPT}${reqUtils.getIp(c)}:${email}`;
		const attempts = Number(await c.env.kv.get(attemptKey) || 0);
		if (attempts >= PASSWORD_CHANGE_LIMIT) {
			throw new BizError(t('passwordChangeRateLimit'), 429);
		}

		const userRow = await userService.selectByEmailIncludeDel(c, email);
		const validUser = userRow
			&& userRow.isDel !== isDel.DELETE
			&& userRow.status !== userConst.status.BAN
			&& await cryptoUtils.verifyPassword(currentPassword, userRow.salt, userRow.password);

		if (!validUser) {
			await c.env.kv.put(attemptKey, String(attempts + 1), { expirationTtl: PASSWORD_CHANGE_WINDOW_SECONDS });
			throw new BizError(t('passwordChangeInvalid'), 400);
		}

		if (await twoFactorService.isEnabled(c, userRow.userId)) {
			if (!params.code) throw new BizError(t('twoFactorCodeNeeded'), 428);
			await twoFactorService.verify(c, userRow.userId, params.code);
		}

		await userService.setPwd(c, { password: newPassword, userId: userRow.userId });
		await c.env.kv.delete(attemptKey);
	},

	async logout(c, userId) {
		const token = await userContext.getToken(c);
		const logoutKey = KvConst.AUTH_INFO + userId;
		// Read from KV directly on logout to ensure accuracy
		const authInfo = await c.env.kv.get(logoutKey, { type: 'json' });
		if (!authInfo) return;
		const index = authInfo.tokens.findIndex(item => item === token);
		if (index > -1) authInfo.tokens.splice(index, 1);
		if (authInfo.sessions) delete authInfo.sessions[token];
		await c.env.kv.put(logoutKey, JSON.stringify(authInfo), { expirationTtl: constant.TOKEN_EXPIRE });
		kvCache.set(logoutKey, authInfo, TTL.AUTH);  // update cache so revocation is immediate
	}

};

export default loginService;
