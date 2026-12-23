<template>
  <!-- Phone navigation, with Compose as its own button just above it. -->
  <button v-if="canSend && onMailScreen && !uiStore.composeDocked" type="button" class="m-fab" @click="openCompose">
    <Icon icon="psg:compose" width="19" height="19" />
    <span>{{ $t('compose') }}</span>
  </button>
  <nav class="m-tabbar" :aria-label="$t('menu')">
    <button v-for="tab in tabs" :key="tab.name" type="button" class="m-tab"
            :class="{ active: tab.active }" :aria-current="tab.active ? 'page' : undefined" @click="go(tab.name)">
      <Icon :icon="tab.icon" width="22" height="22" />
      <span>{{ $t(tab.labelKey) }}</span>
    </button>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Icon } from '@iconify/vue'
import router from '@/router/index.js'
import { useUiStore } from '@/store/ui.js'
import { hasPerm } from '@/perm/perm.js'

const route = useRoute()
const uiStore = useUiStore()
const canSend = computed(() => hasPerm('email:send'))

const MAIL_ROUTES = new Set(['email', 'all-inbox', 'send', 'draft', 'archive', 'snoozed', 'spam', 'trash', 'label', 'scheduled'])
// Compose floats over every mail folder, as in Gmail, so it is never missing
// depending on where you are. Search and Settings have their own screens.
const COMPOSE_ROUTES = new Set(['email', 'all-inbox', 'star', 'send', 'draft', 'label', 'archive', 'snoozed', 'spam', 'trash', 'scheduled'])
const onMailScreen = computed(() => COMPOSE_ROUTES.has(route.meta?.name))
const tabs = computed(() => {
  const name = route.meta?.name
  return [
    { name: 'email',   labelKey: 'mailSection',   icon: 'psg:inbox',    active: MAIL_ROUTES.has(name) },
    { name: 'search',  labelKey: 'search',        icon: 'psg:search',   active: name === 'search' },
    { name: 'star',    labelKey: 'starred',       icon: 'psg:star',     active: name === 'star' },
    { name: 'setting', labelKey: 'settings',      icon: 'psg:user',     active: name === 'setting' },
  ]
})

function go(name) {
  if (route.meta?.name === name) return
  router.push({ name })
}

function openCompose() {
  uiStore.writerRef?.open?.()
}
</script>

<style scoped lang="scss">
/* Edge-to-edge tab bar; the open tab has a pill behind its icon. */
.m-tabbar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  height: calc(64px + env(safe-area-inset-bottom, 0px));
  padding-bottom: env(safe-area-inset-bottom, 0px);
  border-top: 1px solid var(--psg-border);
  background: var(--psg-surface);
}

.m-tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 100%;
  border: 0;
  background: transparent;
  color: var(--psg-text-muted);
  font: inherit;
  font-size: 11px;
  font-weight: 400;
  transition: color var(--psg-dur-fast) var(--psg-ease);

  &.active {
    color: var(--psg-text);
    font-weight: 600;

    svg { background: var(--psg-surface-active); color: var(--psg-primary); }
  }

  svg {
    box-sizing: content-box;
    padding: 3px 16px;
    border-radius: var(--psg-radius-full);
    transition: background-color var(--psg-dur-fast) var(--psg-ease);
  }
}

.m-fab {
  position: fixed;
  right: 16px;
  bottom: calc(80px + env(safe-area-inset-bottom, 0px));
  z-index: 31;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 20px 0 16px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: var(--psg-primary);
  color: var(--psg-on-primary);
  font: inherit;
  font-weight: 600;
  box-shadow: var(--psg-shadow-md);
  transition: transform var(--psg-dur-fast) var(--psg-ease);

  &:active { transform: scale(.97); }
}
</style>
