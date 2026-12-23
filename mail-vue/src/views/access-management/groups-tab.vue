<template>
  <div class="tab-panel">
    <p class="groups-intro">{{ $t('mailGroupIntro') }}</p>

    <div v-if="loading" class="groups-loading"><Loading /></div>
    <EmptyState v-else-if="loadError" icon="psg:warning" :title="$t('mailGroupLoadFailed')" :cta-text="$t('retry')" @cta="load" />
    <EmptyState v-else-if="!groups.length" icon="psg:group" :title="$t('mailGroupEmpty')"
                :cta-text="$t('mailGroupAdd')" @cta="openCreate" />
    <ul v-else class="group-list">
      <li v-for="group in groups" :key="group.groupId" class="group-card">
        <div class="group-head">
          <div class="group-id">
            <strong>{{ group.name || group.email.split('@')[0] }}</strong>
            <span>{{ group.email }}</span>
          </div>
          <MoreMenu v-if="hasPerm('user:add')" :aria-label="$t('more')">
            <el-dropdown-item @click="openEdit(group)">{{ $t('mailGroupEdit') }}</el-dropdown-item>
            <el-dropdown-item class="danger" divided @click="remove(group)">{{ $t('delete') }}</el-dropdown-item>
          </MoreMenu>
        </div>
        <p class="group-allow">{{ $t(ALLOW.find(item => item.value === group.allow).label) }}</p>
        <p class="group-members">
          <span>{{ $t('mailGroupMemberCount', { n: group.members.length }, group.members.length) }}</span>
          {{ group.members.join($t('listSeparator')) }}
        </p>
      </li>
    </ul>

    <el-drawer v-model="formOpen" direction="rtl" size="min(420px, 100vw)" :close-on-click-modal="false"
               :title="form.groupId ? $t('mailGroupEdit') : $t('mailGroupAdd')">
      <form class="group-form" @submit.prevent="save">
        <label for="group-email">{{ $t('mailGroupAddress') }}</label>
        <div class="group-address">
          <el-input id="group-email" v-model="form.prefix" autocomplete="off" />
          <el-select v-model="form.domain" :aria-label="$t('mailGroupAddress')">
            <el-option v-for="domain in settingStore.domainList" :key="domain" :value="domain" :label="domain" />
          </el-select>
        </div>
        <label for="group-name">{{ $t('mailGroupName') }}</label>
        <el-input id="group-name" v-model="form.name" maxlength="60" autocomplete="off" />
        <label for="group-members">{{ $t('mailGroupMembers') }}</label>
        <el-select id="group-members" v-model="form.members" multiple filterable remote allow-create default-first-option
                   :reserve-keyword="false" :remote-method="findMembers" :placeholder="$t('mailGroupMembersHint')">
          <el-option v-for="address in candidates" :key="address" :value="address" :label="address" />
        </el-select>
        <fieldset>
          <legend>{{ $t('mailGroupAllow') }}</legend>
          <el-radio-group v-model="form.allow">
            <el-radio v-for="item in ALLOW" :key="item.value" :value="item.value">{{ $t(item.label) }}</el-radio>
          </el-radio-group>
        </fieldset>
      </form>
      <template #footer>
        <el-button @click="formOpen = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" :loading="saving" @click="save">{{ $t('save') }}</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Loading from '@/components/loading/index.vue'
import EmptyState from './components/EmptyState.vue'
import MoreMenu from './components/MoreMenu.vue'
import { useSettingStore } from '@/store/setting.js'
import { hasPerm } from '@/perm/perm.js'
import { userList } from '@/request/user.js'
import { mailGroupList, mailGroupSave, mailGroupDelete } from '@/request/mail-group.js'

const { t } = useI18n()
const settingStore = useSettingStore()

const ALLOW = [
  { value: 0, label: 'mailGroupAllowAnyone' },
  { value: 1, label: 'mailGroupAllowSite' },
  { value: 2, label: 'mailGroupAllowMembers' },
]

