<template>
  <div id="login-box" :class="{ 'has-bg': !!background }" v-loading="oauthLoading" :element-loading-text="$t('loggingIn')">
    <!-- Optional admin-configured background image -->
    <div v-if="background" class="custom-bg" :style="background"></div>

    <Panorama v-if="!background" />

    <!-- ── Left: headline on the sky, the panorama below it ── -->
    <div class="brand-panel">
      <div class="brand-top">
        <BrandLogo class="brand-mark" />
        <span class="brand-name">PSG Mail</span>
      </div>

      <div class="brand-editorial">
        <h1 class="brand-wordmark">{{ $t('loginHeroTitle') }}</h1>
        <p class="brand-caption">{{ $t('brandPanelLine') }}</p>
      </div>
    </div>

    <!-- ── Right auth column ── -->
    <div class="form-wrapper">
      <div class="container" :style="containerStyle">

        <!-- Compact brand header (shown when brand panel is hidden) -->
        <div class="card-brand">
          <BrandLogo class="brand-mark" />
          <div class="card-brand-meta">
            <span class="card-brand-name">PSG Mail</span>
            <span class="card-brand-sub">Panorama Scholarly Group</span>
          </div>
        </div>

        <span class="form-title">{{ formTitle }}</span>
        <span class="form-desc">{{ formDesc }}</span>

        <div v-show="show === 'login'">
          <label class="field-label">{{ $t('emailAccount') }}</label>
          <el-input :class="!hideLoginDomain ? 'email-input' : ''" v-model="form.email"
                    type="text" :placeholder="$t('emailAccount')" autocomplete="off">
            <template #append v-if="!hideLoginDomain">
              <div @click.stop="openSelect">
                <el-select
                    v-if="show === 'login'"
                    ref="mySelect"
                    v-model="suffix"
                    :placeholder="$t('select')"
                    class="select"
                >
                  <el-option
                      v-for="item in domainList"
                      :key="item"
                      :label="item"
                      :value="item"
                  />
                </el-select>
                <div style="color: var(--psg-text)">
                  <span>{{ suffix }}</span>
                  <Icon class="setting-icon" icon="psg:chevron-down" width="20" height="20"/>
                </div>
              </div>
            </template>
          </el-input>
          <label class="field-label">{{ $t('password') }}</label>
          <el-input v-model="form.password" :placeholder="$t('password')" type="password" autocomplete="off"
                    @keyup.enter="submit">
          </el-input>

          <div class="form-options">
            <el-checkbox v-model="rememberMe" class="remember-check">{{ $t('rememberMe') }}</el-checkbox>
            <button type="button" class="text-link" @click="openChangePassword">{{ $t('changePassword') }}</button>
          </div>

          <el-button class="btn" type="primary" @click="submit" :loading="loginLoading"
          >{{ $t('loginBtn') }}
          </el-button>


          <el-button class="btn btn-oauth" v-if="settingStore.settings.linuxdoSwitch" @click="linuxDoLogin">
            <el-avatar src="/image/linuxdo.webp" :size="18" style="margin-right: 10px" />LinuxDo
          </el-button>
        </div>
        <!-- Second step of a two-step sign-in -->
        <form v-if="show === 'code'" @submit.prevent="submitCode">
          <label class="field-label" for="two-factor-code">{{ $t('twoFactorCode') }}</label>
          <el-input id="two-factor-code" ref="codeInputRef" v-model="twoFactorCode" autocomplete="one-time-code"
                    autocapitalize="none" spellcheck="false" maxlength="16" @input="onCodeInput"/>
          <p class="code-hint">{{ $t('twoFactorBackupHint') }}</p>
          <el-button class="btn" type="primary" native-type="submit" :loading="loginLoading">{{ $t('loginBtn') }}</el-button>
          <button type="button" class="text-link code-back" @click="leaveCodeStep">{{ $t('back') }}</button>
        </form>
        <div v-show="show === 'register'">
          <!-- Registration always shows the domain, regardless of the admin's
               "hide sign-in domain" setting: that toggle is meant to stop
               login-page domain enumeration, but hiding it here just leaves
               new registrants with no way to know what @domain their new
               address will get. -->
          <el-input class="email-input" v-model="registerForm.email" type="text" :placeholder="$t('emailAccount')"
                    autocomplete="off">
            <template #append>
              <div @click.stop="openSelect">
                <el-select
                    v-if="show === 'register'"
                    ref="mySelect"
                    v-model="suffix"
                    :placeholder="$t('select')"
                    class="select"
                >
                  <el-option
                      v-for="item in domainList"
                      :key="item"
                      :label="item"
                      :value="item"
                  />
                </el-select>
                <div>
                  <span>{{ suffix }}</span>
                  <Icon class="setting-icon" icon="psg:chevron-down" width="20" height="20"/>
                </div>
              </div>
            </template>
          </el-input>
          <el-input v-model="registerForm.name" :placeholder="$t('namePlaceholder')" type="text" autocomplete="off"/>
          <el-input v-model="registerForm.password" :placeholder="$t('password')" type="password" autocomplete="off"/>
          <el-input v-model="registerForm.confirmPassword" :placeholder="$t('confirmPwd')" type="password"
                    autocomplete="off"/>
          <el-input v-if="settingStore.settings.regKey === 0" v-model="registerForm.code" :placeholder="$t('regKey')"
                    type="text" autocomplete="off"/>
          <el-input v-if="settingStore.settings.regKey === 2" v-model="registerForm.code"
                    :placeholder="$t('regKeyOptional')" type="text" autocomplete="off"/>
          <div v-show="verifyShow"
               class="register-turnstile"
               :data-sitekey="settingStore.settings.siteKey"
               data-callback="onTurnstileSuccess"
               data-error-callback="onTurnstileError"
               data-after-interactive-callback="loadAfter"
               data-before-interactive-callback="loadBefore"
          >
            <span style="font-size: 12px;color: var(--psg-danger)" v-if="botJsError">{{ $t('verifyModuleFailed') }}
              <el-button link type="primary" size="small" :loading="turnstileRetrying" @click="retryTurnstile">{{ $t('verifyRetry') }}</el-button>
            </span>
          </div>
          <el-button class="btn" style="margin: 0" type="primary" @click="submitRegister" :loading="registerLoading"
          >{{ $t('regBtn') }}
          </el-button>
          <el-button v-if="settingStore.settings.linuxdoSwitch" class="btn btn-oauth" style="margin-top: 10px"  @click="linuxDoLogin">
            <el-avatar src="/image/linuxdo.webp" :size="18" style="margin-right: 10px" />LinuxDo
          </el-button>
        </div>
        <template v-if="settingStore.settings.register === 0 && show !== 'code'">
          <div class="switch" @click="openRegister" v-if="show === 'login'">{{ $t('noAccount') }}
            <span>{{ $t('regSwitch') }}</span></div>
          <div class="switch" @click="show = 'login'" v-else>{{ $t('hasAccount') }} <span>{{ $t('loginSwitch') }}</span>
          </div>
        </template>

        <div class="authorized-note">{{ $t('authorizedNote') }}</div>
      </div>
    </div>
    <el-dialog class="bind-dialog" v-model="showBindForm" :title="$t('bindEmailTitle')">
      <div class="bind-container">
        <el-input :class="!hideLoginDomain ? 'email-input' : ''" v-model="bindForm.email" type="text" :placeholder="$t('emailAccount')" autocomplete="off">
          <template #append v-if="!hideLoginDomain">
            <div @click.stop="openSelect">
              <el-select
                  ref="mySelect"
                  v-model="suffix"
                  :placeholder="$t('select')"
                  class="select"
              >
                <el-option
                    v-for="item in domainList"
                    :key="item"
                    :label="item"
                    :value="item"
                />
              </el-select>
              <div>
                <span>{{ suffix }}</span>
                <Icon class="setting-icon" icon="psg:chevron-down" width="20" height="20"/>
              </div>
            </div>
          </template>
        </el-input>
        <el-input v-if="settingStore.settings.regKey === 0" v-model="bindForm.code" :placeholder="$t('regKey')"
                  type="text" autocomplete="off"/>
        <el-input v-if="settingStore.settings.regKey === 2" v-model="bindForm.code"
                  :placeholder="$t('regKeyOptional')" type="text" autocomplete="off"/>
        <el-button class="btn" type="primary" @click="bind" :loading="bindLoading">{{ $t('bind') }}</el-button>
      </div>
    </el-dialog>
    <el-dialog
      class="password-dialog"
      v-model="changePasswordShow"
      :title="$t('changePassword')"
      width="420"
      :close-on-click-modal="!changePasswordLoading"
      :close-on-press-escape="!changePasswordLoading"
      @closed="resetChangePassword"
    >
      <div class="password-dialog-content">
        <p class="password-dialog-hint">{{ $t('changePasswordLoginHint') }}</p>

        <div class="password-field">
          <label class="field-label">{{ $t('emailAccount') }}</label>
          <el-input
            class="password-input"
            v-model="changeForm.email"
            type="email"
            :placeholder="$t('emailAccount')"
            autocomplete="username"
            @keyup.enter="submitChangePassword"
          />
        </div>

        <div class="password-field">
          <label class="field-label">{{ $t('currentPassword') }}</label>
          <el-input
            class="password-input"
            v-model="changeForm.currentPassword"
            type="password"
            :placeholder="$t('currentPassword')"
            autocomplete="current-password"
            show-password
            @keyup.enter="submitChangePassword"
          />
        </div>

        <div class="password-field">
          <label class="field-label">{{ $t('newPassword') }}</label>
          <el-input
            class="password-input"
            v-model="changeForm.newPassword"
            type="password"
            :placeholder="$t('newPassword')"
            autocomplete="new-password"
            show-password
            @keyup.enter="submitChangePassword"
          />
        </div>

        <div class="password-field">
          <label class="field-label">{{ $t('confirmPassword') }}</label>
          <el-input
            class="password-input"
            v-model="changeForm.confirmPassword"
            type="password"
            :placeholder="$t('confirmPassword')"
            autocomplete="new-password"
            show-password
            @keyup.enter="submitChangePassword"
          />
        </div>

        <div v-if="changeNeedsCode" class="password-field">
          <label class="field-label">{{ $t('twoFactorCode') }}</label>
          <el-input
            class="password-input"
            v-model="changeForm.code"
            autocomplete="one-time-code"
            maxlength="16"
            @keyup.enter="submitChangePassword"
          />
        </div>

        <div class="password-security-note">
          <Icon icon="psg:info-circle" width="17" height="17" aria-hidden="true" />
          <span>{{ $t('forgotPasswordMsg') }}</span>
        </div>

        <el-button class="btn password-submit" type="primary" :loading="changePasswordLoading" @click="submitChangePassword">
          {{ $t('changePwdBtn') }}
        </el-button>
      </div>
    </el-dialog>
    <!-- Language switcher — fixed top-right -->
    <el-dropdown class="lang-switcher" placement="bottom-end" trigger="click">
      <button class="lang-btn" :title="$t('switchLanguage')" :aria-label="$t('switchLanguage')">
        <Icon icon="psg:globe" width="18" height="18" aria-hidden="true" />
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="item in LANGUAGES" :key="item.value" @click="changeLang(item.value)">
            <span class="lang-option">
              <span class="lang-mark" :class="{ active: settingStore.lang === item.value }">{{ item.mark }}</span>
              {{ item.label }}
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <a v-show="settingStore.settings.projectLink" class="psg-link" href="https://panorama-sg.com" target="_blank">
      <span class="psg-link-text">PSG</span>
    </a>
  </div>
