import app from '../hono/hono';
import loginService from '../service/login-service';
import result from '../model/result';
import userContext from '../security/user-context';

app.post('/login', async (c) => {
	return c.json(result.ok(await loginService.login(c, await c.req.json())));
});

// Second step: the ticket from the first one plus a code.
app.post('/login/twoFactor', async (c) => {
	return c.json(result.ok(await loginService.loginTwoFactor(c, await c.req.json())));
});

app.post('/login/changePassword', async (c) => {
	await loginService.changePassword(c, await c.req.json());
	return c.json(result.ok());
});

app.post('/register', async (c) => {
	const jwt = await loginService.register(c, await c.req.json());
	return c.json(result.ok(jwt));
});

app.delete('/logout', async (c) => {
	await loginService.logout(c, userContext.getUserId(c));
	return c.json(result.ok());
});
