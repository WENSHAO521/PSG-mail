import http from '@/axios/index.js';
import { withUnreadRefresh } from '@/utils/unread-counts.js';
import { useNotificationStore } from '@/store/notification.js';

export function emailList(accountId, allReceive, emailId, timeSort, size, type, unread = 0) {
    return http.get('/email/list', {params: {accountId, allReceive, emailId, timeSort, size, type, unread}})
}

export function emailDelete(emailIds) {
    return withUnreadRefresh(http.delete('/email/delete?emailIds=' + emailIds))
}

export function emailLatest(emailId, accountId, allReceive) {
    return http.get('/email/latest', {params: {emailId, accountId, allReceive}, noMsg: true, timeout: 35 * 1000})
}

// Single-email fetch used by the new-mail sync path — Firebase/native push
// payloads only carry { emailId, accountId }, so the client fetches the full
// row here before inserting it into the Inbox.
export function emailDetail(emailId) {
    return http.get('/email/detail', {params: {emailId}, noMsg: true})
}

// Everything the reader shows around an opened mail: conversation, follow-up,
// unsubscribe, read receipt, invitation and block state.
export function emailContext(emailId) {
    return http.get('/email/context', {params: {emailId}, noMsg: true})
}

export function emailUnsubscribe(emailId) {
    return http.post('/email/unsubscribe', {emailId})
}

export function emailReceipt(emailId, send) {
    return http.post('/email/receipt', {emailId, send})
}

// status: ACCEPTED | TENTATIVE | DECLINED
export function emailInviteReply(emailId, status) {
    return http.post('/email/invite-reply', {emailId, status})
}

// days: 1–30, or 0 to cancel the reminder.
export function emailFollowUp(emailId, days) {
    return http.put('/email/follow-up', {emailId, days})
}

export function emailSearch(query, accountId, allReceive, cursor, size) {
    return http.post('/email/search', {query, accountId, allReceive, cursor, size}, {noMsg: true})
}

export function emailRead(emailIds) {
    // A mail read anywhere clears its bell notification too (the bell kept
    // counting mail that had already been opened).
    // The server clears the matching notifications in this same request,
    // so the bell is updated locally with no second request.
    try { useNotificationStore().markRead(emailIds, { server: false }) } catch {}
    return withUnreadRefresh(http.put('/email/read', {emailIds}))
}

export function emailMarkSpam(emailIds) {
    return withUnreadRefresh(http.put('/email/spam', {emailIds: emailIds.join(',')}))
}

export function emailUnmarkSpam(emailIds) {
    return withUnreadRefresh(http.put('/email/unspam', {emailIds: emailIds.join(',')}))
}

export function emailSpamVerdict(emailId) {
    return http.get('/email/spam/verdict', {params: {emailId}})
}

export function emailSpamList(accountId, allReceive, emailId, size) {
    return http.get('/email/spam/list', {params: {accountId, allReceive, emailId, size}})
}

export function emailArchive(emailIds) {
    return withUnreadRefresh(http.put('/email/archive', {emailIds: emailIds.join(',')}))
}

export function emailUnarchive(emailIds) {
    return withUnreadRefresh(http.put('/email/unarchive', {emailIds: emailIds.join(',')}))
}

export function emailArchiveList(accountId, allReceive, emailId, size) {
    return http.get('/email/archive/list', {params: {accountId, allReceive, emailId, size}})
}

export function emailReadAll(accountId, allReceive) {
    return withUnreadRefresh(http.put('/email/read-all', {accountId, allReceive}))
}

export function emailUnread(emailIds) {
    return withUnreadRefresh(http.put('/email/unread', {emailIds}))
}

export function emailRestore(emailIds) {
    return withUnreadRefresh(http.put('/email/restore', {emailIds: emailIds.join(',')}))
}

export function emailTrashList(accountId, allReceive, emailId, size) {
    return http.get('/email/trash/list', {params: {accountId, allReceive, emailId, size}})
}

export function emailEmptyFolder(folder, accountId, allReceive) {
    return http.delete('/email/empty-folder', {params: {folder, accountId, allReceive}, noMsg: true})
}

export function emailPermanentDelete(emailIds) {
    return http.delete('/email/permanent-delete?emailIds=' + emailIds)
}

export function emailSend(form,progress) {
    return http.post('/email/send', form,{
        onUploadProgress: (e) => {
            progress(e)
        },
        noMsg: true
    })
}

export function emailSchedule(form) {
    return http.post('/email/schedule', form, { noMsg: true })
}

export function emailScheduleList() {
    return http.get('/email/schedule/list')
}

export function emailScheduleCancel(id) {
    return http.put(`/email/schedule/${id}/cancel`)
}

export function emailScheduleReschedule(id, scheduledAt, timezone) {
    return http.put(`/email/schedule/${id}/reschedule`, { scheduledAt, timezone })
}

export function emailScheduleSendNow(id) {
    return http.post(`/email/schedule/${id}/send-now`, null, { noMsg: true })
}

export function emailScheduleEdit(id) {
    return http.post(`/email/schedule/${id}/edit`, null, { noMsg: true })
}
export function emailSnooze(emailIds, until) {
    return withUnreadRefresh(http.put('/email/snooze', {emailIds: emailIds.join(','), until}))
}

export function emailUnsnooze(emailIds) {
    return withUnreadRefresh(http.put('/email/unsnooze', {emailIds: emailIds.join(',')}))
}

export function emailSnoozeList(emailId, size) {
    return http.get('/email/snooze/list', {params: {emailId, size}})
}

export function emailImport(accountId, content) {
    return http.post('/email/import', {accountId, content}, {noMsg: true, timeout: 120 * 1000})
}
