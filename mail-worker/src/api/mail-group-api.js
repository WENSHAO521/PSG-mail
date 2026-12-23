import app from '../hono/hono';
import result from '../model/result';
import mailGroupService from '../service/mail-group-service';

app.get('/mailGroup/list', async (c) => {
	return c.json(result.ok(await mailGroupService.list(c)));
});

app.post('/mailGroup/save', async (c) => {
	return c.json(result.ok(await mailGroupService.save(c, await c.req.json())));
});

app.delete('/mailGroup/delete', async (c) => {
	await mailGroupService.remove(c, c.req.query('groupId'));
	return c.json(result.ok());
});
