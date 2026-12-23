<template>
  <!-- Side column: brand, Compose, mail folders, labels, then the tools and
       (for admins) the management pages. It has no background of its own on
       desktop, the panorama is behind it; the open entry is a paper pill.
       On phones the same list is a slide-in sheet opened from the title. -->
  <div class="folders-host">
  <div class="side-brand" role="link" tabindex="0" @click="go({ name: 'email' })" @keydown.enter="go({ name: 'email' })">
    <BrandLogo class="side-mark" />
    <span>PSG Mail</span>
  </div>
  <button v-if="hasPerm('email:send')" type="button" class="side-compose" @click="uiStore.writerRef?.open?.()">
    <Icon icon="psg:compose" width="17" height="17" />
    <span>{{ $t('compose') }}</span>
  </button>
  <div class="folders-backdrop" :data-open="String(uiStore.asideShow)" @click="uiStore.asideShow = false"></div>
  <nav ref="sheetRef" class="folders" :data-open="String(uiStore.asideShow)" :aria-label="$t('mailSection')"
       :style="sheetDx ? { transform: `translateX(${sheetDx}px)`, transition: 'none' } : null">
    <div class="folders-sheet-head">
      <span>{{ $t('mailSection') }}</span>
      <button type="button" class="folders-close" :aria-label="$t('close')" @click="uiStore.asideShow = false">
        <Icon icon="psg:close" width="18" height="18" />
      </button>
    </div>

    <button v-for="f in visibleFolders" :key="f.name" type="button" class="folder"
            :class="{ active: route.meta?.name === f.name }" @click="go({ name: f.name })">
      <Icon :icon="f.icon" width="16" height="16" class="folder-icon" />
      <span class="folder-label">{{ $t(f.labelKey) }}</span>
      <span v-if="f.name === 'email' && inboxUnread > 0" class="folder-count">
        {{ inboxUnread > 99 ? '99+' : inboxUnread }}
      </span>
    </button>

    <div class="folders-title">
      <span>{{ $t('labels') }}</span>
      <button type="button" class="folders-add" :title="$t('newLabel')" :aria-label="$t('newLabel')" @click="labelEditorRef.open()">
        <Icon icon="psg:add-circle" width="15" height="15" />
      </button>
    </div>
    <div v-for="l in labelStore.labels" :key="l.labelId" class="folder-row">
      <button type="button" class="folder"
              :class="{ active: route.name === 'label' && Number(route.params.id) === l.labelId }"
              @click="go({ name: 'label', params: { id: l.labelId } })">
        <span class="folder-swatch" :style="{ background: l.color }"></span>
        <span class="folder-label">{{ l.name }}</span>
        <span v-if="l.emailCount" class="folder-count folder-count--quiet">{{ l.emailCount }}</span>
      </button>
      <button type="button" class="folder-more" :title="$t('labelEdit')" :aria-label="$t('labelEdit')"
              @click="labelEditorRef.open(l)">
        <Icon icon="psg:more" width="16" height="16" />
      </button>
    </div>

    <div class="folders-title"><span>{{ $t('toolsSection') }}</span></div>
    <button v-for="f in TOOLS" :key="f.name" type="button" class="folder"
            :class="{ active: route.meta?.name === f.name }" @click="go({ name: f.name })">
      <Icon :icon="f.icon" width="16" height="16" class="folder-icon" />
      <span class="folder-label">{{ $t(f.labelKey) }}</span>
    </button>

    <template v-if="visibleAdmin.length">
      <button type="button" class="folders-title folders-toggle" :aria-expanded="adminOpen" @click="toggleAdmin">
        <span>{{ $t('manage') }}</span>
        <Icon icon="psg:chevron-down" width="13" height="13" />
      </button>
      <template v-if="adminOpen">
        <button v-for="f in visibleAdmin" :key="f.name" type="button" class="folder"
                :class="{ active: route.meta?.name === f.name }" @click="go({ name: f.name })">
          <Icon :icon="f.icon" width="16" height="16" class="folder-icon" />
          <span class="folder-label">{{ $t(f.labelKey) }}</span>
        </button>
      </template>
    </template>
    <LabelEditor ref="labelEditorRef" @created="l => go({ name: 'label', params: { id: l.labelId } })"
                 @deleted="onLabelDeleted" />
  </nav>
  </div>
</template>