</template>

<script setup>
import { loadTurnstile } from '@/utils/turnstile-script.js'
import BrandLogo from "@/components/brand-logo/index.vue"
import Panorama from "@/components/panorama/index.vue";
import router from "@/router";
import {computed, nextTick, reactive, ref} from "vue";
import {changePassword, login, loginTwoFactor, register} from "@/request/login.js";
import {websiteConfig} from "@/request/setting.js";
import {isEmail} from "@/utils/verify-utils.js";
import {useSettingStore} from "@/store/setting.js";
import {useAccountStore} from "@/store/account.js";
import {useUserStore} from "@/store/user.js";
import {useUiStore} from "@/store/ui.js";
import {Icon} from "@iconify/vue";
import {cvtR2Url} from "@/utils/convert.js";
import {loginUserInfo} from "@/request/my.js";
import {permsToRouter} from "@/perm/perm.js";
import {useI18n} from "vue-i18n";
import {LANGUAGES} from "@/i18n/index.js";
import {oauthBindUser, oauthLinuxDoLogin} from "@/request/ouath.js";
import {initPushNotifications} from "@/init/init.js";

const {t} = useI18n();

const accountStore = useAccountStore();
const userStore = useUserStore();
const uiStore = useUiStore();
const settingStore = useSettingStore();
const loginLoading = ref(false)
const bindLoading = ref(false)
const oauthLoading = ref(false);
const showBindForm = ref(false);
const changePasswordShow = ref(false);
const changePasswordLoading = ref(false);
// 'login' | 'code' (second step) | 'register'
const show = ref('login')
const formTitle = computed(() => t({ login: 'loginHeading', code: 'twoFactorTitle', register: 'regBtn' }[show.value]))
const formDesc = computed(() => t({ login: 'loginSubtitle', code: 'twoFactorLoginDesc', register: 'regTitle' }[show.value]))
const twoFactorCode = ref('')
const codeInputRef = ref(null)
let twoFactorTicket = ''
const changeNeedsCode = ref(false)
const rememberMe = ref(false)

