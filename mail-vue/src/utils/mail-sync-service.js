// Single owner of "a new email exists, get it into the Inbox" for the whole
// app. Every entry point that can learn about a new email — Firebase push
// (web foreground + background click) and the
// fallback poller — funnels through here instead of each independently
// calling addItem()/notifyEmail(), which used to race against each other
// (see mail-sync incident writeup: two independent /email/latest pollers +
// a server-side rate limit that silently returned [] on the second caller).
//
// Responsibilities:
//   - de-dupe a given emailId across push + poll (at most one Inbox row,
//     one notification)
//   - own the single fallback polling loop (Firebase is the primary signal;
//     polling only fills gaps — see startFallbackPolling)
//   - insert into the Inbox immediately when it's mounted and in scope,
//     otherwise mark it dirty so the Inbox refreshes itself when opened
//   - catch up immediately on visibility/focus/online transitions instead
//     of waiting for the next poll tick
import router from '@/router'
import { emailLatest, emailDetail, emailList } from '@/request/email.js'
import { useEmailStore } from '@/store/email.js'
import { useNotificationStore } from '@/store/notification.js'
import { useAccountStore } from '@/store/account.js'
import { useSettingStore } from '@/store/setting.js'
import { useUiStore } from '@/store/ui.js'
import { sleep } from '@/utils/time-utils.js'
import { refreshUnreadCounts, refreshUnreadCountsIfStale } from '@/utils/unread-counts.js'
import { startRealtime, stopRealtime, nudgeRealtime, isRealtimeConnected } from '@/utils/realtime-client.js'

const MAX_RECENT = 500
// There is deliberately one safe floor for every client. Push is the fast
// path; this is the recovery path for missed push signals.
export const MAIL_SYNC_INTERVAL_MS = 30_000
const MAIL_SYNC_LEASE_KEY = 'psg-mail-sync-lease'
const MAIL_SYNC_MIN_GAP_MS = MAIL_SYNC_INTERVAL_MS
const recentIds = new Map()
const syncOwnerId = `${Date.now()}-${Math.random().toString(36).slice(2)}`

function isDuplicate(emailId) {
  const id = Number(emailId)
  if (!id) return false
  if (recentIds.has(id)) return true
  recentIds.set(id, Date.now())
  if (recentIds.size > MAX_RECENT) {
    recentIds.delete(recentIds.keys().next().value)
  }
  return false
}

let cursor = 0
let scopeKey = ''
let pollRunning = false
let pollLoopStarted = false
let lifecycleInstalled = false
let syncInFlight = null
let lastSyncAt = 0

// With web push working, new mail arrives as a push and polling is only a
// safety net, so it can run far less often (fewer Worker requests and D1
// reads on the free plan).
export const MAIL_SYNC_PUSH_INTERVAL_MS = 120_000
// With the real-time socket open, new mail is announced the moment it is
// stored; the poll is only a check that nothing slipped through.
export const MAIL_SYNC_REALTIME_INTERVAL_MS = 300_000
let pushActive = false

async function updatePushActive() {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted'
      || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
      pushActive = false
      return
    }
    const registration = await navigator.serviceWorker.getRegistration()
    pushActive = !!(await registration?.pushManager?.getSubscription())
  } catch {
    pushActive = false
  }
}

function safePollIntervalMs() {
  const configured = Number(useSettingStore().settings.autoRefresh || 0)
  const floor = isRealtimeConnected() ? MAIL_SYNC_REALTIME_INTERVAL_MS
    : pushActive ? MAIL_SYNC_PUSH_INTERVAL_MS : MAIL_SYNC_INTERVAL_MS
  if (!Number.isFinite(configured) || configured <= 0) return floor
  return Math.max(floor, Math.round(configured) * 1000)
}

function claimSyncLease() {
  if (typeof window === 'undefined' || !window.localStorage) return true

  try {
    const now = Date.now()
    const current = JSON.parse(window.localStorage.getItem(MAIL_SYNC_LEASE_KEY) || 'null')
    const expiresAt = Number(current?.expiresAt || 0)
    if (expiresAt > now && current?.owner !== syncOwnerId) return false

    const lease = {
      owner: syncOwnerId,
      expiresAt: now + safePollIntervalMs() + 5_000,
    }
    window.localStorage.setItem(MAIL_SYNC_LEASE_KEY, JSON.stringify(lease))
    const confirmed = JSON.parse(window.localStorage.getItem(MAIL_SYNC_LEASE_KEY) || 'null')
    return confirmed?.owner === syncOwnerId
  } catch {
    // Private browsing/storage-disabled environments still get the local
    // in-flight guard; they simply cannot coordinate across tabs.
    return true
  }
}

function releaseSyncLease() {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    const current = JSON.parse(window.localStorage.getItem(MAIL_SYNC_LEASE_KEY) || 'null')
    if (current?.owner === syncOwnerId) window.localStorage.removeItem(MAIL_SYNC_LEASE_KEY)
  } catch {}
}

