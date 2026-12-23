<template>
  <div class="search-page">
    <h2 class="search-title">{{ $t('search') }}</h2>
    <div class="search-bar-row">
      <div class="search-input-wrap">
        <Icon icon="psg:search" width="18" height="18" class="search-icon"/>
        <input
          ref="inputRef"
          v-model="queryText"
          class="search-input"
          :placeholder="$t('searchOperatorsPlaceholder')"
          @keydown.enter="runSearch()"
        />
        <Icon v-if="queryText" icon="psg:close-circle" width="17" height="17"
              class="search-clear" @click="queryText = ''; results = []; searched = false"/>
      </div>
      <el-button type="primary" class="search-go-btn" :disabled="!queryText.trim()" @click="runSearch()">{{ $t('search') }}</el-button>
    </div>

    <div class="search-operator-hint" role="group" :aria-label="$t('searchFilters')">
      <span class="op-label">{{ $t('searchFilters') }}</span>
      <button v-for="op in OPERATOR_CHIPS" :key="op.insert" type="button" class="op-chip"
              :title="op.insert" @click="addOperator(op.insert)">{{ $t(op.labelKey) }}</button>
    </div>

    <div v-if="multiAccount" class="search-scope" role="group" :aria-label="$t('mailboxes')">
      <button type="button" class="scope-chip" :class="{ active: allAccounts }" :aria-pressed="allAccounts"
              @click="changeAccountScope(true)">{{ $t('allAccounts') }}</button>
      <button type="button" class="scope-chip" :class="{ active: !allAccounts }" :aria-pressed="!allAccounts"
              @click="changeAccountScope(false)">{{ $t('currentAccount') }}</button>
    </div>

    <!-- Recent searches -->
    <div v-if="!searched && searchStore.recent.length" class="recent-block">
      <div class="recent-head">
        <span>{{ $t('recentSearches') }}</span>
        <button class="link-btn dim" @click="searchStore.clear()">{{ $t('clear') }}</button>
      </div>
      <div class="recent-chips">
        <button v-for="q in searchStore.recent" :key="q" class="recent-chip" @click="queryText = q; runSearch()">
          {{ q }}
        </button>
      </div>
    </div>

    <!-- Results -->
    <div v-if="searched" class="results-block">
      <div class="results-count" v-if="results.length">{{ $t('searchResultCount', { count: results.length }) }}</div>
      <div v-if="!loading && !results.length" class="empty-state">
        <Scene name="search" />
        <div class="empty-title">{{ $t('noSearchResults') }}</div>
      </div>

      <div class="result-list">
        <div v-for="item in results" :key="item.emailId" class="result-row" @click="openResult(item)">
          <div class="result-row-top">
            <HighlightText class="result-sender" :class="{ unread: item.unread === 0 }" :text="item.name || item.sendEmail" :terms="highlightTerms"/>
            <span class="row-label-dots" v-if="item.labels && item.labels.length">
              <span v-for="l in item.labels" :key="l.labelId" class="row-label-dot" :style="{ background: labelStore.resolve(l).color }" :title="labelStore.resolve(l).name"></span>
            </span>
            <Icon v-if="hasAttachment(item)" icon="psg:paperclip" width="12" height="12" class="result-att-icon"/>
            <span v-if="multiAccount && allAccounts && mailboxOf(item)" class="result-mailbox">{{ mailboxOf(item) }}</span>
            <span class="result-time">{{ formatTime(item.createTime) }}</span>
          </div>
          <HighlightText class="result-subject" :class="{ unread: item.unread === 0 }" :text="item.subject || $t('noSubject')" :terms="highlightTerms"/>
          <HighlightText class="result-snippet" :text="snippet(item)" :terms="highlightTerms"/>
        </div>
      </div>

      <div class="load-more-row" v-if="results.length && !noMore">
        <el-button size="small" :loading="loading" @click="runSearch(true)">{{ $t('loadMore') }}</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import Scene from '@/components/scene/index.vue'
import { ref, defineOptions, onMounted, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Icon } from '@iconify/vue'
import { emailSearch } from '@/request/email.js'
import { useSearchStore } from '@/store/search.js'
import { useAccountStore } from '@/store/account.js'
import { useEmailStore } from '@/store/email.js'
import { useLabelStore } from '@/store/label.js'
import { useUiStore } from '@/store/ui.js'
import { fromNow } from '@/utils/day.js'
import { useAccountScope } from '@/utils/account-scope.js'
import HighlightText from '@/components/highlight-text/index.vue'

defineOptions({ name: 'search' })

const searchStore = useSearchStore()
const accountStore = useAccountStore()
const emailStore = useEmailStore()
const labelStore = useLabelStore()
const uiStore = useUiStore()