<script setup>
import { computed, onMounted, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { bindHorizontalDrag, committed, haptic, isTouchLayout } from '@/utils/gestures.js'
import { useRoute } from 'vue-router'
import { Icon } from '@iconify/vue'
import { useI18n } from 'vue-i18n'
import router from '@/router/index.js'
import { useUiStore } from '@/store/ui.js'
import { useEmailStore } from '@/store/email.js'
import { useAccountStore } from '@/store/account.js'
import { refreshUnreadCounts } from '@/utils/unread-counts.js'
import { useLabelStore } from '@/store/label.js'
import { hasPerm } from '@/perm/perm.js'
import BrandLogo from '@/components/brand-logo/index.vue'
import LabelEditor from '@/components/label-editor/index.vue'

const { t } = useI18n()
const route = useRoute()
const uiStore = useUiStore()
const emailStore = useEmailStore()
const labelStore = useLabelStore()
const accountStore = useAccountStore()

// Unread Inbox mail from the server (not just the rows loaded on screen):
// every address when the open one receives for all, else the open one.
const inboxUnread = computed(() => {
  const counts = emailStore.unreadCounts
  if (accountStore.currentAccount?.allReceive) return counts.total
  return counts.accounts[accountStore.currentAccountId] || 0
})
onMounted(() => refreshUnreadCounts(0))

const FOLDERS = [
  { name: 'email',     labelKey: 'inbox',         icon: 'psg:inbox' },
  { name: 'star',      labelKey: 'starred',       icon: 'psg:star' },
  { name: 'send',      labelKey: 'sent',          icon: 'psg:send',  perm: 'email:send' },
  { name: 'draft',     labelKey: 'drafts',        icon: 'psg:draft', perm: 'email:send' },
  { name: 'scheduled', labelKey: 'scheduled',     icon: 'psg:clock', perm: 'email:send' },
  { name: 'archive',   labelKey: 'archiveFolder', icon: 'psg:archive' },
  { name: 'snoozed',   labelKey: 'snoozedFolder', icon: 'psg:clock' },
  { name: 'spam',      labelKey: 'spam',          icon: 'psg:spam' },
  { name: 'trash',     labelKey: 'deletedMail',   icon: 'psg:trash' },
]
const visibleFolders = computed(() => FOLDERS.filter(f => !f.perm || hasPerm(f.perm)))

const TOOLS = [
  { name: 'groups',    labelKey: 'contactGroups',   icon: 'psg:group' },
  { name: 'templates', labelKey: 'templates',       icon: 'psg:template' },
  { name: 'rules',     labelKey: 'subjectKeywords', icon: 'psg:filter' },
]
const ADMIN = [
  { name: 'analysis',    labelKey: 'analytics',        icon: 'psg:analytics', perm: 'analysis:query' },
  { name: 'access-mgmt', labelKey: 'accessManagement', icon: 'psg:user',      perm: ['user:query', 'role:query', 'reg-key:query'] },
  { name: 'all-email',   labelKey: 'allMail',          icon: 'psg:all-mail',  perm: 'all-email:query' },
  { name: 'sys-setting', labelKey: 'SystemSettings',   icon: 'psg:system',    perm: 'setting:query' },
]
const visibleAdmin = computed(() => ADMIN.filter(f => hasPerm(f.perm)))

// The management group is folded until it is wanted; the choice is kept in
// this browser. Landing on one of its pages always unfolds it.
const ADMIN_OPEN_KEY = 'psgAdminNavOpen'
function showActive() {
  nextTick(() => sheetRef.value?.querySelector('.folder.active')?.scrollIntoView({ block: 'nearest' }))
}
const adminOpen = ref(localStorage.getItem(ADMIN_OPEN_KEY) === '1')
function toggleAdmin() {
  adminOpen.value = !adminOpen.value
  localStorage.setItem(ADMIN_OPEN_KEY, adminOpen.value ? '1' : '0')
}
watch(() => route.meta?.name, name => {
  if (ADMIN.some(f => f.name === name)) adminOpen.value = true
  // On a short window the column scrolls; keep the open entry in view.
  showActive()
})
if (ADMIN.some(f => f.name === route.meta?.name)) adminOpen.value = true

// Phones: the open sheet follows a leftward swipe and closes past the
// threshold (a short flick works too).
const sheetRef = ref(null)
const sheetDx = ref(0)
let unbindSheet = null

onMounted(() => {
  // The labels sit above the tools, so wait for them before measuring.
  Promise.resolve(labelStore.load()).finally(showActive)
  if (sheetRef.value) {
    unbindSheet = bindHorizontalDrag(sheetRef.value, {
      enabled: () => isTouchLayout() && uiStore.asideShow,
      onMove: dx => { sheetDx.value = Math.min(0, dx) },
      onEnd: (dx, vx) => {
        sheetDx.value = 0
        if (committed(dx, vx, 'left')) { haptic(10); uiStore.asideShow = false }
      },
      onCancel: () => { sheetDx.value = 0 },
    })
  }
})
onBeforeUnmount(() => unbindSheet?.())

function go(to) {
  uiStore.asideShow = false
  router.push(to)
}

const labelEditorRef = ref(null)

function onLabelDeleted(label) {
  if (route.name === 'label' && Number(route.params.id) === label.labelId) go({ name: 'email' })
}
</script>

<style scoped lang="scss">
.folders-host {
  /* Mist at the foot of the column: a long list runs down over the ridges
     and has to stay readable on the darkest of them. */
  background: linear-gradient(to bottom, transparent 64%, color-mix(in srgb, var(--sky-low) 62%, transparent) 82%);
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.folders {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 12px 24px;
  scrollbar-width: none;

  &::-webkit-scrollbar { display: none; }
}

.folders-sheet-head { display: none; }

.folder {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  flex-shrink: 0;
  padding: 0 10px;
  border: 0;
  border-radius: var(--psg-radius-sm);
  background: transparent;
  color: var(--psg-text);
  font: inherit;
  font-size: 14px;
  font-weight: 450;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--psg-dur-fast) var(--psg-ease), color var(--psg-dur-fast) var(--psg-ease);

  @media (hover: hover) {
    &:hover:not(.active) { background: var(--on-sky-hover); color: var(--psg-text); }
  }


  &.active {
    background: var(--on-sky-active);
    color: var(--psg-text);
    font-weight: 600;

    .folder-icon { color: var(--psg-primary); }
  }
}

.folder-row {
  flex-shrink: 0;
  position: relative;
  display: flex;
  flex-direction: column;


  @media (hover: none) { .folder { padding-right: 40px; } }

  &:hover .folder-more, .folder-more:focus-visible { opacity: 1; }
}

.folder-more {
  position: absolute;
  top: 50%;
  right: 6px;
  width: 28px;
  height: 28px;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--psg-radius-xs);
  background: transparent;
  color: var(--psg-text-muted);
  opacity: 0;
  cursor: pointer;
  transition: opacity var(--psg-dur-fast) var(--psg-ease);

  /* No hover on touch screens: keep the menu reachable, and clear of the count. */
  @media (hover: none) { opacity: 1; background: transparent; }
  @media (hover: hover) { &:hover { color: var(--psg-text); } }
}

