import { bump } from './ops-metrics';
import orm from '../entity/orm';
import scheduledEmail from '../entity/scheduled-email';
import { and, eq, desc, lte } from 'drizzle-orm';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import accountService from './account-service';
import emailService, { schedAttPrefix } from './email-service';
import r2Service from './r2-service';
import fileUtils from '../utils/file-utils';

const STATUS = {
	PENDING: 'pending',
	PROCESSING: 'processing',
	SENT: 'sent',
	FAILED: 'failed',
	CANCELLED: 'cancelled',
};

const MAX_ATTEMPTS = 3;
// A failed attempt is retried this many minutes later (cron runs every
// minute — see index.js's scheduled() dispatch — so this is purely to avoid
// hammering a transiently-failing send provider every single minute).
const RETRY_DELAY_MINUTES = 5;
// Minimum lead time — just enough to guarantee create()'s response reaches
// the client before the row could possibly already be due. Low on purpose:
// Undo Send (mail-vue/src/layout/write/index.vue) reuses this exact API
// with delays as short as 5s, so this can't be the 30s+ margin a "pick a
// future date" scheduler would want.
const MIN_LEAD_SECONDS = 3;
// Cloudflare Cron Triggers can't fire more often than once a minute, which
// is far too coarse for Undo Send's 5-30s grace window. For any delay under
// this threshold, create() arms a Durable Object alarm (src/durable/
// scheduled-send-alarm.js) for real sub-minute precision — NOT a
// ctx.waitUntil()+setTimeout timer. That pattern was tried first and
// rejected: waitUntil() only extends the current isolate's life for
// in-flight async work, it is not a wall-clock delay guarantee, and
// Cloudflare gives no SLA that an isolate stays alive for a fixed 5-30s
// window — it can be evicted/recycled between requests (memory pressure,
// low traffic, a redeploy) with no error and no retry, silently losing the
// pending timer. A DO alarm is durably persisted by the platform and is
// delivered even if the Worker that armed it is long gone, with automatic
// retry on failure. The once-a-minute cron (processDue in index.js) still
// remains as a backstop (e.g. if the DO binding is unavailable in some
// environment) — claimAndProcessById()'s atomic claim means the alarm and
// the cron racing is always safe, never a double-send.
//
// Every scheduled send now arms an alarm, however far ahead, so the cron
// (which runs every 5 minutes to save Worker invocations on the free plan)
// is only the backstop and a "send at 09:00" still leaves at 09:00.
const FAST_PATH_THRESHOLD_MS = Number.POSITIVE_INFINITY;

async function assertOwnedAccount(c, accountId, userId) {
	const accountRow = await accountService.selectById(c, accountId);
	if (!accountRow) throw new BizError(t('senderAccountNotExist'));
	if (accountRow.userId === userId) return;
	const shared = await c.env.db
		.prepare('SELECT id FROM account_share WHERE account_id = ? AND user_id = ?')
		.bind(accountId, userId).first();
	if (!shared) throw new BizError(t('sendEmailNotCurUser'));
}

async function storeAttachments(c, userId, attachments) {
	const refs = [];
	for (const att of attachments || []) {
		if (!att) continue;
		if (!att.content) { refs.push(att); continue; }
		const { content, ...rest } = att;
		const bytes = fileUtils.base64ToUint8Array(String(content).replace(/^data:[^,]*,/, '').replace(/\s+/g, ''));
		const key = schedAttPrefix(userId) + crypto.randomUUID() + fileUtils.getExtFileName(att.filename || '');
		await r2Service.putObj(c, key, bytes, { contentType: att.contentType || att.type || 'application/octet-stream' });
		refs.push({ ...rest, size: rest.size ?? bytes.length, schedAttKey: key });
	}
	return refs;
}