function currentScope() {
  const accountStore = useAccountStore()
  const accountId = Number(accountStore.currentAccountId || 0)
  const allReceive = Number(accountStore.currentAccount?.allReceive || 0)
  return accountId > 0 ? `${accountId}:${allReceive}` : ''
}

// Called on login/logout and account switch — a cursor from account A must
// never be used to page account B's /email/latest.
export function resetSyncState() {
  cursor = 0
  scopeKey = ''
  recentIds.clear()
  lastSyncAt = 0
}

async function ensureCursor(accountId, allReceive, scope) {
  if (cursor > 0 && scopeKey === scope) return
  const data = await emailList(accountId, allReceive, 0, 0, 1, 0)
  cursor = Number(data?.latestEmail?.emailId || data?.list?.[0]?.emailId || 0)
  scopeKey = scope
}

function isOnInboxRoute() {
  return router.currentRoute.value?.name === 'email'
}

function isVisibleInCurrentScope(email) {
  const accountStore = useAccountStore()
  const allReceive = Number(accountStore.currentAccount?.allReceive || 0)
  if (allReceive) return true
  return Number(email.accountId) === Number(accountStore.currentAccountId)
}

// Inserts into the mounted Inbox list (if visible right now) or marks the
// Inbox dirty for the next time it's opened. Returns true if inserted.
function insertIntoInboxIfVisible(email) {
  const emailStore = useEmailStore()

  if (!isVisibleInCurrentScope(email)) return false

  const scroll = emailStore.emailScroll
  if (!isOnInboxRoute() || !scroll?.addItem) {
    emailStore.inboxDirty = true
    return false
  }

  const inserted = scroll.addItem(email)
  return inserted
}

async function processIncomingEmail(email, source, { notify = true } = {}) {
  if (!email || isDuplicate(email.emailId)) return
  // Subject keywords rules already ran in the worker when the mail arrived;
  // an archived message no longer belongs in the Inbox.
  if (!email.isArchive) insertIntoInboxIfVisible(email)
  refreshUnreadCounts()
  await useNotificationStore().notifyEmail(email, { deliver: notify })
  if (Number(email.emailId) > cursor) cursor = Number(email.emailId)
}

// Entry point for push signals (web push) — payloads only carry
// { emailId, accountId }, so fetch the full row before inserting it.
export async function handleNewMailSignal({ emailId, accountId, source, notify = true }) {
  // Do not claim the id before the detail request succeeds. If the request
  // fails transiently, the fallback poll must still be able to pick up the
  // same message. processIncomingEmail() is the single de-duplication point
  // after we have a complete email row.
  if (!emailId) return
  try {
    const email = await emailDetail(emailId)
    if (!email) return
    // A sent mail here is a "nobody has replied" reminder: it belongs in the
    // bell, not in the Inbox.
    if (email.type === 1) {
      await useNotificationStore().loadPersisted({ force: true })
      return
    }
    await processIncomingEmail(email, source, { notify })
  } catch (e) {
    // Detail fetch failed (transient network/500) — don't lose the signal,
    // let the next fallback poll (or Inbox refresh) pick it up instead.
    console.warn('new mail sync failed', emailId, source, e?.message)
    useEmailStore().inboxDirty = true
  }
}

// Fallback poll — de-dupes against handleNewMailSignal via the same
// recentIds set, so a push+poll race for the same email never double-inserts
// or double-notifies.
export async function syncNow(reason = 'manual') {
  if (syncInFlight) return syncInFlight

  const accountStore = useAccountStore()
  const accountId = Number(accountStore.currentAccountId || 0)
  const scope = currentScope()
  if (!accountId || !scope) return
  const allReceive = Number(accountStore.currentAccount?.allReceive || 0)

  const now = Date.now()
  if (now - lastSyncAt < MAIL_SYNC_MIN_GAP_MS) return
  if (!claimSyncLease()) return
  lastSyncAt = now

  let gotNewMail = false
  syncInFlight = (async () => {
    try {
      await ensureCursor(accountId, allReceive, scope)
      if (!cursor || currentScope() !== scope) return

      const list = await emailLatest(cursor, accountId, allReceive)
      if (!Array.isArray(list) || list.length === 0) return
      gotNewMail = true
      if (currentScope() !== scope) return

      const newestId = Math.max(...list.map(e => Number(e.emailId || 0)))
      for (const email of [...list].reverse()) {
        await processIncomingEmail(email, reason)
        await sleep(50)
      }
      if (Number.isFinite(newestId) && newestId > cursor) cursor = newestId
    } catch (e) {
      if (e?.code === 401 || e?.code === 403) {
        // Do not keep polling with an expired token. The router/axios auth
        // flow owns redirecting to login; stopping here prevents a 30-second
        // request loop while that redirect is being resolved.
        stopFallbackPolling()
      } else {
        console.warn('[mail-sync] catch-up failed', reason, e?.message || e)
      }
    } finally {
      syncInFlight = null
      // Mail for the other addresses isn't polled row by row; their unread
      // counts (mailbox switcher, badge) catch up here: at once when new mail
      // came in, otherwise once the last counts are a few minutes old.
      if (gotNewMail) refreshUnreadCounts(0)
      else refreshUnreadCountsIfStale()
    }
  })()

  return syncInFlight
}