.folder-icon { color: var(--psg-text-secondary); flex-shrink: 0; }

.folder-swatch {
  width: 8px;
  height: 8px;
  margin-inline: 5px;
  border-radius: 50%;
  flex-shrink: 0;
}

.folder-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-count {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 500;
  color: var(--psg-text);

  &--quiet { color: var(--psg-text-muted); font-weight: 400; }
}

.folders-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  flex-shrink: 0;
  margin: 14px 0 2px;
  padding: 0 4px 0 10px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--psg-text-secondary);
}

.folders-toggle {
  border: 0;
  padding-right: 10px;
  border-radius: var(--psg-radius-xs);
  background: transparent;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;

  svg { transform: rotate(-90deg); transition: transform var(--psg-dur-fast) var(--psg-ease); }
  &[aria-expanded="true"] svg { transform: none; }
  @media (hover: hover) { &:hover { color: var(--psg-text); } }
}

.side-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  height: 60px;
  padding: 0 22px;
  color: var(--psg-text);
  font-size: 16px;
  font-weight: var(--psg-title-weight);
  font-stretch: var(--psg-title-stretch);
  cursor: pointer;
}

.side-mark { width: 18px; height: 22px; }

.side-compose {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-shrink: 0;
  height: 42px;
  margin: 0 12px 10px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: var(--psg-primary);
  color: var(--psg-on-primary);
  font: inherit;
  font-size: 14.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--psg-dur-fast) var(--psg-ease), transform var(--psg-dur-fast) var(--psg-ease);

  @media (hover: hover) { &:hover { background: var(--psg-primary-hover); } }
  &:active { transform: scale(.98); }
}

.folders-add {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text-muted);
  display: grid;
  place-items: center;
  cursor: pointer;

  @media (hover: hover) { &:hover { background: var(--on-sky-active); color: var(--psg-text); } }
}

.folders-backdrop { display: none; }

/* ── Phone: slide-in sheet ── */
@media (max-width: 1024px) {
  /* The tab bar's floating button and the sheet head cover these. */
  .side-brand, .side-compose { display: none; }

  .folders {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 60;
    width: min(84vw, 320px);
    padding: calc(16px + env(safe-area-inset-top, 0px)) 12px calc(16px + env(safe-area-inset-bottom, 0px));
    background: linear-gradient(to bottom, var(--sky-top), var(--sky-mid) 60%, var(--sky-low));
    border-radius: 0 var(--psg-radius-xl) var(--psg-radius-xl) 0;
    transform: translateX(-105%);
    transition: transform var(--psg-dur-enter) var(--psg-ease);

    /* Shadow only while open — parked off-screen it would bleed in. */
    &[data-open="true"] { transform: translateX(0); box-shadow: var(--psg-shadow-lg); }
    touch-action: pan-y;
  }

  .folders-sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 0 16px 10px;
    font-size: 20px;
    font-weight: var(--psg-title-weight);
  }

  .folders-close {
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: var(--psg-radius-sm);
    background: transparent;
    color: var(--psg-text);
    display: grid;
    place-items: center;
  }

  .folder { height: 44px; }

  .folders-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 55;
    background: var(--bg-overlay);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--psg-dur-enter) var(--psg-ease);

    &[data-open="true"] { opacity: 1; pointer-events: auto; }
  }
}
</style>