const changeForm = reactive({
  email: '',
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
  code: ''
})

function persistRemember() {
  if (rememberMe.value && form.email) {
    localStorage.setItem('rememberLogin', JSON.stringify({ email: form.email, suffix: suffix.value }))
  } else {
    localStorage.removeItem('rememberLogin')
  }
}

function changeLang(lang) {
  let setting = {}
  try { setting = JSON.parse(localStorage.getItem('setting') || '{}') } catch {}
  localStorage.setItem('setting', JSON.stringify({ ...setting, lang }))
  window.location.reload()
}

function forgotPassword() {
  changePasswordShow.value = false
  ElMessageBox.alert(t('forgotPasswordMsg'), t('forgotPassword'), {
    confirmButtonText: t('confirm'),
    type: 'info',
  }).catch(() => {})
}

function openChangePassword() {
  const rawEmail = String(form.email || '').trim()
  const candidate = isEmail(rawEmail) ? rawEmail : getFullEmail(rawEmail)
  changeForm.email = isEmail(candidate) ? candidate : ''
  changePasswordShow.value = true
}

function resetChangePassword() {
  changeForm.email = ''
  changeForm.currentPassword = ''
  changeForm.newPassword = ''
  changeForm.confirmPassword = ''
  changeForm.code = ''
  changeNeedsCode.value = false
}

function submitChangePassword() {
  const email = String(changeForm.email || '').trim()
  if (!isEmail(email)) {
    ElMessage({ message: t('notEmailMsg'), type: 'error', plain: true })
    return
  }
  if (!changeForm.currentPassword) {
    ElMessage({ message: t('emptyCurrentPwdMsg'), type: 'error', plain: true })
    return
  }
  if (!changeForm.newPassword) {
    ElMessage({ message: t('emptyPwdMsg'), type: 'error', plain: true })
    return
  }
  if (changeForm.newPassword.length < 8) {
    ElMessage({ message: t('pwdLengthMsg'), type: 'error', plain: true })
    return
  }
  if (changeForm.newPassword.length > 30) {
    ElMessage({ message: t('passwordMaxLengthMsg'), type: 'error', plain: true })
    return
  }
  if (changeForm.newPassword === changeForm.currentPassword) {
    ElMessage({ message: t('passwordSameMsg'), type: 'error', plain: true })
    return
  }
  if (changeForm.newPassword !== changeForm.confirmPassword) {
    ElMessage({ message: t('confirmPwdFailMsg'), type: 'error', plain: true })
    return
  }

  changePasswordLoading.value = true
  changePassword(email, changeForm.currentPassword, changeForm.newPassword, changeForm.code.trim())
    .then(() => {
      changePasswordShow.value = false
      ElMessage({ message: t('passwordChangeSuccess'), type: 'success', plain: true })
    })
    .catch(e => { if (e?.code === 428) changeNeedsCode.value = true })
    .finally(() => { changePasswordLoading.value = false })
}

