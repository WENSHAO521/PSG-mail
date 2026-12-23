import http from '@/axios/index.js';

export function loginUserInfo() {
    return http.get('/my/loginUserInfo')
}

export function resetPassword(currentPassword, password) {
    return http.put('/my/resetPassword', {currentPassword, password})
}

export function listSessions() {
    return http.get('/my/sessions')
}

export function signOutOtherSessions() {
    return http.delete('/my/sessions')
}

export function revokeSession(id) {
    return http.delete(`/my/sessions/${id}`)
}

export function userDelete() {
    return http.delete('/my/delete')
}

export function updateSignature(signature) {
    return http.put('/my/signature', { signature })
}

export function updateSignatures({ items, newId, replyId, bySender }) {
    return http.put('/my/signatures', { items, newId, replyId, bySender })
}

export function updateUndoSendSeconds(seconds) {
    return http.put('/my/undoSendSeconds', { seconds })
}

export function updateReplyFromReceived(enabled) {
    return http.put('/my/replyFromReceived', { enabled })
}

export function getDirectory() {
    return http.get('/my/directory')
}

export function saveAvatar(avatar) {
    return http.put('/my/avatar', { avatar }, { noMsg: true })
}

export function clearAvatar() {
    return http.delete('/my/avatar', { noMsg: true })
}

// Up to 50 addresses per call; returns { email: avatar | '' }.
export function getAvatarsByEmails(emails) {
    return http.post('/my/avatars', { emails }, { noMsg: true })
}

// provider: '' (system default) | 'google' | 'ai'; key omitted keeps it, '' removes it.
export function updateTranslatePref(provider, key) {
    return http.put('/my/translate', key === undefined ? { provider } : { provider, key })
}

export function twoFactorStatus() {
    return http.get('/my/twoFactor')
}

export function twoFactorSetup() {
    return http.post('/my/twoFactor/setup')
}

export function twoFactorEnable(code) {
    return http.post('/my/twoFactor/enable', { code })
}

export function twoFactorDisable(code) {
    return http.post('/my/twoFactor/disable', { code })
}

export function twoFactorBackupCodes(code) {
    return http.post('/my/twoFactor/backupCodes', { code })
}