const inputRef = ref(null)
const queryText = ref('')
const results = ref([])
const searched = ref(false)
const loading = ref(false)
const noMore = ref(false)

// The top bar promises "Search all mailboxes", so search spans every address
// by default; "This account" narrows it to the open one.
const { multiAccount, allAccounts, changeAccountScope, allReceive: scopeAllReceive } =
  useAccountScope('searchAllAccounts', () => { if (searched.value) runSearch() })

function mailboxOf(item) {
  return item.type === 1 ? item.sendEmail : item.toEmail
}

// The top bar's global search lands here with ?q= — run it straight away.
const route = useRoute()
function runFromRoute() {
  const q = String(route.query.q || '').trim()
  if (q && q !== queryText.value.trim()) {
    queryText.value = q
    runSearch()
  }
}
onMounted(() => nextTick(() => { inputRef.value?.focus(); runFromRoute() }))
watch(() => route.query.q, runFromRoute)

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

// Starts a little before the first matched word, so the hit is visible.
function snippet(item) {
  const text = String(item.text || stripHtml(item.content)).replace(/\s+/g, ' ').trim()
  const lower = text.toLowerCase()
  const hits = highlightTerms.value.map(t => lower.indexOf(t.toLowerCase())).filter(i => i >= 0)
  const first = hits.length ? Math.min(...hits) : 0
  const start = first > 40 ? first - 30 : 0
  return (start ? '…' : '') + text.slice(start, start + 140)
}

function hasAttachment(item) {
  return (item.attList || []).length > 0
}

function formatTime(t) {
  return t ? fromNow(t) : ''
}

// Words to mark in the results: free-text keywords plus the values of
// from:, to:, cc: and subject: (the other operators filter, not match text).
const highlightTerms = ref([])

// Tappable shortcuts for the search operators; the full syntax still works
// when typed. Each chip appends its operator and puts the cursor after it.
const OPERATOR_CHIPS = [
  { labelKey: 'searchOpFrom', insert: 'from:' },
  { labelKey: 'searchOpTo', insert: 'to:' },
  { labelKey: 'searchOpSubject', insert: 'subject:' },
  { labelKey: 'searchOpAttachment', insert: 'has:attachment' },
  { labelKey: 'searchOpUnread', insert: 'is:unread' },
  { labelKey: 'searchOpStarred', insert: 'is:starred' },
  { labelKey: 'searchOpAfter', insert: 'after:' },
  { labelKey: 'searchOpBefore', insert: 'before:' },
]

function addOperator(op) {
  const cur = queryText.value.replace(/\s+$/, '')
  queryText.value = (cur ? cur + ' ' : '') + op + (op.endsWith(':') ? '' : ' ')
  nextTick(() => {
    const el = inputRef.value
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  })
}
function termsOf(query) {
  const terms = []
  const re = /([a-zA-Z]+):"([^"]*)"|([a-zA-Z]+):(\S+)|"([^"]*)"|(\S+)/g
  let m
  while ((m = re.exec(query)) !== null) {
    const op = (m[1] || m[3] || '').toLowerCase()
    const value = m[2] ?? m[4] ?? m[5] ?? m[6] ?? ''
    if (!op || ['from', 'to', 'cc', 'subject'].includes(op)) terms.push(value)
    else if (!['after', 'before', 'has', 'is', 'in', 'label'].includes(op)) terms.push(`${op}:${value}`)
  }
  return terms.filter(t => t.length >= 2 || /[^\x00-\x7f]/.test(t))
}

async function runSearch(loadMore = false) {
  const q = queryText.value.trim()
  if (!q) return
  loading.value = true
  try {
    const accountId = accountStore.currentAccountId
    const allReceive = scopeAllReceive()
    const cursor = loadMore && results.value.length ? results.value.at(-1).emailId : 0
    const data = await emailSearch(q, accountId, allReceive, cursor, 30)
    if (!loadMore) {
      results.value = data.list || []
      highlightTerms.value = termsOf(q)
      searchStore.remember(q)
    } else {
      results.value.push(...(data.list || []))
    }
    noMore.value = (data.list || []).length < 30
    searched.value = true
  } catch {
    if (!loadMore) results.value = []
    searched.value = true
  } finally {
    loading.value = false
  }
}

function openResult(item) {
  emailStore.contentData.email = item
  emailStore.contentData.delType = 'logic'
  emailStore.contentData.showStar = true
  emailStore.contentData.showReply = true
  uiStore.mobileDetailOpen = true
}
</script>

<style scoped lang="scss">
.search-page {
  height: 100%;
  overflow-y: auto;
  padding: 20px 20px 40px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--psg-surface);
}