const bindForm = reactive({
  email: '',
  oauthUserId: '',
  code: ''
})

const form = reactive({
  email: '',
  password: '',

});
const mySelect = ref()
const suffix = ref('')
const registerForm = reactive({
  email: '',
  name: '',
  password: '',
  confirmPassword: '',
  code: null
})
const domainList = settingStore.domainList;
const registerLoading = ref(false)
suffix.value = domainList[0]

// Restore remembered institutional address (local only — never the password)
try {
  const remembered = JSON.parse(localStorage.getItem('rememberLogin') || 'null')
  if (remembered && remembered.email) {
    rememberMe.value = true
    form.email = remembered.email
    if (remembered.suffix && domainList.includes(remembered.suffix)) suffix.value = remembered.suffix
  }
} catch (e) { /* ignore malformed cache */ }
const verifyShow = ref(false)
let verifyToken = ''
let turnstileId = null
let botJsError = ref(false)
const turnstileRetrying = ref(false)

// The error message's retry: fetch the Turnstile script again if it never
// loaded, then render a fresh widget, without reloading the page.
async function retryTurnstile() {
  turnstileRetrying.value = true
  botJsError.value = false
  try {
    if (turnstileId && window.turnstile) {
      try { window.turnstile.remove(turnstileId) } catch (e) { /* already gone */ }
    }
    turnstileId = null
    const turnstile = await loadTurnstile({ force: !window.turnstile })
    await nextTick()
    turnstileId = turnstile.render('.register-turnstile')
    verifyErrorCount = 0
    startTurnstileWatchdog()
  } catch (e) {
    botJsError.value = true
  } finally {
    turnstileRetrying.value = false
  }
}
let verifyErrorCount = 0
// Cloudflare's hosted Turnstile script can fail internally (seen in the
// wild as an uncaught "DOMParser is not defined" from within its own code)
// without ever calling data-error-callback — the widget just never
// completes. Only the synchronous render() throw was covered before, so a
// user hitting this got stuck on the register form with no feedback at
// all. This watchdog surfaces the existing "verification module failed"
// message if the challenge hasn't succeeded a few seconds after showing.
let turnstileWatchdog = null
function startTurnstileWatchdog() {
  clearTimeout(turnstileWatchdog)
  turnstileWatchdog = setTimeout(() => {
    if (!verifyToken && !botJsError.value) botJsError.value = true
  }, 8000)
}

window.onTurnstileSuccess = (token) => {
  verifyToken = token;
  clearTimeout(turnstileWatchdog)
};

window.onTurnstileError = (e) => {
  if (verifyErrorCount >= 4) {
    return
  }
  verifyErrorCount++
  setTimeout(() => {
    nextTick(() => {
      if (!turnstileId) {
        turnstileId = window.turnstile.render('.register-turnstile')
      } else {
        window.turnstile.reset(turnstileId);
      }
    })
  }, 1500)
};

window.loadAfter = () => {}
window.loadBefore = () => {}

const loginOpacity = computed(() => {
  const opacity = settingStore.settings.loginOpacity
  return uiStore.dark ? `rgba(0, 0, 0, ${opacity})` : `rgba(255, 255, 255, ${opacity})`
})

const containerStyle = computed(() => {
  if (!background.value) return {}
  return {background: loginOpacity.value}
})

const loginDarkenFactor = computed(() => {
  const factor = Number(settingStore.settings.loginDarkenFactor ?? 0)
  if (Number.isNaN(factor)) return 0
  return Math.min(1, Math.max(0, factor))
})

const hideLoginDomain = computed(() => settingStore.settings.loginDomain === 1)

const background = computed(() => {
  const bg = settingStore.settings.background
  if (!bg) return ''
  const bgUrl = cvtR2Url(bg)
  return {
    'background-image': `
      linear-gradient(rgba(0, 0, 0, ${loginDarkenFactor.value}), rgba(0, 0, 0, ${loginDarkenFactor.value})),
      url(${bgUrl})
    `,
    'background-repeat': 'no-repeat, no-repeat',
    'background-size': 'cover, cover',
    'background-position': 'center, center'
  }
})

const openSelect = () => {
  mySelect.value.toggleMenu()
}

// Registration ignores hideLoginDomain: its email input always shows and
// requires picking one of domainList's suffixes (see the template comment
// above the register email field), so the suffix must always be appended
// there. Login/bind still respect the admin's hide-domain setting, where a
// hidden domain means the user types their full existing address instead.
const getFullEmail = (email, alwaysAppendDomain = false) => {
  return (!alwaysAppendDomain && hideLoginDomain.value) ? email : email + suffix.value
}