const groups = ref([])
const loading = ref(true)
const loadError = ref(false)
const formOpen = ref(false)
const saving = ref(false)
const candidates = ref([])
const form = reactive({ groupId: 0, prefix: '', domain: '', name: '', members: [], allow: 0 })

async function load() {
  loading.value = true
  loadError.value = false
  try {
    groups.value = await mailGroupList()
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}
load()

function openForm(values) {
  Object.assign(form, values)
  candidates.value = [...form.members]
  formOpen.value = true
  findMembers('')
}

const openCreate = () => openForm({ groupId: 0, prefix: '', domain: settingStore.domainList[0] || '', name: '', members: [], allow: 0 })
const openEdit = group => {
  const [prefix, domain] = group.email.split('@')
  openForm({ groupId: group.groupId, prefix, domain: `@${domain}`, name: group.name, members: [...group.members], allow: group.allow })
}

// Suggestions are the users' own addresses; any other mailbox can be typed in.
async function findMembers(keyword) {
  try {
    const data = await userList({ email: keyword.trim(), num: 1, size: 20, status: -1, timeSort: 0 })
    candidates.value = [...new Set([...form.members, ...data.list.map(user => user.email)])]
  } catch {}
}

async function save() {
  if (!form.prefix.trim() || !form.members.length) {
    ElMessage({ message: t('mailGroupIncomplete'), type: 'error', plain: true })
    return
  }
  saving.value = true
  try {
    await mailGroupSave({
      groupId: form.groupId, email: form.prefix.trim() + form.domain, name: form.name, allow: form.allow, members: form.members,
    })
    formOpen.value = false
    ElMessage({ message: t('saveSuccessMsg'), type: 'success', plain: true })
    load()
  } catch {
    // The request layer has already shown why.
  } finally {
    saving.value = false
  }
}

function remove(group) {
  ElMessageBox.confirm(t('mailGroupDeleteConfirm', { email: group.email }), {
    confirmButtonText: t('delete'), cancelButtonText: t('cancel'), type: 'warning',
  }).then(() => mailGroupDelete(group.groupId).then(() => {
    ElMessage({ message: t('delSuccessMsg'), type: 'success', plain: true })
    load()
  })).catch(() => {})
}

defineExpose({ openCreate })
</script>

<style scoped lang="scss">
.tab-panel { display: flex; flex-direction: column; gap: 16px; }
.groups-intro { margin: 0; max-width: 68ch; font-size: 14px; line-height: 1.55; color: var(--psg-text-secondary); }
.groups-loading { display: flex; justify-content: center; padding: 48px 0; }
.group-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none; }
.group-card {
  --psg-field: var(--psg-surface);
  padding: 16px 18px;
  border-radius: var(--psg-radius-lg);
  background: var(--psg-card);
}
.group-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.group-id {
  min-width: 0;
  strong { display: block; font-size: 15px; font-weight: 600; color: var(--psg-text); overflow-wrap: anywhere; }
  span { font-size: 13px; color: var(--psg-text-secondary); overflow-wrap: anywhere; }
}
.group-allow { margin: 10px 0 0; font-size: 13px; color: var(--psg-text-secondary); }
.group-members {
  margin: 4px 0 0; font-size: 13px; line-height: 1.5; color: var(--psg-text-secondary); overflow-wrap: anywhere;
  span { color: var(--psg-text); font-weight: 500; margin-right: 4px; }
}
.group-form {
  display: flex; flex-direction: column; gap: 8px; padding: 0 20px;
  label, legend { margin-top: 10px; padding: 0; font-size: 13px; font-weight: 500; color: var(--psg-text-secondary); }
  fieldset { margin: 0; padding: 0; border: 0; }
  :deep(.el-radio-group) { flex-direction: column; align-items: flex-start; margin-top: 4px; }
}
.group-address { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
</style>
