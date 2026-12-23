import BizError from '../error/biz-error';
import constant from '../const/constant';
import jwtUtils from '../utils/jwt-utils';
import KvConst from '../const/kv-const';
import kvCache, { TTL } from '../cache/kv-cache';
import dayjs from 'dayjs';
import userService from '../service/user-service';
import permService from '../service/perm-service';
import { t } from '../i18n/i18n'
import app from '../hono/hono';
import { bump } from '../service/ops-metrics';
import { toSessionUser } from '../utils/session-user';
import { isDel, userConst } from '../const/entity-const';
import externalApiKeyService from '../service/external-api-key-service';

const exclude = [
	'/login',
	'/register',
	'/oss',
	'/setting/websiteConfig',
	'/webhooks',
	'/init',
	'/reset-admin',
	'/public/genToken',
	'/telegram',
	'/oauth',
	'/backup/oauth',
	'/csp-report',
];

const requirePerms = [
	'/email/send',
	'/email/delete',
	'/email/empty-folder',
	'/account/list',
	'/account/delete',
	'/account/add',
	'/my/delete',
	'/analysis/echarts',
	'/role/add',
	'/role/list',
	'/role/delete',
	'/role/tree',
	'/role/set',
	'/role/setDefault',
	'/allEmail/list',
	'/allEmail/delete',
	'/allEmail/batchDelete',
	'/allEmail/latest',
	// No role permission maps here on purpose: only the super admin passes (/claim also covers /claimTargets).
	'/allEmail/claim',
	'/setting/setBackground',
	'/setting/deleteBackground',
	'/setting/set',
	'/setting/query',
	'/setting/setBlacklist',
	'/setting/providerUsage',
	'/setting/storageAudit',
	'/setting/opsMetrics',
	'/setting/credentialStatus',
	'/setting/credentialMigrate',
	'/setting/alibaba/testConnection',
	'/setting/alibaba/testNotification',
	'/user/delete',
	'/user/setPwd',
	'/user/resetTwoFactor',
	'/user/setStatus',
	'/user/setType',
	'/user/list',
	'/user/restore',
	'/user/resetSendCount',
	'/user/add',
	'/user/deleteAccount',
	'/user/allAccount',
	'/user/setName',
	'/regKey/add',
	'/regKey/list',
	'/regKey/delete',
	'/regKey/clearNotUse',
	'/regKey/history',
	'/mailGroup/list',
	'/mailGroup/save',
	'/mailGroup/delete'
];

const premKey = {
	'email:delete': ['/email/delete', '/email/empty-folder'],
	'email:send': ['/email/send'],
	'account:add': ['/account/add'],
	'account:query': ['/account/list'],
	'account:delete': ['/account/delete'],
	'my:delete': ['/my/delete'],
	'role:add': ['/role/add'],
	'role:set': ['/role/set','/role/setDefault'],
	'role:query': ['/role/list', '/role/tree'],
	'role:delete': ['/role/delete'],
	'user:query': ['/user/list','/user/allAccount','/mailGroup/list'],
	'user:add': ['/user/add','/mailGroup/save','/mailGroup/delete'],
	'user:reset-send': ['/user/resetSendCount'],
	'user:set-pwd': ['/user/setPwd', '/user/resetTwoFactor'],
	'user:set-status': ['/user/setStatus', '/user/restore'],
	'user:set-type': ['/user/setType'],
	'user:delete': ['/user/delete','/user/deleteAccount'],
	'user:set-name': ['/user/setName'],
	'all-email:query': ['/allEmail/list','/allEmail/latest'],
	'all-email:delete': ['/allEmail/delete','/allEmail/batchDelete'],
	'setting:query': ['/setting/query', '/setting/providerUsage', '/setting/storageAudit', '/setting/opsMetrics', '/setting/credentialStatus'],
	'setting:set': ['/setting/set', '/setting/setBackground','/setting/deleteBackground','/setting/setBlacklist','/setting/alibaba/testConnection','/setting/alibaba/testNotification', '/setting/credentialMigrate'],
	'analysis:query': ['/analysis/echarts'],
	'reg-key:add': ['/regKey/add'],
	'reg-key:query': ['/regKey/list','/regKey/history'],
	'reg-key:delete': ['/regKey/delete','/regKey/clearNotUse'],
};