const getEmailName = (email) => {
  return email.split('@')[0]
}

function linuxDoLogin() {
  const clientId = settingStore.settings.linuxdoClientId
  const redirectUri = encodeURIComponent(settingStore.settings.linuxdoCallbackUrl)
  window.location.href =
      `https://connect.linux.do/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=openid+profile+email`
}

linuxDoGetUser();

async function linuxDoGetUser() {

  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')

  if (code) {

    oauthLoading.value = true
    oauthLinuxDoLogin(code).then(data => {

      bindForm.oauthUserId = data.userInfo.oauthUserId;

      if (!data.token && !data.twoFactor) {
        showBindForm.value = true
        oauthLoading.value = false
        ElMessage({
          message: t('bindEmailRequired'),
          type: 'warning',
          duration: 4000,
          plain: true,
        })
        return;
      }

      return finishFirstStep(data);
    }).catch(() => {
      oauthLoading.value = false
    })
  }

  const cleanUrl = window.location.origin + window.location.pathname
  window.history.replaceState({}, '', cleanUrl)
}

function bind() {

  if (!bindForm.email) {
    ElMessage({
      message: t('emptyEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }


  if (getEmailName(bindForm.email).length < settingStore.settings.minEmailPrefix) {
    ElMessage({
      message: t('minEmailPrefix', {msg: settingStore.settings.minEmailPrefix}, Number(settingStore.settings.minEmailPrefix) || 2),
      type: 'error',
      plain: true,
    })
    return
  }

  let email = getFullEmail(bindForm.email);


  if (!isEmail(email)) {
    ElMessage({
      message: t('notEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (settingStore.settings.regKey === 0) {

    if (!bindForm.code) {

      ElMessage({
        message: t('emptyRegKeyMsg'),
        type: 'error',
        plain: true,
      })
      return
    }

  }

  const form = {email, oauthUserId: bindForm.oauthUserId, code: bindForm.code}

  bindLoading.value = true
  oauthBindUser(form).then(data => {
    return finishFirstStep(data)
  }).catch(() => {
    bindLoading.value = false
  })
}

const submit = () => {

  if (!form.email) {
    ElMessage({
      message: t('emptyEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  let email = getFullEmail(form.email);

  if (!isEmail(email)) {
    ElMessage({
      message: t('notEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (!form.password) {
    ElMessage({
      message: t('emptyPwdMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  persistRemember()
  loginLoading.value = true
  login(email, form.password).then(finishFirstStep).finally(() => {
    loginLoading.value = false
  })
}

// A signed-in session, or the second step for accounts that use one.
function finishFirstStep(data) {
  if (!data.twoFactor) return saveToken(data.token)
  twoFactorTicket = data.ticket
  twoFactorCode.value = ''
  showBindForm.value = false
  oauthLoading.value = false
  bindLoading.value = false
  show.value = 'code'
  nextTick(() => codeInputRef.value?.focus())
}

function leaveCodeStep() {
  twoFactorTicket = ''
  show.value = 'login'
}

// An app code is always six digits, so the sixth one signs in.
function onCodeInput(value) {
  if (/^\d{6}$/.test(value.trim())) submitCode()
}

function submitCode() {
  const code = twoFactorCode.value.trim()
  if (!code) {
    ElMessage({ message: t('twoFactorCodeEmpty'), type: 'error', plain: true })
    return
  }
  if (loginLoading.value) return
  loginLoading.value = true
  loginTwoFactor(twoFactorTicket, code).then(data => saveToken(data.token)).catch(() => {
    twoFactorCode.value = ''
    codeInputRef.value?.focus()
  }).finally(() => { loginLoading.value = false })
}

async function saveToken(token) {
  localStorage.setItem('token', token)
  refreshWebsiteConfig()
  const user = await loginUserInfo();
  accountStore.currentAccountId = user.account.accountId;
  accountStore.currentAccount = user.account;
  userStore.user = user;
  userStore.loadAvatar();
  const routers = permsToRouter(user.permKeys);
  routers.forEach(routerData => {
    router.addRoute('layout', routerData);
  });
  // init.js's init() only runs this on a full page load with a token
  // already in localStorage — a fresh in-SPA login (this function) never
  // triggers it otherwise, leaving Notification.permission === 'granted'
  // users unregistered until their next full reload. Fire-and-forget, same
  // as init.js.
  initPushNotifications();
  await router.replace({name: 'layout'})
  uiStore.showNotice()
  oauthLoading.value = false;
  bindLoading.value = false;
}

function refreshWebsiteConfig() {
  websiteConfig().then(setting => {
    settingStore.settings = setting
    settingStore.domainList = setting.domainList
    if (!suffix.value && setting.domainList.length > 0) {
      suffix.value = setting.domainList[0]
    }
    document.title = setting.title
  }).catch(() => {})
}

// The boot-time websiteConfig() call (init.js) returns an empty domainList
// whenever the admin's "hide sign-in domain" setting is on, since that
// request can't tell login and register apart. Registration needs the real
// list regardless — re-fetch it with forRegister=1 the moment the user
// actually switches to the register tab, which the backend only honors
// while registration is open (see setting-service.js websiteConfig()).
function openRegister() {
  show.value = 'register'
  if (domainList.length === 0) {
    websiteConfig(true).then(setting => {
      settingStore.domainList = setting.domainList
      domainList.length = 0
      domainList.push(...setting.domainList)
      if (!suffix.value && setting.domainList.length > 0) {
        suffix.value = setting.domainList[0]
      }
    }).catch(() => {})
  }
}


function submitRegister() {

  if (!registerForm.email) {
    ElMessage({
      message: t('emptyEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (getEmailName(registerForm.email).length < settingStore.settings.minEmailPrefix) {
    ElMessage({
      message: t('minEmailPrefix', {msg: settingStore.settings.minEmailPrefix}, Number(settingStore.settings.minEmailPrefix) || 2),
      type: 'error',
      plain: true,
    })
    return
  }

  const email = getFullEmail(registerForm.email, true);

  if (!isEmail(email)) {
    ElMessage({
      message: t('notEmailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (!registerForm.password) {
    ElMessage({
      message: t('emptyPwdMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (registerForm.password.length < 8) {
    ElMessage({
      message: t('pwdLengthMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (registerForm.password !== registerForm.confirmPassword) {

    ElMessage({
      message: t('confirmPwdFailMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (settingStore.settings.regKey === 0) {

    if (!registerForm.code) {

      ElMessage({
        message: t('emptyRegKeyMsg'),
        type: 'error',
        plain: true,
      })
      return
    }

  }

  if (!verifyToken && (settingStore.settings.registerVerify === 0 || (settingStore.settings.registerVerify === 2 && settingStore.settings.regVerifyOpen))) {
    if (!verifyShow.value) {
      verifyShow.value = true
      startTurnstileWatchdog()
      nextTick(() => {
        if (!turnstileId) {
          try {
            turnstileId = window.turnstile.render('.register-turnstile')
          } catch (e) {
            botJsError.value = true
          }
        } else {
          window.turnstile.reset('.register-turnstile')
        }
      })
    } else if (!botJsError.value) {
      ElMessage({
        message: t('botVerifyMsg'),
        type: "error",
        plain: true
      })
    }
    return;
  }

  registerLoading.value = true

  const form = {
    email,
    name: registerForm.name.trim(),
    password: registerForm.password,
    token: verifyToken,
    code: registerForm.code
  }

  register(form).then(({regVerifyOpen}) => {
    show.value = 'login'
    registerForm.email = ''
    registerForm.name = ''
    registerForm.password = ''
    registerForm.confirmPassword = ''
    registerForm.code = ''
    registerLoading.value = false
    verifyToken = ''
    settingStore.settings.regVerifyOpen = regVerifyOpen
    verifyShow.value = false
    ElMessage({
      message: t('regSuccessMsg'),
      type: 'success',
      plain: true,
    })
  }).catch(res => {

    registerLoading.value = false

    if (res.code === 400) {
      verifyToken = ''
      settingStore.settings.regVerifyOpen = true
      startTurnstileWatchdog()
      if (turnstileId) {
        window.turnstile.reset(turnstileId)
      } else {
        nextTick(() => {
          turnstileId = window.turnstile.render('.register-turnstile')
        })
      }
      verifyShow.value = true

    }
  });
}

</script>


<style>
.el-select-dropdown__item {
  padding: 0 15px;
}

.no-autofill-pwd {
  .el-input__inner {
    -webkit-text-security: disc !important;
  }
}
</style>


<style lang="scss" scoped>
/* ═══════════════════════════════════════════════════════════
   PSG Institutional Mail — Sign in
   The panorama fills the page; the form is a sheet in front of it. Supports Light and Dark via
   --psg-* tokens — no fixed-light lock.
   ═══════════════════════════════════════════════════════════ */

#login-box {
  height: 100%;
  width: 100%;
  display: flex;
  background: var(--psg-surface);
  overflow: hidden;
  position: relative;
  font-family: var(--psg-font-sans);
}

.custom-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}

/* The landscape ends just under the sheet's edge, so the tree at its right
   end is in view: beside the form on desktop, above it on phones. */
.panorama {
  right: calc(min(560px, 44vw) - 24px);

  @media (max-width: 980px) {
    right: 0;
    bottom: calc(76vh - 24px);
  }
}

/* ── Left: the brand column ─────────────────────────────────────── */
.brand-panel {
  position: relative;
  z-index: 1;
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 32px 64px 0;

  @media (max-width: 980px) { display: none; }
}

.brand-top { display: flex; align-items: center; gap: 10px; }

.brand-mark {
  width: 20px;
  height: 24px;
  flex-shrink: 0;
  color: var(--psg-text);
}

.brand-name { font-size: 16px; font-weight: 600; color: var(--psg-text); }

.brand-editorial { margin-top: clamp(40px, 11vh, 120px); max-width: 620px; }

.brand-wordmark {
  margin: 0;
  font-family: var(--psg-font-display);
  font-stretch: var(--psg-title-stretch);
  font-size: clamp(36px, 4vw, 58px);
  font-weight: var(--psg-title-weight);
  letter-spacing: -.02em;
  line-height: 1.12;
  color: var(--psg-text);
  text-wrap: balance;
}

.brand-caption {
  margin: 20px 0 0;
  max-width: 36rem;
  text-wrap: balance;
  font-size: 17px;
  line-height: 28px;
  color: var(--psg-text-secondary);
}

/* ── Right auth column ──────────────────────────────────────── */
.form-wrapper {
  position: relative;
  z-index: 1;
  flex: 0 0 min(560px, 44vw);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px;
  background: var(--psg-surface);
  border-radius: var(--psg-radius-xl) 0 0 var(--psg-radius-xl);
  box-shadow: var(--psg-shadow-lg);
  overflow-y: auto;

  /* No side panel: the sheet rises from the bottom edge and leaves a band
     of the landscape above it. */
  @media (max-width: 980px) {
    flex: 1 1 auto;
    align-items: flex-start;
    align-self: flex-end;
    max-height: calc(100% - 120px);
    height: calc(100% - 24vh);
    padding: 40px 32px;
    border-radius: var(--psg-radius-xl) var(--psg-radius-xl) 0 0;
  }
  @media (max-width: 767px) { padding: 28px 22px; }
}

.container {
  width: 100%;
  max-width: 380px;
  background: transparent;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
  display: flex;
  flex-direction: column;
}

/* Compact brand (shown when the side panel is hidden) */
.card-brand {
  display: none;
  align-items: center;
  gap: 10px;
  margin-bottom: 40px;

  @media (max-width: 980px) { display: flex; }
}

.card-brand-meta { display: flex; flex-direction: column; gap: 0; min-width: 0; }
.card-brand-name {
  font-size: 16px;
  font-weight: 500;
  color: var(--psg-text);
}
.card-brand-sub {
  font-size: 12px;
  color: var(--psg-text-muted);
}

.form-eyebrow {
  font-size: 12px;
  font-weight: 500;
  color: var(--psg-text-muted);
  margin-bottom: 12px;
}

.form-title {
  font-family: var(--psg-font-display);
  font-stretch: var(--psg-title-stretch);
  font-weight: var(--psg-title-weight);
  font-size: 27px;
  line-height: 36px;
  letter-spacing: -.01em;
  color: var(--psg-text);
}

.form-desc {
  margin-top: 4px;
  margin-bottom: 32px;
  color: var(--psg-text-secondary);
  font-size: 14px;
  line-height: 20px;
}

.field-label {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: var(--psg-text);
  margin: 0 0 8px;
}

/* ── Inputs ─────────────────────────────────────────────────── */
.el-input {
  width: 100%;
  margin-bottom: 16px;
}

:deep(.el-input__wrapper) {
  border-radius: var(--psg-radius-sm) !important;
  height: 40px;
}
:deep(.el-input__inner) {
  font-size: 14px !important;
  color: var(--psg-text) !important;
}

/* ── Email + domain group: one field, the domain in a muted end cap ── */
.email-input :deep(.el-input__wrapper) {
  border-top-left-radius: var(--psg-radius-sm) !important;
  border-bottom-left-radius: var(--psg-radius-sm) !important;
  border-top-right-radius: 0 !important;
  border-bottom-right-radius: 0 !important;
  height: 40px;
}
.email-input :deep(.el-input-group__append) {
  box-shadow: inset 0 1px 0 var(--psg-border), inset -1px 0 0 var(--psg-border), inset 0 -1px 0 var(--psg-border) !important;
  border: 0 !important;
  border-top-right-radius: var(--psg-radius-sm) !important;
  border-bottom-right-radius: var(--psg-radius-sm) !important;
  border-top-left-radius: 0 !important;
  border-bottom-left-radius: 0 !important;
  background: var(--psg-surface-muted) !important;
  padding: 0 12px !important;
  height: 40px;
  font-variant-numeric: tabular-nums;
  font-size: 13px !important;
  font-weight: 400 !important;
  white-space: nowrap;
  color: var(--psg-text-secondary) !important;
}

/* ── Options row ────────────────────────────────────────────── */
.form-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 24px;
}
.remember-check :deep(.el-checkbox__label) {
  font-size: 13px;
  color: var(--psg-text-secondary);
  padding-left: 8px;
}
.text-link {
  border: 0;
  padding: 0;
  background: transparent;
  font-family: inherit;
  font-size: 13px;
  font-weight: 400;
  color: var(--psg-text-secondary);
  cursor: pointer;
  text-align: right;
  transition: color var(--psg-dur-fast) var(--psg-ease);
}
.text-link:hover { color: var(--psg-text); text-decoration: underline; text-underline-offset: 3px; }

.code-hint { margin: 0 0 24px; font-size: 13px; line-height: 1.5; color: var(--psg-text-secondary); }
.code-back { display: block; margin: 18px auto 0; }

/* ── Buttons ────────────────────────────────────────────────── */
.btn {
  height: 42px;
  width: 100%;
  border-radius: var(--psg-radius-full);
  font-weight: 500;
  font-size: 14px;
}
.btn-oauth { margin: 12px 0 0 !important; }

/* ── Switch + note ──────────────────────────────────────────── */
.switch {
  margin-top: 24px;
  text-align: center;
  font-size: 13px;
  color: var(--psg-text-secondary);
  cursor: pointer;

  span {
    color: var(--psg-text);
    cursor: pointer;
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.authorized-note {
  margin-top: 32px;
  padding-top: 16px;
  border-top: 1px solid var(--psg-border);
  font-size: 12px;
  line-height: 18px;
  color: var(--psg-text-muted);
  text-align: center;
}

/* ── Has custom background: drop the panel, float the card ───── */
#login-box.has-bg .brand-panel { display: none; }
#login-box.has-bg .form-wrapper {
  flex: 1 1 auto;
  align-items: center;
  align-self: stretch;
  height: auto;
  max-height: none;
  background: transparent;
  border-radius: 0;
  box-shadow: none;
}
#login-box.has-bg .container {
  max-width: 420px;
  padding: 40px 36px 28px;
  border-radius: var(--psg-radius-xl);
  box-shadow: var(--psg-shadow-md);

  @media (max-width: 767px) { padding: 32px 22px 22px; }
}
#login-box.has-bg .card-brand { display: flex; }

/* ── Misc (preserved) ───────────────────────────────────────── */
.setting-icon {
  flex: none;
}

.select {
  position: absolute;
  right: 30px;
  width: 100px;
  opacity: 0;
  pointer-events: none;
}

/* The append slot's content is a plain <div><div><span>domain</span>
   <Icon/></div></div> with no layout of its own, so the chevron (an
   inline svg) sat on its own line below the domain text instead of
   beside it — the ".setting-icon{top:6px}" offset above was a failed
   attempt to nudge it into place without ever giving the row a flex
   context. Centering both wrapper divs as a single-line flex row (and
   dropping that offset) puts the text and chevron on one baseline. */
.email-input :deep(.el-input-group__append) > div {
  display: flex;
  align-items: center;
  height: 100%;
}
.email-input :deep(.el-input-group__append) > div > div {
  display: flex;
  align-items: center;
  gap: 4px;
}

.register-turnstile {
  margin-bottom: 18px;
}

:deep(.el-select-dropdown__item) {
  padding: 0 10px;
}

:deep(.bind-dialog) {
  width: 400px !important;
  @media (max-width: 440px) {
    width: calc(100% - 40px) !important;
    margin-right: 20px !important;
    margin-left: 20px !important;
  }
}

:deep(.password-dialog) {
  width: min(420px, calc(100vw - 24px)) !important;
  max-width: calc(100vw - 24px) !important;

  .el-dialog__header {
    padding: 18px 16px 12px;
  }

  .el-dialog__body {
    padding: 0 16px 18px;
    max-height: min(70vh, 560px);
    overflow-y: auto;
  }

  @media (max-width: 440px) {
    width: calc(100vw - 24px) !important;
    margin: 12px auto !important;
  }
}

.password-dialog-content {
  display: flex;
  flex-direction: column;

  :deep(.password-input) {
    width: 100%;
    margin: 0 !important;
  }

  :deep(.el-input__wrapper) {
    box-sizing: border-box;
    width: 100%;
    height: 46px;
    min-height: 46px;
    padding: 0 12px;
  }

  :deep(.el-input__inner) {
    box-sizing: border-box;
    height: 44px;
    padding: 0;
    line-height: 44px;
  }

  :deep(.el-input__suffix) {
    color: var(--psg-text-secondary);
  }

  :deep(.password-submit) {
    width: 100%;
    margin-top: 2px;
  }
}

.password-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 14px;

  .field-label {
    margin: 0;
  }
}

.password-dialog-hint {
  margin: 0 0 20px;
  color: var(--psg-text-secondary);
  font-size: 13px;
  line-height: 1.65;
}

.password-security-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 2px 0 18px;
  color: var(--psg-text-muted);
  font-size: 12px;
  line-height: 1.55;

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
    color: var(--psg-primary);
  }
}

.bind-container {
  display: grid;
  grid-template-columns: 1fr;
  gap: 15px;
}

:deep(.el-button + .el-button) {
  margin: 0;
}

.psg-link {
  position: fixed;
  display: flex;
  align-items: center;
  justify-content: center;
  bottom: 14px;
  right: 16px;
  z-index: 1000;
  opacity: 0.55;
  transition: opacity 0.15s;

  @media (hover: hover) {
    &:hover { opacity: 1; }
  }

  .psg-link-text {
    font-family: var(--psg-font-sans);
    font-variant-numeric: tabular-nums;
    font-size: 10px;
    font-weight: 500;
    color: var(--psg-text-secondary);
    text-decoration: none;
  }
}

/* ── Language switcher ──────────────────────────────────────── */
.lang-switcher {
  position: fixed;
  top: 14px;
  right: 16px;
  z-index: 1001;
}

.lang-btn {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--psg-radius-full);
  border: 0;
  background: var(--psg-surface);
  box-shadow: var(--psg-shadow-sm);
  cursor: pointer;
  color: var(--psg-text-secondary);
  transition: border-color 0.15s, color 0.15s, box-shadow 0.15s;

  @media (hover: hover) {
    &:hover {
      border-color: var(--psg-primary);
      color: var(--psg-primary);
      box-shadow: var(--psg-shadow-md);
    }
  }
}

.lang-option {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--psg-font-sans);
  font-size: 13px;
}

.lang-mark {
  border-radius: var(--psg-radius-xs);
  background: var(--psg-surface-muted);
  font-family: var(--psg-font-sans);
  font-variant-numeric: tabular-nums;
  font-size: 9px;
  font-weight: 500;
  padding: 1px 4px;
  color: var(--psg-text-muted);

  &.active {
    border-color: var(--psg-primary);
    color: var(--psg-text);
  }
}
</style>
