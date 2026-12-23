<template>
  <el-dialog v-model="visible" :title="title" width="min(420px, calc(100vw - 24px))" @closed="reset">
    <!-- Turning it on: scan, then prove the app works. -->
    <form v-if="step === 'setup'" class="tf-form" @submit.prevent="enable">
      <p class="tf-text">{{ $t('twoFactorScan') }}</p>
      <div class="tf-qr" v-html="qrSvg"></div>
      <div class="tf-secret">
        <span>{{ $t('twoFactorSecret') }}</span>
        <code>{{ groupedSecret }}</code>
        <button type="button" class="psg-link" @click="copy(secret)">{{ $t('copy') }}</button>
      </div>
      <label class="tf-label" for="tf-setup-code">{{ $t('twoFactorEnterCode') }}</label>
      <el-input id="tf-setup-code" v-model="code" autocomplete="one-time-code" inputmode="numeric" maxlength="6"/>
      <el-button type="primary" native-type="submit" :loading="busy" :disabled="code.trim().length < 6">{{ $t('twoFactorTurnOn') }}</el-button>
    </form>

    <!-- Shown once, after turning it on or asking for new codes. -->
    <div v-else-if="step === 'codes'" class="tf-form">
      <p class="tf-text">{{ $t('twoFactorCodesDesc') }}</p>
      <ul class="tf-codes">
        <li v-for="item in backupCodes" :key="item">{{ item }}</li>
      </ul>
      <div class="tf-actions">
        <el-button @click="copy(backupCodes.join('\n'))">{{ $t('copy') }}</el-button>
        <el-button @click="download">{{ $t('attDownload') }}</el-button>
        <el-button type="primary" @click="visible = false">{{ $t('twoFactorCodesSaved') }}</el-button>
      </div>
    </div>

    <!-- Already on: both changes need a current code. -->
    <div v-else-if="step === 'manage'" class="tf-form">
      <p class="tf-text">{{ $t('twoFactorManageDesc', { n: status.backupLeft }, status.backupLeft) }}</p>
      <label class="tf-label" for="tf-manage-code">{{ $t('twoFactorCode') }}</label>
      <el-input id="tf-manage-code" v-model="code" autocomplete="one-time-code" maxlength="16"/>
      <div class="tf-actions">
        <el-button type="danger" plain :loading="busy" :disabled="!code.trim()" @click="disable">{{ $t('twoFactorTurnOff') }}</el-button>
        <el-button type="primary" :loading="busy" :disabled="!code.trim()" @click="renewCodes">{{ $t('twoFactorNewCodes') }}</el-button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import qrcode from 'qrcode-generator'
import { twoFactorSetup, twoFactorEnable, twoFactorDisable, twoFactorBackupCodes } from '@/request/my.js'

const props = defineProps({ status: { type: Object, required: true } })
const emit = defineEmits(['changed'])
const { t } = useI18n()

const visible = ref(false)
const step = ref('')
const secret = ref('')
const qrSvg = ref('')
const code = ref('')
const busy = ref(false)
const backupCodes = ref([])

const title = computed(() => step.value === 'codes' ? t('twoFactorCodesTitle') : t('twoFactorTitle'))
const groupedSecret = computed(() => secret.value.replace(/(.{4})(?=.)/g, '$1 '))

async function open() {
  if (props.status.enabled) {
    step.value = 'manage'
    visible.value = true
    return
  }
  const data = await twoFactorSetup()
  secret.value = data.secret
  // Drawn here: the secret must never reach a QR service.
  const qr = qrcode(0, 'M')
  qr.addData(data.uri)
  qr.make()
  qrSvg.value = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })
  step.value = 'setup'
  visible.value = true
}

function reset() {
  step.value = secret.value = qrSvg.value = code.value = ''
  backupCodes.value = []
}

async function run(request, then) {
  if (busy.value) return
  busy.value = true
  try {
    then(await request(code.value.trim()))
    emit('changed')
  } catch {
    // The request layer has already shown why.
  } finally {
    code.value = ''
    busy.value = false
  }
}

function showCodes(data) {
  backupCodes.value = data.backupCodes
  step.value = 'codes'
}

const enable = () => run(twoFactorEnable, showCodes)
const renewCodes = () => run(twoFactorBackupCodes, showCodes)
const disable = () => run(twoFactorDisable, () => {
  visible.value = false
  ElMessage({ message: t('twoFactorOffDone'), type: 'success', plain: true })
})

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage({ message: t('copySuccessMsg'), type: 'success', plain: true })
  } catch {
    ElMessage({ message: t('copyFailMsg'), type: 'error', plain: true })
  }
}

function download() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([`PSG Mail\n\n${backupCodes.value.join('\n')}\n`], { type: 'text/plain' }))
  link.download = 'psg-mail-backup-codes.txt'
  link.click()
  URL.revokeObjectURL(link.href)
}

defineExpose({ open })
</script>

<style scoped lang="scss">
.tf-form { display: flex; flex-direction: column; gap: 14px; padding-bottom: 8px; }
.tf-text { margin: 0; font-size: 14px; line-height: 1.55; color: var(--psg-text-secondary); }
/* Scanners need dark on light, in the dark theme too. */
.tf-qr {
  align-self: center;
  width: 196px;
  border-radius: var(--psg-radius-lg);
  overflow: hidden;
  background: #fff;
  :deep(svg) { display: block; width: 100%; height: auto; }
}
.tf-secret {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px;
  font-size: 13px; color: var(--psg-text-secondary);
  code { flex: 1 1 100%; order: 3; font-size: 13px; color: var(--psg-text); overflow-wrap: anywhere; }
}
.tf-label { font-size: 13px; font-weight: 500; color: var(--psg-text-secondary); margin-bottom: -6px; }
.tf-codes {
  display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px;
  margin: 0; padding: 16px 20px; list-style: none;
  border-radius: var(--psg-radius-lg); background: var(--psg-card);
  font-family: var(--psg-font-mono, monospace); font-size: 14px; color: var(--psg-text);
}
.tf-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; :deep(.el-button) { margin: 0; } }
</style>
