import http from '@/axios/index.js';

export function mailGroupList() {
    return http.get('/mailGroup/list')
}

// allow: 0 anyone, 1 this site only, 2 members only. Without groupId a new group is created.
export function mailGroupSave(form) {
    return http.post('/mailGroup/save', form)
}

export function mailGroupDelete(groupId) {
    return http.delete('/mailGroup/delete', { params: { groupId } })
}