app.use('*', async (c, next) => {

	const path = c.req.path;

	// Match on a path-segment boundary: a bare startsWith would also exempt e.g. /testing or /login-admin.
	const isExcluded = exclude.some(item => path === item || path.startsWith(item + '/'));

	if (isExcluded) {
		return await next();
	}

	if (path.startsWith('/public')) {

		const userPublicToken = await c.env.kv.get(KvConst.PUBLIC_KEY);
		const publicToken = c.req.header(constant.TOKEN_HEADER);
		if (publicToken !== userPublicToken) {
			bump('auth.public_token_rejected');
			throw new BizError(t('publicTokenFail'), 401);
		}
		return await next();
	}

	if (path.startsWith('/openapi')) {

		const apiKey = c.req.header('X-Api-Key');
		const userId = apiKey ? await externalApiKeyService.verify(c, apiKey) : null;
		if (!userId) {
			bump('auth.api_key_rejected');
			throw new BizError(t('apiKeyInvalid'), 401);
		}

		// An API key must not outrank its owner: banned/deleted users are refused,
		// and send/delete keep the same role permission the JWT routes require.
		const ownerKey = 'apikey-owner:' + userId;
		let owner = kvCache.get(ownerKey);
		if (!owner) {
			const row = await userService.selectById(c, userId);
			if (!row || row.isDel === isDel.DELETE || row.status === userConst.status.BAN) {
				bump('auth.api_key_rejected');
			throw new BizError(t('apiKeyInvalid'), 401);
			}
			owner = { email: row.email };
			kvCache.set(ownerKey, owner, TTL.AUTH);
		}

		const needPerm = openapiPerm(path, c.req.method);
		if (needPerm && owner.email !== c.env.admin) {
			const permCacheKey = 'perm:' + userId;
			let permKeys = kvCache.get(permCacheKey);
			if (!permKeys) {
				permKeys = await permService.userPermKeys(c, userId);
				kvCache.set(permCacheKey, permKeys, TTL.PERM);
			}
			if (!permKeys.includes(needPerm)) {
				bump('authz.denied');
				throw new BizError(t('unauthorized'), 403);
			}
		}

		c.set('user', { userId });
		return await next();
	}


	const jwt = c.req.header(constant.TOKEN_HEADER);

	const result = await jwtUtils.verifyToken(c, jwt);

	if (!result) {
		bump('auth.session_invalid');
		throw new BizError(t('authExpired'), 401);
	}

	const { userId, token } = result;
	const authKey = KvConst.AUTH_INFO + userId;
	let authInfo = kvCache.get(authKey);
	if (!authInfo) {
		authInfo = await c.env.kv.get(authKey, { type: 'json' });
		if (authInfo) kvCache.set(authKey, authInfo, TTL.AUTH);
	}

	if (!authInfo) {
		bump('auth.session_invalid');
		throw new BizError(t('authExpired'), 401);
	}

	if (!authInfo.tokens.includes(token)) {
		bump('auth.session_invalid');
		throw new BizError(t('authExpired'), 401);
	}

	const permIndex = requirePerms.findIndex(item => {
		return path.startsWith(item);
	});

	if (permIndex > -1) {

		const permCacheKey = 'perm:' + userId
		let permKeys = kvCache.get(permCacheKey)
		if (!permKeys) {
			permKeys = await permService.userPermKeys(c, authInfo.user.userId)
			kvCache.set(permCacheKey, permKeys, TTL.PERM)
		}

		const userPaths = permKeyToPaths(permKeys);

		const userPermIndex = userPaths.findIndex(item => {
			return path.startsWith(item);
		});

		if (userPermIndex === -1 && authInfo.user.email !== c.env.admin) {
			bump('authz.denied');
				throw new BizError(t('unauthorized'), 403);
		}

	}

	const refreshTime = dayjs(authInfo.refreshTime).startOf('day');
	const nowTime = dayjs().startOf('day')

	// Sessions written by older versions embed the password hash; scrub them on first use.
	const legacyCredentials = 'password' in authInfo.user || 'salt' in authInfo.user;

	if (!nowTime.isSame(refreshTime) || legacyCredentials) {
		authInfo.user = toSessionUser(authInfo.user);
		authInfo.refreshTime = dayjs().toISOString();
		await userService.updateUserInfo(c, authInfo.user.userId);
		await c.env.kv.put(authKey, JSON.stringify(authInfo), { expirationTtl: constant.TOKEN_EXPIRE });
		kvCache.set(authKey, authInfo, TTL.AUTH);  // keep cache in sync
	}

	c.set('user',authInfo.user)

	return await next();
});

function openapiPerm(path, method) {
	if (path === '/openapi/send') return 'email:send';
	if (method === 'DELETE' || path === '/openapi/email/batch-delete') return 'email:delete';
	return null;
}

function permKeyToPaths(permKeys) {

	const paths = [];

	for (const key of permKeys) {
		const routeList = premKey[key];
		if (routeList && Array.isArray(routeList)) {
			paths.push(...routeList);
		}
	}
	return paths;
}
