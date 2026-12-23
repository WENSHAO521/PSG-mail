import http from '@/axios/index.js';

export function login(email, password) {
    return http.post('/login', {email: email, password: password})
}

// Second step: the ticket from login() plus an app code or a backup code.
export function loginTwoFactor(ticket, code) {
    return http.post('/login/twoFactor', { ticket, code })
}

// Answers with code 428 when the account uses two-step sign-in and `code` is missing.
export function changePassword(email, currentPassword, newPassword, code) {
    return http.post('/login/changePassword', { email, currentPassword, newPassword, code })
}

export function logout() {
    return http.delete('/logout')
}

export function register(form) {
    return http.post('/register', form)
}