// Deletes the stored attachments of a row that will not be sent again.
async function releaseAttachments(c, row) {
	let payload;
	try { payload = JSON.parse(row?.payload || '{}'); } catch { return; }
	const prefix = schedAttPrefix(row.userId ?? row.user_id);
	for (const att of payload.attachments || []) {
		if (!att?.schedAttKey || !String(att.schedAttKey).startsWith(prefix)) continue;
		try {
			await r2Service.delete(c, att.schedAttKey);
		} catch (e) {
			console.error('release scheduled attachment failed', att.schedAttKey, e);
		}
	}
}

const scheduledEmailService = {

	async create(c, params, userId) {
		const { accountId, scheduledAt, timezone } = params;

		if (!accountId) throw new BizError(t('senderAccountNotExist'));
		await assertOwnedAccount(c, accountId, userId);

		if (!scheduledAt) throw new BizError('scheduledAt is required', 400);
		const scheduledMs = Date.parse(scheduledAt.replace(' ', 'T') + 'Z');
		if (Number.isNaN(scheduledMs)) throw new BizError('scheduledAt is not a valid date', 400);
		if (scheduledMs < Date.now() + MIN_LEAD_SECONDS * 1000) {
			throw new BizError(t('scheduleTooSoon') || 'Scheduled time must be in the future', 400);
		}

		// Persist exactly the shape emailService.send() expects — processDue()
		// replays this verbatim, so validation of recipients/subject/content
		// happens for real at send() time, not duplicated here.
		const payload = {
			accountId,
			name: params.name,
			sendType: params.sendType,
			emailId: params.emailId,
			receiveEmail: params.receiveEmail || [],
			cc: params.cc || [],
			bcc: params.bcc || [],
			text: params.text,
			content: params.content,
			subject: params.subject,
			separate: !!params.separate,
			requestReceipt: !!params.requestReceipt,
			followUpDays: Number(params.followUpDays) || 0,
			// Referenced attachments (forwarded, or kept with a draft) are loaded
			// now: the draft they came from is deleted once this is scheduled.
			// D1 rows top out at 2 MB, so the bytes go to object storage and
			// the row keeps a reference (send() loads them back).
			attachments: await storeAttachments(c, userId,
				await emailService.resolveForwardedAttachments(c, params.attachments || [], userId)),
		};

		const row = await orm(c).insert(scheduledEmail).values({
			userId,
			accountId,
			payload: JSON.stringify(payload),
			scheduledAt,
			timezone: timezone || '',
			status: STATUS.PENDING,
		}).returning().get();

		const delayMs = scheduledMs - Date.now();
		if (delayMs <= FAST_PATH_THRESHOLD_MS) {
			await this.armAlarm(c, row.id, Date.now() + delayMs);
		}

		return this.toClient(row);
	},

	// Arms a Durable Object alarm for precise short-delay dispatch (Undo
	// Send and any other sub-2-minute schedule) — see FAST_PATH_THRESHOLD_MS
	// and the comment on it for why this is a DO alarm and not a
	// waitUntil()+setTimeout. One DO instance per scheduled_email row
	// (idFromName keyed on the row id), so arming is idempotent — rescheduling
	// just overwrites that instance's alarm time.
	//
	// Deliberately swallows errors: arming is an optimization for precision,
	// not the correctness mechanism — if the DO binding is missing (e.g. a
	// local/test environment that doesn't declare it) or the call fails for
	// any other reason, the row is still fully correct and durable as a
	// plain 'pending' row; the once-a-minute cron backstop will pick it up.
	async armAlarm(c, id, whenMs) {
		if (!c.env.SCHEDULED_SEND_ALARM) return;
		try {
			const stub = c.env.SCHEDULED_SEND_ALARM.get(c.env.SCHEDULED_SEND_ALARM.idFromName('scheduled-email-' + id));
			await stub.fetch('https://scheduled-send-alarm/arm', {
				method: 'POST',
				body: JSON.stringify({ scheduledEmailId: id, whenMs }),
			});
		} catch (e) {
			console.error('failed to arm scheduled-send alarm, cron backstop will still catch it', id, e.message);
		}
	},

	// Clears a previously-armed alarm for this row (reschedule() out of the
	// fast path, or any other case where an existing alarm must not fire).
	// Same swallow-errors reasoning as armAlarm(): claimAndProcessById()'s
	// scheduledAt<=now guard means a stray alarm that fires anyway is a safe
	// no-op, not an early send, so a failed disarm call is not a correctness
	// problem, just a missed optimization.
	async disarmAlarm(c, id) {
		if (!c.env.SCHEDULED_SEND_ALARM) return;
		try {
			const stub = c.env.SCHEDULED_SEND_ALARM.get(c.env.SCHEDULED_SEND_ALARM.idFromName('scheduled-email-' + id));
			await stub.fetch('https://scheduled-send-alarm/disarm', {
				method: 'POST',
				body: JSON.stringify({ action: 'disarm' }),
			});
		} catch (e) {
			console.error('failed to disarm scheduled-send alarm', id, e.message);
		}
	},

	// Claims the row (pending -> processing) then sends it, scoped only to
	// the id — used by the DO alarm handler, which has no userId context of
	// its own to also check against (sendNow()/cancel() etc. additionally
	// scope by userId since those are invoked from an authenticated API
	// request; the alarm is a purely internal trigger for a row that was
	// already ownership-checked back when it was created).
	async claimAndProcessById(c, id) {
		// scheduledAt<=now is a defense-in-depth backstop, not the primary
		// mechanism — reschedule() is responsible for keeping this row's DO
		// alarm in sync with its current scheduledAt (re-arming to the new
		// time, or disarming if the row left the fast path). This guard means
		// that even if that ever falls out of sync (a disarm call silently
		// failing, some other edge case), a stale alarm firing early can only
		// ever be a no-op here, never an early send — same time filter
		// processDue()'s cron path already applies.
		const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
		const claimed = await orm(c).update(scheduledEmail)
			.set({ status: STATUS.PROCESSING, updateTime: new Date().toISOString() })
			.where(and(
				eq(scheduledEmail.id, Number(id)),
				eq(scheduledEmail.status, STATUS.PENDING),
				lte(scheduledEmail.scheduledAt, nowIso)
			))
			.returning().get();
		if (!claimed) return null;
		return this.processOne(c, claimed);
	},

	async list(c, userId) {
		const rows = await orm(c).select().from(scheduledEmail)
			.where(eq(scheduledEmail.userId, userId))
			.orderBy(desc(scheduledEmail.scheduledAt))
			.limit(200)
			.all();
		return rows.map(row => this.toClient(row));
	},

	async cancel(c, id, userId) {
		const result = await orm(c).update(scheduledEmail)
			.set({ status: STATUS.CANCELLED, updateTime: new Date().toISOString() })
			.where(and(
				eq(scheduledEmail.id, Number(id)),
				eq(scheduledEmail.userId, userId),
				eq(scheduledEmail.status, STATUS.PENDING)
			))
			.returning().get();
		if (!result) throw new BizError(t('scheduleNotCancellable') || 'This scheduled email can no longer be cancelled', 400);
		await releaseAttachments(c, result);
		return this.toClient(result);
	},

	async reschedule(c, id, userId, { scheduledAt, timezone }) {
		if (!scheduledAt) throw new BizError('scheduledAt is required', 400);
		const scheduledMs = Date.parse(scheduledAt.replace(' ', 'T') + 'Z');
		if (Number.isNaN(scheduledMs) || scheduledMs < Date.now() + MIN_LEAD_SECONDS * 1000) {
			throw new BizError(t('scheduleTooSoon') || 'Scheduled time must be in the future', 400);
		}

		const result = await orm(c).update(scheduledEmail)
			.set({ scheduledAt, timezone: timezone || '', updateTime: new Date().toISOString() })
			.where(and(
				eq(scheduledEmail.id, Number(id)),
				eq(scheduledEmail.userId, userId),
				eq(scheduledEmail.status, STATUS.PENDING)
			))
			.returning().get();
		if (!result) throw new BizError(t('scheduleNotCancellable') || 'This scheduled email can no longer be edited', 400);

		// Any DO alarm armed for the OLD scheduledAt (by create() or an
		// earlier reschedule()) still targets that old time and, left alone,
		// would fire then — the row is still 'pending', so without this it
		// would be sent early instead of at the newly-chosen time. armAlarm()
		// targets the same DO instance (idFromName is keyed on this row's id)
		// so re-arming simply overwrites the stale alarm; moving out of the
		// fast path disarms it instead so nothing fires before the cron
		// backstop's next pass.
		const delayMs = scheduledMs - Date.now();
		if (delayMs <= FAST_PATH_THRESHOLD_MS) {
			await this.armAlarm(c, id, Date.now() + delayMs);
		} else {
			await this.disarmAlarm(c, id);
		}

		return this.toClient(result);
	},

	// Claims the row (pending -> processing, scoped to this owner) then sends
	// it immediately, bypassing the wait. Uses the exact same processOne()
	// path as the cron so success/failure handling can't drift between the
	// two triggers.
	async sendNow(c, id, userId) {
		const claimed = await orm(c).update(scheduledEmail)
			.set({ status: STATUS.PROCESSING, updateTime: new Date().toISOString() })
			.where(and(
				eq(scheduledEmail.id, Number(id)),
				eq(scheduledEmail.userId, userId),
				eq(scheduledEmail.status, STATUS.PENDING)
			))
			.returning().get();
		if (!claimed) throw new BizError(t('scheduleNotCancellable') || 'This scheduled email can no longer be sent', 400);

		const result = await this.processOne(c, claimed);
		if (result.status === STATUS.FAILED) {
			throw new BizError(result.lastError || 'Send failed', 502);
		}
		return this.toClient(result);
	},

	// Cron entry point (index.js scheduled() dispatches here every minute).
	// Claim is a single atomic UPDATE...RETURNING scoped to status='pending'
	// AND scheduled_at<=now, so two overlapping cron invocations (or a manual
	// sendNow() racing the cron) can never both claim the same row — whichever
	// UPDATE commits first flips status away from 'pending', and the other's
	// WHERE clause simply matches nothing.
	async processDue(c) {
		const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
		let results;
		try {
			({ results } = await c.env.db.prepare(
				`UPDATE scheduled_email SET status = ?, update_time = CURRENT_TIMESTAMP
				 WHERE status = ? AND scheduled_at <= ?
				 RETURNING *`
			).bind(STATUS.PROCESSING, STATUS.PENDING, nowIso).all());
		} catch (e) {
			// Only expected if this cron fires before migrations/
			// 0001_scheduled_email.sql has been applied (wrong deploy order —
			// see migrations/README.md's rollout checklist, which applies
			// migrations before deploying the Worker specifically to avoid
			// this). Logs and backs off rather than throwing every minute.
			console.error('scheduled-email processDue: table unavailable (migration not yet applied?)', e.message);
			return { processed: 0, error: e.message };
		}

		if (!results || results.length === 0) return { processed: 0 };

		for (const row of results) {
			try {
				await this.processOne(c, this.fromRow(row));
			} catch (e) {
				console.error('scheduled-email processDue: unhandled error for row', row.id, e);
			}
		}

		return { processed: results.length };
	},

	// Shared by processDue() and sendNow() — actually performs the send and
	// records the outcome. `row` must already be claimed (status=processing).
	async processOne(c, row) {
		let payload;
		try {
			payload = JSON.parse(row.payload);
		} catch (e) {
			return this.finalize(c, row, { status: STATUS.FAILED, lastError: 'Corrupt payload: ' + e.message });
		}

		try {
			const sent = await emailService.send(c, payload, row.userId);
			return this.finalize(c, row, {
				status: STATUS.SENT,
				sentTime: new Date().toISOString(),
				resultEmailId: sent?.[0]?.emailId ?? null,
			});
		} catch (e) {
			const attemptCount = row.attemptCount + 1;
			const canRetry = attemptCount < MAX_ATTEMPTS;
			if (canRetry) {
				const retryAt = new Date(Date.now() + RETRY_DELAY_MINUTES * 60 * 1000)
					.toISOString().slice(0, 19).replace('T', ' ');
				return this.finalize(c, row, {
					status: STATUS.PENDING,
					attemptCount,
					lastError: e.message,
					scheduledAt: retryAt,
				});
			}
			return this.finalize(c, row, { status: STATUS.FAILED, attemptCount, lastError: e.message });
		}
	},

	async finalize(c, row, patch) {
		if (patch.status === STATUS.SENT) bump('mail.scheduled_sent');
		if (patch.status === STATUS.FAILED) bump('mail.scheduled_failed');
		if (patch.status === STATUS.PENDING && patch.attemptCount) bump('mail.scheduled_retry');
		const result = await orm(c).update(scheduledEmail)
			.set({ ...patch, updateTime: new Date().toISOString() })
			.where(eq(scheduledEmail.id, row.id))
			.returning().get();
		if (patch.status === STATUS.SENT || patch.status === STATUS.FAILED) {
			await releaseAttachments(c, result || row);
		}
		return result;
	},

	// D1's raw `.prepare().all()` (used by the atomic claim query in
	// processDue, since drizzle has no portable UPDATE...RETURNING-with-
	// multiple-rows helper) returns snake_case columns — normalize to the
	// same camelCase shape drizzle rows already have everywhere else in this
	// file, so processOne()/finalize() don't need two code paths.
	fromRow(row) {
		return {
			id: row.id,
			userId: row.user_id,
			accountId: row.account_id,
			payload: row.payload,
			scheduledAt: row.scheduled_at,
			timezone: row.timezone,
			status: row.status,
			attemptCount: row.attempt_count,
			lastError: row.last_error,
			createTime: row.create_time,
			updateTime: row.update_time,
			sentTime: row.sent_time,
			resultEmailId: row.result_email_id,
		};
	},

	// Client-facing shape: summarized from the stored payload (to/subject)
	// rather than exposing the raw JSON blob (which may carry base64
	// attachment content — no reason to round-trip that to the Scheduled list UI).
	toClient(row) {
		let summary = {};
		try {
			const p = JSON.parse(row.payload);
			summary = {
				receiveEmail: p.receiveEmail,
				cc: p.cc,
				bcc: p.bcc,
				subject: p.subject,
				attachmentCount: (p.attachments || []).length,
				sendType: p.sendType,
			};
		} catch {}
		return {
			id: row.id,
			accountId: row.accountId,
			scheduledAt: row.scheduledAt,
			timezone: row.timezone,
			status: row.status,
			attemptCount: row.attemptCount,
			lastError: row.lastError,
			createTime: row.createTime,
			sentTime: row.sentTime,
			resultEmailId: row.resultEmailId,
			...summary,
		};
	},

	// "Edit" = atomically cancel the pending row and hand back its full
	// send() payload (including attachments) so Compose can reopen with
	// everything intact — the user then re-submits as a fresh send/schedule
	// rather than this API trying to support in-place partial edits. Atomic
	// so a concurrent cron tick can't fire the row out from under the user
	// mid-edit (same claim pattern as sendNow()).
	async beginEdit(c, id, userId) {
		const claimed = await orm(c).update(scheduledEmail)
			.set({ status: STATUS.CANCELLED, updateTime: new Date().toISOString() })
			.where(and(
				eq(scheduledEmail.id, Number(id)),
				eq(scheduledEmail.userId, userId),
				eq(scheduledEmail.status, STATUS.PENDING)
			))
			.returning().get();
		if (!claimed) throw new BizError(t('scheduleNotCancellable') || 'This scheduled email can no longer be edited', 400);
		let payload;
		try { payload = JSON.parse(claimed.payload); } catch { payload = {}; }
		// Compose gets the bytes back; the stored copies are no longer needed.
		payload.attachments = await emailService.resolveForwardedAttachments(c, payload.attachments || [], userId);
		await releaseAttachments(c, claimed);
		return { id: claimed.id, scheduledAt: claimed.scheduledAt, timezone: claimed.timezone, ...payload };
	},

};

export default scheduledEmailService;
