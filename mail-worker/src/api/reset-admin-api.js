import { maintenanceThrottleKeys, assertLoginAllowed, recordLoginFailure } from '../service/login-throttle';
import app from '../hono/hono';
import result from '../model/result';
import BizError from '../error/biz-error';
import twoFactorService from '../service/two-factor-service';
import userService from '../service/user-service';
import timingSafeEqual from '../utils/secure-compare';

// Recovery endpoint for when the admin account is locked out — the secret
// itself is the credential (same pattern as /init), so this must stay in
// security.js's `exclude` list rather than requiring a normal JWT. A
// logged-in-admin+RBAC gate isn't an option here: the whole point of this
// endpoint is recovering access when the admin *can't* log in, so it's kept
// as disaster recovery, gated by maintenance_secret — a credential
// independent of jwt_secret (see mail-worker/src/init/init.js for the same
// split, and the deploy workflow's MAINTENANCE_SECRET handling). Read from
// a header, not a URL path segment (/reset-admin/:secret used to) — a
// secret in the URL can land in request/proxy/observability logs even over
// HTTPS, a header does not.
app.post('/reset-admin', async (c) => {
	const auth = c.req.header('Authorization') || '';
	const secret = auth.startsWith('Bearer ') ? auth.slice(7) : '';

	const throttle = await maintenanceThrottleKeys(c);
	const counts = await assertLoginAllowed(c, throttle);

	if (!secret || !timingSafeEqual(secret, c.env.maintenance_secret)) {
		await recordLoginFailure(c, throttle, counts);
		throw new BizError('secret mismatch', 401);
	}

	const { password } = await c.req.json();

	if (!password || password.length < 8) {
		throw new BizError('password must be at least 8 characters', 400);
	}

	const adminRow = await userService.selectByEmail(c, c.env.admin);

	if (!adminRow) {
		throw new BizError('admin user not found', 404);
	}

	await userService.setPwd(c, { password, userId: adminRow.userId });
	// Recovery also covers a lost authenticator app.
	await twoFactorService.reset(c, adminRow.userId);

	return c.json(result.ok());
});