// Flushed when the Inbox mounts/activates after being marked dirty by a push
// that arrived while it wasn't visible.
export function flushInboxIfDirty() {
  const emailStore = useEmailStore()
  if (!emailStore.inboxDirty) return
  emailStore.inboxDirty = false
  emailStore.emailScroll?.refreshList?.()
}

// The one fallback polling loop for the whole app. Web push is
// the primary real-time signal; this fills gaps (push blocked/missing token
// or a network blip). The interval is
// never allowed below 30 seconds and every same-origin tab shares a lease.
async function pollLoop() {
  while (pollRunning) {
    await updatePushActive()
    await sleep(safePollIntervalMs())
    if (!pollRunning) break
    if (!localStorage.getItem('token')) continue
    // A hidden tab catches up through the visibilitychange handler when it
    // comes back, so background tabs don't spend worker/D1 reads on polling.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') continue
    await syncNow('poll')
  }
}

// Every open tab gets the same hint. A visible tab always handles it; among
// hidden tabs only one does (first to claim the id in localStorage), so N
// background tabs don't make N detail requests and N notifications.
async function claimRealtimeHint(emailId) {
  if (typeof document === 'undefined') return true
  const key = `psg-mail-rt:${emailId}`
  if (document.visibilityState === 'visible') {
    // Mark it taken so hidden tabs still waiting on their claim back off.
    try { window.localStorage.setItem(key, syncOwnerId) } catch {}
    setTimeout(() => {
      try { if (window.localStorage.getItem(key) === syncOwnerId) window.localStorage.removeItem(key) } catch {}
    }, 60_000)
    return true
  }
  try {
    if (window.localStorage.getItem(key)) return false
    window.localStorage.setItem(key, syncOwnerId)
    await sleep(50 + Math.random() * 100)
    const owner = window.localStorage.getItem(key)
    setTimeout(() => {
      try { if (window.localStorage.getItem(key) === syncOwnerId) window.localStorage.removeItem(key) } catch {}
    }, 60_000)
    return owner === syncOwnerId
  } catch {
    return true
  }
}

export function startFallbackPolling() {
  if (pollLoopStarted) return
  pollLoopStarted = true
  pollRunning = true
  // Establish the cursor before the first 30-second wait. Without this
  // bootstrap, a message arriving between login and the first tick could be
  // mistaken for the current baseline and never trigger a notification.
  void syncNow('startup')
  pollLoop()
  startRealtime({
    // A web push for the same mail also arrives when push is on; its service
    // worker already shows the system notification, so don't add a second.
    onNewMail: async ({ emailId, accountId }) => {
      if (!await claimRealtimeHint(emailId)) return
      await handleNewMailSignal({ emailId, accountId, source: 'realtime', notify: !pushActive })
    },
    // Hints sent while the socket was down are lost; catch up once.
    onReconnectNeeded: () => { void syncNow('realtime-reconnect') },
  })
}

export function stopFallbackPolling() {
  pollRunning = false
  pollLoopStarted = false
  stopRealtime()
  releaseSyncLease()
}

// Opens a specific email from a notification click (Web SW postMessage,
// or a boot-time deep link).
export async function openEmailById(emailId) {
  if (!emailId) return
  router.push({ name: 'email' }).catch(() => {})
  try {
    const email = await emailDetail(emailId)
    if (!email) return
    const emailStore = useEmailStore()
    emailStore.contentData.email = email
    emailStore.contentData.delType = 'logic'
    emailStore.contentData.showUnread = true
    emailStore.contentData.showStar = true
    emailStore.contentData.showReply = true
    useUiStore().mobileDetailOpen = true
  } catch (e) {
    console.warn('open email from notification failed', emailId, e?.message)
  }
}

// Immediate catch-up on visibility/focus/online transitions instead of
// waiting for the next poll tick, plus notification-click routing. Call once
// from the app shell (layout/index.vue).
export function installLifecycleSync() {
  if (lifecycleInstalled) return
  lifecycleInstalled = true

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      nudgeRealtime()
      syncNow('visibility')
    }
  })
  window.addEventListener('focus', () => syncNow('focus'))
  window.addEventListener('online', () => {
    nudgeRealtime()
    syncNow('online')
  })

  // Web: service worker background-notification clicks postMessage here.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'OPEN_EMAIL' && event.data.emailId) {
        openEmailById(event.data.emailId)
      }
      if (event.data?.type === 'NEW_MAIL' && event.data.emailId) {
        // The service worker already displayed the system notification for
        // this push. Update the open app and in-app center without showing a
        // second browser notification for the same event.
        handleNewMailSignal({
          emailId: event.data.emailId,
          accountId: event.data.accountId,
          source: 'web-push',
          notify: false,
        })
      }
    })
  }

  // Web: boot-time deep link from a notification click that had to open a
  // brand-new window/tab (no existing client to postMessage into).
  try {
    const params = new URLSearchParams(window.location.search)
    const openEmailId = params.get('openEmail')
    if (openEmailId) openEmailById(openEmailId)
  } catch {}
}