/* Same header rhythm as the other mail lists (email-scroll's explorer
   head): serif title, then a 36px hairline search field. */
.search-title {
  margin: 0 0 -2px;
  font-family: var(--psg-font-display);
  font-stretch: var(--psg-title-stretch);
  font-size: 26px;
  font-weight: var(--psg-title-weight);
  line-height: 32px;
  color: var(--psg-text);
}

.search-bar-row {
  display: flex;
  gap: 8px;
}

.search-input-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 10px;
  background: var(--psg-surface);
  border: 0;
  border-radius: var(--psg-radius-sm);
  box-shadow: inset 0 0 0 1px var(--psg-border);
  &:focus-within { box-shadow: inset 0 0 0 1px var(--psg-primary), 0 0 0 3px var(--psg-primary-muted); }
}

.search-icon { color: var(--psg-text-secondary); flex-shrink: 0; }
.search-clear { color: var(--psg-text-secondary); cursor: pointer; flex-shrink: 0; }

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
  color: var(--psg-text);
  font-family: var(--psg-font-sans);
  font-variant-numeric: tabular-nums;
}

.search-go-btn { height: 36px; padding: 0 16px; }

.search-operator-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--psg-text-muted);
}

.op-label { margin-right: 2px; }

.op-chip {
  height: 28px;
  padding: 0 11px;
  border: 1px solid var(--psg-border);
  border-radius: 999px;
  background: var(--psg-surface);
  color: var(--psg-text-secondary);
  font-size: 12.5px;
  font-family: inherit;
  cursor: pointer;
  &:hover { color: var(--psg-text); border-color: var(--psg-border-strong, var(--psg-text-muted)); }
  &:focus-visible { outline: 2px solid var(--psg-primary); outline-offset: 1px; }
}

.recent-block { display: flex; flex-direction: column; gap: 8px; }
.recent-head {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 11px; font-weight: 500;
  color: var(--psg-text-muted);
}
.recent-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.recent-chip {
  font-size: 12.5px;
  padding: 5px 12px;
  border-radius: var(--psg-radius-xs);
  border: 1px solid var(--psg-border);
  background: var(--psg-surface);
  cursor: pointer;
  color: var(--psg-text-secondary);
  &:hover { background: var(--psg-surface-muted); }
}

.results-block { display: flex; flex-direction: column; gap: 10px; }
.results-count { font-size: 12px; color: var(--psg-text-secondary); }

.empty-state { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 48px 0; }
.empty-title { font-size: 13.5px; color: var(--psg-text-secondary); }

.result-list:empty { display: none; }

.result-list {
  background: var(--psg-surface);
  border-radius: var(--psg-radius-md);
  border: 1px solid var(--psg-border);
  overflow: hidden;
}

.result-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--psg-border);
  cursor: pointer;
  &:last-child { border-bottom: none; }
  &:hover { background: var(--psg-surface-muted); }
}

.result-row-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.result-sender {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--psg-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  &.unread { font-weight: 500; color: var(--psg-text); }
}

.result-time { font-size: 11px; color: var(--psg-text-secondary); flex-shrink: 0; }
.result-mailbox {
  font-size: 11px;
  color: var(--psg-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 40%;
}

.search-scope { display: flex; gap: 6px; }
.scope-chip {
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--psg-border);
  border-radius: 14px;
  background: var(--psg-surface);
  color: var(--psg-text);
  font-size: 13px;
  font-weight: 500;
  font-family: var(--psg-font-sans);
  cursor: pointer;
  white-space: nowrap;

  &.active {
    background: var(--psg-text);
    border-color: var(--psg-text);
    color: var(--psg-surface);
  }
}

.result-subject {
  display: block;
  font-size: 13.5px;
  color: var(--psg-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  &.unread { font-weight: 500; color: var(--psg-text); }
}

.result-snippet {
  display: block;
  font-size: 12px;
  color: var(--psg-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-label-dots { display: inline-flex; gap: 3px; flex-shrink: 0; }
.row-label-dot { width: 6px; height: 6px; border-radius: 50%; }
.result-att-icon { color: var(--psg-text-secondary); flex-shrink: 0; }

.load-more-row { display: flex; justify-content: center; padding: 8px 0; }

/* Touch layouts have their own header and keep the larger targets. */
@media (max-width: 1024px) {
  .search-page { padding: 16px 16px 40px; }
  .search-title { display: none; }
  .search-input-wrap { height: 44px; padding: 0 14px; }
  .search-go-btn { height: 44px; padding: 0 20px; }
}
</style>
