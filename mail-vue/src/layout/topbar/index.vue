<template>
  <!-- Top strip (desktop): global search, notifications, account, theme.
       It sits on the sky above the sheet; brand, Compose and every section
       link are in the side column (layout/folders). -->
  <header class="topbar">
    <form class="tb-search" role="search" @submit.prevent="submitSearch">
      <Icon icon="psg:search" width="16" height="16" aria-hidden="true" />
      <label for="tb-search-input" class="tb-sr">{{ $t('search') }}</label>
      <input id="tb-search-input" ref="searchRef" v-model="query" type="search"
             :placeholder="$t('searchAllMailboxes')" @keydown.esc="query = ''; searchRef?.blur()" />
      <kbd class="tb-kbd">/</kbd>
    </form>

    <div class="tb-icon-wrap">
      <NotificationPanel />
    </div>

    <el-dropdown trigger="click" placement="bottom-end" popper-class="tb-account-popper">
      <button type="button" class="tb-avatar" :aria-label="$t('settings')">
        <img v-if="userStore.avatar" :src="userStore.avatar" alt="" @error="e => e.target.style.display = 'none'" />
        <span v-else>{{ initial }}</span>
      </button>
      <template #dropdown>
        <div class="tb-account-head">
          <strong>{{ userStore.user.name || userStore.user.email }}</strong>
          <span>{{ userStore.user.email }}</span>
        </div>
        <el-dropdown-menu>
          <el-dropdown-item @click="router.push({ name: 'setting' })">
            <div class="tb-menu-item"><Icon icon="psg:settings" width="16" height="16" /><span>{{ $t('settings') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item @click="uiStore.aiAssistantShow = true">
            <div class="tb-menu-item"><Icon icon="psg:sparkles" width="16" height="16" /><span>{{ $t('aiAssistant') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item @click="uiStore.shortcutsShow = true">
            <div class="tb-menu-item"><Icon icon="psg:keyboard" width="16" height="16" /><span>{{ $t('shortcut') }}</span><kbd class="tb-menu-kbd">?</kbd></div>
          </el-dropdown-item>
          <el-dropdown-item @click="router.push({ name: 'vpn' })">
            <div class="tb-menu-item"><Icon icon="psg:shield" width="16" height="16" /><span>{{ $t('vpn') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item @click="router.push({ name: 'about' })">
            <div class="tb-menu-item"><Icon icon="psg:info-circle" width="16" height="16" /><span>{{ $t('aboutApp') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item divided disabled>
            <div class="tb-menu-heading">{{ $t('language') }}</div>
          </el-dropdown-item>
          <el-dropdown-item v-for="option in languageOptions" :key="option.value"
                            @click="changeLanguage(option.value)">
            <div class="tb-menu-item" role="menuitemradio" :aria-checked="activeLanguage === option.value">
              <!-- Icon-width spacer: the language names line up with the
                   labels of the items above instead of their icons. -->
              <span class="tb-icon-slot" aria-hidden="true" />
              <span>{{ option.label }}</span>
              <Icon v-if="activeLanguage === option.value" icon="psg:check-circle" width="15" height="15" class="tb-check" />
            </div>
          </el-dropdown-item>
          <el-dropdown-item divided @click="clickLogout">
            <div class="tb-menu-item tb-danger"><Icon icon="psg:logout" width="16" height="16" /><span>{{ $t('logOut') }}</span></div>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <el-dropdown trigger="click" placement="bottom-end" @command="mode => uiStore.setThemeMode(mode)">
      <button type="button" class="tb-theme" :aria-label="$t('theme')" :title="$t('theme')">
        <Icon :icon="uiStore.dark ? 'psg:moon' : 'psg:sun'" width="18" height="18" />
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="m in THEME_OPTIONS" :key="m.mode" :command="m.mode">
            <div class="tb-menu-item">
              <span>{{ $t(m.labelKey) }}</span>
              <Icon v-if="uiStore.themeMode === m.mode" icon="psg:check" width="16" height="16" class="tb-theme-check" />
            </div>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </header>
</template>

<script setup>
const THEME_OPTIONS = [
  { mode: 'light', labelKey: 'themeLight' },
  { mode: 'dark', labelKey: 'themeDark' },
  { mode: 'system', labelKey: 'themeSystem' },
]
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'
import router from '@/router/index.js'
import { useUiStore } from '@/store/ui.js'
import { useUserStore } from '@/store/user.js'
import { useSettingStore } from '@/store/setting.js'
import { useNotificationStore } from '@/store/notification.js'
import { logout } from '@/request/login.js'
import NotificationPanel from '@/components/notification-panel/index.vue'

const uiStore = useUiStore()
const userStore = useUserStore()
const settingStore = useSettingStore()
const notificationStore = useNotificationStore()

const initial = computed(() => ((userStore.user?.name || userStore.user?.email || '?')[0] || '?').toUpperCase())

/* Global search: Enter opens the Search page with the query; "/" focuses. */
const query = ref('')
const searchRef = ref(null)
function submitSearch() {
  const q = query.value.trim()
  router.push({ name: 'search', query: q ? { q } : {} })
}
function onSlash(e) {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
  const tag = (e.target?.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return
  if (e.target?.closest?.('.send, .el-overlay, .el-popper')) return
  // Hidden top bar (phones): leave "/" to the layout, which opens Search.
  if (!searchRef.value?.getClientRects().length) return
  e.preventDefault()
  searchRef.value?.focus()
}
onMounted(() => window.addEventListener('keydown', onSlash))
onUnmounted(() => window.removeEventListener('keydown', onSlash))

const languageOptions = [
  { value: 'zh', label: '中文' },
  { value: 'en', label: 'English' },
]
const activeLanguage = computed(() => settingStore.lang || (navigator.language?.startsWith('zh') ? 'zh' : 'en'))
function changeLanguage(lang) {
  if (lang === activeLanguage.value) return
  let setting = {}
  try { setting = JSON.parse(localStorage.getItem('setting') || '{}') } catch {}
  settingStore.lang = lang
  localStorage.setItem('setting', JSON.stringify({ ...setting, lang }))
  window.location.reload()
}

function clickLogout() {
  // Clear in-memory notifications before the next account can render.
  notificationStore.clear({ resetPersistence: true })
  logout().catch(() => null).finally(() => {
    localStorage.removeItem('token')
    router.replace('/login')
  })
}
</script>

<style scoped lang="scss">
.topbar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 60px;
  padding: 0 16px 0 0;
}

.tb-search {
  flex: 1;
  max-width: 560px;
  min-width: 200px;
  margin-right: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 38px;
  padding: 0 10px 0 14px;
  border-radius: var(--psg-radius-full);
  background: var(--on-sky-active);
  color: var(--psg-text-muted);
  transition: box-shadow var(--psg-dur-fast) var(--psg-ease), background-color var(--psg-dur-fast) var(--psg-ease);

  &:focus-within { background: var(--psg-surface); box-shadow: 0 0 0 2px var(--psg-primary); }

  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--psg-text);
    font: inherit;
    font-size: 14px;

    &::placeholder { color: var(--psg-text-muted); }
    &::-webkit-search-cancel-button { display: none; }
  }
}

.tb-kbd {
  font-family: var(--psg-font-mono);
  font-size: 12px;
  line-height: 16px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--psg-surface-active);
  color: var(--psg-text-muted);
}

.tb-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.tb-icon-wrap { display: contents; }

.tb-theme-check {
  margin-left: auto;
  color: var(--psg-primary);
}

.tb-theme,
.tb-avatar,
.tb-icon-wrap :deep(.icon-btn) {
  width: 36px !important;
  height: 36px !important;
  border: 0 !important;
  border-radius: var(--psg-radius-full) !important;
  background: transparent !important;
  color: var(--psg-text-secondary) !important;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color var(--psg-dur-fast) var(--psg-ease), color var(--psg-dur-fast) var(--psg-ease);

  @media (hover: hover) {
    &:hover:not(.tb-avatar) { background: var(--on-sky-active) !important; color: var(--psg-text) !important; }
  }
}

.tb-avatar {
  width: 32px !important;
  height: 32px !important;
  margin-left: 4px;
  overflow: hidden;
  border-radius: 50% !important;
  background: var(--psg-text) !important;
  color: var(--psg-surface) !important;
  font: inherit;
  font-size: 13px;
  font-weight: 500;

  img { width: 100%; height: 100%; object-fit: cover; }
}

.tb-account-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 16px;
  max-width: 260px;

  strong { font-size: 14px; font-weight: 500; color: var(--psg-text); }
  span { font-size: 12px; color: var(--psg-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.tb-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 180px;
  color: var(--psg-text);

  > svg:first-child { color: var(--psg-text-muted); }
  .tb-check { margin-left: auto; color: var(--psg-primary); }
  .tb-icon-slot { width: 16px; flex-shrink: 0; }
  .tb-menu-kbd {
    margin-left: auto;
    font-family: var(--psg-font-mono);
    font-size: 11px;
    color: var(--psg-text-muted);
    border: 1px solid var(--psg-border);
    border-radius: var(--psg-radius-xs);
    padding: 0 5px;
  }
}

.tb-menu-heading {
  font-size: 12px;
  font-weight: 500;
  color: var(--psg-text-muted);
}

.tb-danger, .tb-danger > svg:first-child { color: var(--psg-danger) !important; }

</style>
