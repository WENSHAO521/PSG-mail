import app from '../hono/hono';
import emailService from '../service/email-service';
import result from '../model/result';
import userContext from '../security/user-context';
import attService from '../service/att-service';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import importService from '../service/import-service';
import mailExtraService from '../service/mail-extra-service';
import followupService from '../service/followup-service';

app.get('/email/list', async (c) => {
	const data = await emailService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.get('/email/latest', async (c) => {
	const list = await emailService.latest(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

// Single-email fetch for the new-mail sync path (Firebase push carries only
// emailId/accountId; the client calls this to get the full row for Inbox
// display). Scoped to the caller's own/shared mail — see emailService.detail.
app.get('/email/detail', async (c) => {
	const row = await emailService.detail(c, c.req.query('emailId'), userContext.getUserId(c));
	if (!row) throw new BizError(t('emailNotExist'), 404);
	return c.json(result.ok(row));
});

app.delete('/email/delete', async (c) => {
	await emailService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.get('/email/attList', async (c) => {
	const attList = await attService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(attList));
});

app.post('/email/send', async (c) => {
	const email = await emailService.send(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(email));
});

app.put('/email/read', async (c) => {
	await emailService.read(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.get('/email/thread', async (c) => {
	const data = await emailService.thread(c, c.req.query('emailId'), userContext.getUserId(c));
	return c.json(result.ok(data));
})

// Thread, unsubscribe, read receipt, invitation, block and follow-up state of
// one opened mail, in a single request.
app.get('/email/context', async (c) => {
	const data = await mailExtraService.context(c, c.req.query('emailId'), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.post('/email/unsubscribe', async (c) => {
	const data = await mailExtraService.unsubscribe(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.post('/email/receipt', async (c) => {
	const data = await mailExtraService.receipt(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.post('/email/invite-reply', async (c) => {
	const data = await mailExtraService.replyInvite(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.put('/email/follow-up', async (c) => {
	const data = await followupService.set(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.get('/email/unread-counts', async (c) => {
	const data = await emailService.unreadCounts(c, userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.put('/email/read-all', async (c) => {
	await emailService.readAll(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/unread', async (c) => {
	await emailService.unread(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/spam', async (c) => {
	await emailService.markSpam(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/unspam', async (c) => {
	await emailService.unmarkSpam(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/archive', async (c) => {
	await emailService.archiveEmail(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/unarchive', async (c) => {
	await emailService.unarchiveEmail(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

// Import one .eml (base64) into one of the user's mailboxes.
app.post('/email/import', async (c) => {
	const data = await importService.importEml(c, userContext.getUserId(c), await c.req.json());
	return c.json(result.ok(data));
})

app.put('/email/snooze', async (c) => {
	await emailService.snooze(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.put('/email/unsnooze', async (c) => {
	await emailService.unsnooze(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.get('/email/snooze/list', async (c) => {
	const data = await emailService.snoozeList(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.get('/email/archive/list', async (c) => {
	const data = await emailService.archiveList(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.get('/email/spam/verdict', async (c) => {
	const data = await emailService.spamVerdict(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.get('/email/spam/list', async (c) => {
	const data = await emailService.spamList(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.put('/email/restore', async (c) => {
	await emailService.restore(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.get('/email/trash/list', async (c) => {
	const data = await emailService.trashList(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.delete('/email/permanent-delete', async (c) => {
	await emailService.permanentDelete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
})

app.delete('/email/empty-folder', async (c) => {
	const data = await emailService.emptyFolder(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
})

app.get('/email/export-eml/:emailId', async (c) => {
	const { filename, content } = await emailService.buildEml(c, c.req.param('emailId'), userContext.getUserId(c));
	return new Response(content, {
		headers: {
			'Content-Type': 'message/rfc822',
			'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`
		}
	});
})

