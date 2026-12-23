<template>
  <div class="send" v-show="show" :data-state="windowState" @mousedown.self="onBackdropClick">
    <div class="write-box" :data-state="windowState" ref="writeBoxRef"
         :style="sheetDrag.dy || sheetDrag.settling
           ? { transform: `translateY(${sheetDrag.dy}px)`, transition: sheetDrag.settling ? 'transform .2s ease' : 'none' }
           : windowState !== 'minimized' && (dragOffset.x || dragOffset.y)
             ? { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` } : null">

      <!-- ── Header — mousedown here drags the window; a plain click (no
           movement) still falls through to the minimize-restore toggle. ── -->
      <div class="wh" :class="{ 'wh-draggable': windowState === 'normal' }"
           @mousedown="startDrag" @click="windowState === 'minimized' && toggleMinimize()"
           @dblclick="headerDblClick"
           @touchstart.passive="sheetTouchStart" @touchmove="sheetTouchMove" @touchend.passive="sheetTouchEnd"
           @touchcancel.passive="sheetTouchEnd">
        <div class="wh-left">
          <span class="wh-title" :class="{ 'is-placeholder': !form.subject }">{{ form.subject || headerFallback }}</span>
        </div>
        <div class="wh-actions">
          <button type="button" class="wh-action-btn"
                  :title="windowState === 'minimized' ? $t('expand') : $t('minimize')"
                  :aria-label="windowState === 'minimized' ? $t('expand') : $t('minimize')"
                  @click.stop="toggleMinimize">
            <Icon icon="psg:minimize" width="15" height="15"/>
          </button>
          <button type="button" class="wh-action-btn"
                  :title="windowState === 'maximized' ? $t('restore') : $t('maximize')"
                  :aria-label="windowState === 'maximized' ? $t('restore') : $t('maximize')"
                  @click.stop="toggleMaximize">
            <Icon :icon="windowState === 'maximized' ? 'psg:restore' : 'psg:maximize'" width="14" height="14"/>
          </button>
          <button type="button" class="wh-action-btn wh-close" :title="$t('close')"
                  :aria-label="$t('close')" @click.stop="close">
            <Icon icon="psg:close" width="15" height="15"/>
          </button>
        </div>
      </div>

      <!-- ── Fields ─────────────────────────────── -->
      <div class="container">

        <!-- From -->
        <div class="field-row from-row">
          <span class="field-label">{{ $t('sender') }}</span>
        <el-dropdown trigger="click" @command="selectSender" :disabled="senderAccounts.length <= 1"
                     popper-class="write-sender-dropdown">
          <button type="button" class="from-chip" :class="{ selectable: senderAccounts.length > 1 }">
            <span class="from-dot" :style="{ background: mailboxColor(form.sendEmail) }"></span>
            <span class="from-name">{{ form.name || form.sendEmail.split('@')[0] }}</span>
            <span class="from-email">&lt;{{ form.sendEmail }}&gt;</span>
            <Icon v-if="senderAccounts.length > 1"
                  icon="psg:chevron-down" width="12" height="12" class="sender-chevron"/>
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <div class="sender-menu-head">{{ $t('chooseSender') }}</div>
              <el-dropdown-item
                v-for="acc in senderAccounts"
                :key="acc.accountId"
                :command="acc"
                :class="{ 'is-active-sender': acc.accountId === form.accountId }"
              >
                <div class="sender-option">
                  <div class="sender-opt-avatar" :style="storedAvatar(acc.email) ? null : senderTint(acc.email)">
                    <img v-if="storedAvatar(acc.email)" :src="storedAvatar(acc.email)" class="opt-avatar-img" alt=""/>
                    <span v-else>{{ senderTitle(acc)[0].toUpperCase() }}</span>
                    <i class="sender-opt-dot" :style="{ background: mailboxColor(acc.email) }"></i>
                  </div>
                  <div class="sender-opt-info">
                    <span class="sender-opt-name">{{ senderTitle(acc) }}</span>
                    <span class="sender-opt-email">{{ acc.email }}</span>
                  </div>
                  <Icon v-if="acc.accountId === form.accountId"
                        icon="psg:check" width="18" height="18" class="sender-opt-check"/>
                </div>
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
          <span v-if="senderAutoPicked" class="from-hint">{{ $t('senderAutoPicked') }}</span>
        </div>

        <!-- To -->
        <div class="field-row to-row" :class="{ 'is-expanded': moreFields }">
          <span class="field-label">{{ $t('recipient') }}</span>
          <el-input-tag ref="toTagRef" class="field-tag" @add-tag="addTagChange" tag-type="primary"
                        @input="inputChange" size="default" v-model="form.receiveEmail">
            <template #prefix>
              <el-select ref="mySelect" class="write-select" popper-class="write-select"
                         :show-arrow="false" :no-match-text="' '" :no-data-text="' '"
                         @visible-change="selectStatusChange" @change="selectChange">
                <el-option v-for="item in selectRecipientList" :key="item.email"
                           :label="item.label" :value="item.email" style="color:var(--psg-text-muted)"/>
              </el-select>
            </template>
          </el-input-tag>
          <div class="field-actions">
            <span v-if="!showCc"  class="field-toggle" @click.stop="showCc = true">{{ $t('cc') }}</span>
            <span v-if="!showBcc" class="field-toggle" @click.stop="showBcc = true">{{ $t('bcc') }}</span>
            <span v-if="form.receiveEmail.length > 1" class="field-toggle" :class="{ 'is-on': form.separate }"
                  role="switch" :aria-checked="form.separate" :title="$t('separateSendTip')"
                  @click.stop="form.separate = !form.separate">{{ $t('separateSend') }}</span>
            <span class="field-toggle" :class="{ 'is-on': form.requestReceipt }"
                  role="switch" :aria-checked="form.requestReceipt" :title="$t('readReceiptTip')"
                  @click.stop="form.requestReceipt = !form.requestReceipt">{{ $t('readReceipt') }}</span>
            <el-dropdown trigger="click" @command="days => { form.followUpDays = days }">
              <button type="button" class="field-toggle" :class="{ 'is-on': form.followUpDays }" :title="$t('followUpHint')">
                {{ form.followUpDays ? $t('followUpToggleOn', { n: form.followUpDays }) : $t('followUpToggle') }}
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-for="n in FOLLOW_UP_DAYS" :key="n" :command="n">{{ $t('followUpDays', { n }) }}</el-dropdown-item>
                  <el-dropdown-item v-if="form.followUpDays" divided :command="0">{{ $t('followUpStop') }}</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <button type="button" class="icon-btn-sm" :title="$t('recentContacts')"
                  :aria-label="$t('recentContacts')" @click.stop="openContacts">
            <Icon icon="psg:user-plus" width="14" height="14"/>
          </button>
          <!-- Phones: Cc / Bcc / read receipt fold behind this caret, so the
               recipients get the whole row (as in Gmail's app). -->
          <button type="button" class="icon-btn-sm field-more" :aria-expanded="moreFields"
                  :title="$t('cc') + ' / ' + $t('bcc')" :aria-label="$t('cc') + ' / ' + $t('bcc')"
                  @click.stop="moreFields = !moreFields">
            <Icon icon="psg:chevron-down" width="16" height="16"/>
          </button>
        </div>

        <!-- Cc -->
        <div class="field-row" v-show="showCc">
          <span class="field-label">{{ $t('cc') }}</span>
          <el-input-tag ref="ccTagRef" class="field-tag" v-model="form.cc" tag-type="primary"
                        @add-tag="addCcTag" @input="v => fieldInput('cc', v)" size="default">
            <template #prefix>
              <el-select ref="ccSelect" class="write-select" popper-class="write-select"
                         :show-arrow="false" :no-match-text="' '" :no-data-text="' '"
                         @visible-change="v => fieldSuggest.cc.open = v" @change="v => pickSuggestion('cc', v)">
                <el-option v-for="item in fieldSuggest.cc.list" :key="item.email"
                           :label="item.label" :value="item.email" style="color:var(--psg-text-muted)"/>
              </el-select>
            </template>
          </el-input-tag>
        </div>

        <!-- Bcc -->
        <div class="field-row" v-show="showBcc">
          <span class="field-label">{{ $t('bcc') }}</span>
          <el-input-tag ref="bccTagRef" class="field-tag" v-model="form.bcc" tag-type="primary"
                        @add-tag="addBccTag" @input="v => fieldInput('bcc', v)" size="default">
            <template #prefix>
              <el-select ref="bccSelect" class="write-select" popper-class="write-select"
                         :show-arrow="false" :no-match-text="' '" :no-data-text="' '"
                         @visible-change="v => fieldSuggest.bcc.open = v" @change="v => pickSuggestion('bcc', v)">
                <el-option v-for="item in fieldSuggest.bcc.list" :key="item.email"
                           :label="item.label" :value="item.email" style="color:var(--psg-text-muted)"/>
              </el-select>
            </template>
          </el-input-tag>
        </div>

        <!-- Subject -->
        <div class="field-row subject-row">
          <span class="field-label">{{ $t('subject') }}</span>
          <el-input class="subject-input" v-model="form.subject"
                    :aria-label="t('subject')" @keydown.enter="subjectEnter" />
        </div>

        <!-- Editor -->
        <div class="editor-wrap">
          <tinyEditor :def-value="defValue" ref="editor" radius="var(--compose-radius)"
                      toolbar-location="bottom"
                      :toolbar="isPhone ? phoneToolbar : null" :toolbar-mode="isPhone ? 'scrolling' : 'wrap'"
                      :native-fullscreen="false" :fullscreen-active="windowState === 'maximized'"
                      @fullscreen="toggleMaximize" @escape="handleEscape" @shortcut="runComposeShortcut"
                      @change="change" @focus="focusChange" @submit="sendEmail" />
        </div>

        <!-- Attachments: their own strip above the action row -->
        <div v-if="form.attachments.length" class="att-row">
          <div class="att-list">
            <div class="att-item" v-for="(item,index) in form.attachments" :key="index">
              <Icon v-bind="getIconByName(item.filename)" width="14" height="14"/>
              <span class="att-filename">{{ item.filename }}</span>
              <span class="att-size">{{ formatBytes(item.size) }}</span>
              <Icon icon="psg:close-circle" width="16" height="16"
                    style="cursor:pointer;flex-shrink:0" @click="delAtt(index)"/>
            </div>
          </div>
        </div>

        <!-- Action row: Send first (as in Gmail), then the insert tools;
             clearing the body sits alone at the far end, away from Send. -->
        <div class="toolbar-bar">
          <div class="toolbar-left">
            <div class="send-group">
              <div v-if="showSchedulePicker" class="schedule-panel" role="dialog"
                   :aria-label="$t('sendLater')"
                   @touchstart.passive="scheduleTouchStart"
                   @touchmove="scheduleTouchMove"
                   @touchend="scheduleTouchEnd">
                <div class="schedule-panel-header">
                  <span class="mobile-sheet-handle" aria-hidden="true"></span>
                  <div class="schedule-panel-title">
                    <span class="schedule-panel-icon">
                      <Icon icon="psg:clock" width="16" height="16"/>
                    </span>
                    <span>
                      <strong>{{ $t('sendLater') }}</strong>
                      <small>{{ $t('schedulePanelHint') }}</small>
                    </span>
                  </div>
                  <button type="button" class="schedule-panel-close"
                          :aria-label="$t('cancel')" @click="cancelSchedulePicker">
                    <Icon icon="psg:close" width="15" height="15"/>
                  </button>
                </div>

                <div class="schedule-panel-section">
                  <div class="schedule-panel-label">{{ $t('scheduleQuick') }}</div>
                  <div class="schedule-quick-grid">
                    <button v-for="preset in schedulePresets" :key="preset.value"
                            type="button" class="schedule-quick-btn"
                            :class="{ 'is-active': isSchedulePresetActive(preset.value) }"
                            :aria-pressed="isSchedulePresetActive(preset.value)"
                            @click="applySchedulePreset(preset.value)">
                      {{ $t(preset.labelKey) }}
                    </button>
                  </div>
                </div>

                <div class="schedule-panel-section schedule-panel-custom">
                  <div class="schedule-panel-label-row">
                    <span class="schedule-panel-label">{{ $t('scheduleFor') }}</span>
                    <span class="schedule-panel-timezone">{{ scheduleTimezone }}</span>
                  </div>
                  <el-date-picker
                    v-model="scheduledAt"
                    type="datetime"
                    :placeholder="$t('scheduleFor')"
                    format="YYYY-MM-DD HH:mm"
                    value-format="YYYY-MM-DD HH:mm:ss"
                    :disabled-date="isScheduleDateDisabled"
                    size="default"
                    class="schedule-picker"
                    popper-class="schedule-datetime-popper"
                  />
                </div>

                <div class="schedule-panel-footer">
                  <span class="schedule-panel-note">
                    <Icon icon="psg:clock" width="13" height="13"/>
                    {{ scheduleTimezone }}
                  </span>
                  <div class="schedule-panel-actions">
                    <el-button class="schedule-cancel-btn" @click="cancelSchedulePicker">
                      {{ $t('cancel') }}
                    </el-button>
                    <el-button class="schedule-confirm-btn" type="primary"
                               @click="sendScheduled" :disabled="!scheduledAt">
                      {{ $t('scheduleConfirmBtn') }}
                    </el-button>
                  </div>
                </div>
              </div>

              <el-button class="send-btn" type="primary" @click="sendEmail">
                <span v-if="form.sendType === 'reply'">{{ $t('reply') }}</span>
                <span v-else-if="form.sendType === 'forward'">{{ $t('forward') }}</span>
                <span v-else>{{ $t('send') }}</span>
              </el-button>
              <el-tooltip :content="$t('sendLater')" placement="top" :disabled="showSchedulePicker">
                <el-button class="send-later-btn" type="primary" :class="{ 'is-active': showSchedulePicker }"
                           :aria-label="$t('sendLater')" :aria-expanded="showSchedulePicker"
                           @click="toggleSchedulePicker">
                  <Icon icon="psg:clock" width="16" height="16"/>
                </el-button>
              </el-tooltip>
            </div>
            <span class="tb-sep" aria-hidden="true"></span>
            <button type="button" class="tb-btn" @click="chooseFile" :title="$t('attachments')"
                    :aria-label="$t('attachments')">
              <Icon icon="psg:paperclip" width="18" height="18"/>
            </button>
            <el-dropdown trigger="click" @command="insertTemplate" :hide-on-click="true"
                         popper-class="write-template-dropdown">
              <button type="button" class="tb-btn" :title="$t('insertTemplate')" :aria-label="$t('insertTemplate')">
                <Icon icon="psg:template" width="18" height="18"/>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-if="!templatesList.length" disabled>{{ $t('noTemplates') }}</el-dropdown-item>
                  <el-dropdown-item v-for="tpl in templatesList" :key="tpl.templateId" :command="tpl">
                    {{ tpl.name }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-dropdown v-if="userStore.signatureList.length" trigger="click" @command="applySignature"
                         :hide-on-click="true" popper-class="write-template-dropdown">
              <button type="button" class="tb-btn" :title="$t('signatureInsert')" :aria-label="$t('signatureInsert')">
                <Icon icon="psg:edit" width="18" height="18"/>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-for="sig in userStore.signatureList" :key="sig.id" :command="sig">
                    {{ sig.name || $t('signatureUntitled') }}
                  </el-dropdown-item>
                  <el-dropdown-item divided command="none">{{ $t('signatureNone') }}</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-popover v-model:visible="aiPopoverOpen" placement="top-start" width="230"
                        trigger="click" popper-class="compose-ai-popper">
              <div class="compose-ai-actions">
                <button v-for="action in aiActions" :key="action.value" type="button" @click="runComposeAi(action.value)">
                  <Icon icon="psg:sparkles" width="14" height="14" /> {{ t(action.labelKey) }}
                </button>
              </div>
              <template #reference>
                <button type="button" class="tb-btn compose-ai-trigger" :title="$t('aiTransform')" :aria-label="$t('aiTransform')">
                  <Icon icon="psg:sparkles" width="18" height="18"/>
                </button>
              </template>
            </el-popover>
          </div>
          <div class="toolbar-right">
            <button type="button" class="tb-btn" @click="clearContent" :title="$t('clear')"
                    :aria-label="$t('clear')">
              <Icon icon="psg:eraser" width="18" height="18"/>
            </button>
          </div>
        </div>

      </div>
    </div>
    <el-dialog v-model="aiPreviewOpen" :title="$t('aiTransformPreview')" width="520px" class="compose-ai-dialog">
      <div class="compose-ai-preview">{{ aiPreviewText }}</div>
      <template #footer>
        <el-button @click="aiPreviewOpen = false">{{ $t('cancel') }}</el-button>
        <el-button type="primary" @click="replaceAiSelection">{{ $t('aiReplaceSelection') }}</el-button>
      </template>
    </el-dialog>
    <el-dialog top="10vh" v-model="showContacts" @closed="clearSelectContact"
               @touchstart.passive="contactsTouchStart"
               @touchmove="contactsTouchMove"
               @touchend="contactsTouchEnd"
               :title="t('recentContacts')" width="480" class="contacts-dialog">
      <div class="contacts-target">
        <span>{{ $t('contactsAddTo') }}</span>
        <el-radio-group id="contacts-target" v-model="contactTarget" size="small">
          <el-radio-button value="to">{{ $t('recipient') }}</el-radio-button>
          <el-radio-button value="cc">{{ $t('cc') }}</el-radio-button>
          <el-radio-button value="bcc">{{ $t('bcc') }}</el-radio-button>
        </el-radio-group>
      </div>
      <el-tabs v-model="contactTab" @tab-change="onTabChange" class="contacts-tabs">

        <!-- Contacts derived from mail history, frequent ones first -->
        <el-tab-pane :label="t('contactsTab')" name="contacts">
          <el-input v-model="autoContactSearch" :placeholder="t('contactSearch')" clearable style="margin-bottom:8px">
            <template #prefix><Icon icon="psg:search" width="15" height="15"/></template>
          </el-input>
          <el-table ref="autoContactsTabRef" row-key="email" :data="filteredAutoContacts"
                    v-loading="autoContactsLoading" style="height:340px" :empty-text="t('noAutoContacts')">
            <el-table-column type="selection" width="32" />
            <el-table-column :label="t('username')" width="130">
              <template #default="{ row }">
                <span class="dir-name">{{ row.name || '—' }}</span>
              </template>
            </el-table-column>
            <el-table-column :label="t('emailAccount')">
              <template #default="{ row }">
                <span class="email-row">{{ row.email }}</span>
                <el-tag v-if="row.frequent" size="small" type="warning" effect="plain" round style="margin-left:6px">{{ t('frequentContact') }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- Recent contacts -->
        <el-tab-pane :label="t('recentTab')" name="recent">
          <el-table ref="contactsTabRef" row-key="email" :data="contacts" style="height: 380px">
            <el-table-column type="selection" width="32" />
            <el-table-column property="email" :label="t('emailAccount')">
              <template #default="props">
                <div class="email-row">{{ props.row.email }}</div>
              </template>
            </el-table-column>
            <el-table-column width="44">
              <template #default>
                <Icon icon="psg:user" width="20" height="20" style="color:var(--psg-text-secondary)"/>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- Internal directory -->
        <el-tab-pane :label="t('internalDirectory')" name="directory">
          <el-input
            v-model="directorySearch"
            :placeholder="t('directorySearch')"
            clearable
            style="margin-bottom:8px"
          >
            <template #prefix><Icon icon="psg:search" width="15" height="15"/></template>
          </el-input>
          <el-table
            ref="directoryTabRef"
            row-key="email"
            :data="filteredDirectory"
            v-loading="directoryLoading"
            style="height:340px"
          >
            <el-table-column type="selection" width="32" />
            <el-table-column :label="t('username')" width="130">
              <template #default="{ row }">
                <span class="dir-name">{{ row.name || '—' }}</span>
              </template>
            </el-table-column>
            <el-table-column :label="t('emailAccount')">
              <template #default="{ row }">
                <span class="email-row">{{ row.email }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- Contact groups tab -->
        <el-tab-pane :label="$t('contactGroups')" name="groups">
          <div v-if="!groupsList.length" class="notif-empty" style="padding:20px 0">
            <el-empty :image-size="56" :description="$t('noGroups')"/>
          </div>
          <div v-else style="display:flex;flex-direction:column;gap:6px;height:380px;overflow-y:auto;padding:4px 0">
            <div v-for="g in groupsList" :key="g.groupId"
                 style="display:flex;align-items:center;justify-content:space-between;padding:8px 2px;border-bottom:1px solid var(--psg-border)">
              <div>
                <div style="font-weight: 500;font-size:13px">{{ g.name }}</div>
                <div style="font-size:11.5px;color:var(--psg-text-secondary)">{{ g.contacts.map(c => c.name || c.email).join(', ') }}</div>
              </div>
              <el-button size="small" type="primary" @click="insertGroup(g)">{{ $t('insertGroup') }}</el-button>
            </div>
          </div>
        </el-tab-pane>

      </el-tabs>

      <div class="contacts-bottom">
        <el-button v-if="contactTab === 'recent'" type="default" @click="deleteContact">{{ t('clear') }}</el-button>
        <el-button type="primary" @click="chooseContact">{{ t('selectContacts') }}</el-button>
      </div>
    </el-dialog>
  </div>
</template>
<script setup>
import { FOLLOW_UP_DAYS } from '@/utils/follow-up.js'
import tinyEditor from '@/components/tiny-editor/index.vue'
import {h, markRaw, nextTick, onMounted, onUnmounted, reactive, ref, toRaw, computed, watch} from "vue";
import {Icon} from "@iconify/vue";
import {useUserStore} from "@/store/user.js";
import {emailSend, emailSchedule, emailScheduleCancel, emailDetail} from "@/request/email.js";
import {useUiStore} from "@/store/ui.js";
import {isEmail} from "@/utils/verify-utils.js";
import {useAccountStore} from "@/store/account.js";
import {useEmailStore} from "@/store/email.js";
import {fileToBase64, formatBytes} from "@/utils/file-utils.js";
import {getIconByName} from "@/utils/icon-utils.js";
import sendPercent from "@/components/send-percent/index.vue"
import undoSendRing from "@/components/undo-send-ring/index.vue"
import {fillImageDomain} from "@/utils/convert.js";
import {formatDetailDate} from "@/utils/day.js";
import {useSettingStore} from "@/store/setting.js";
import {parseMailHtml} from "@/utils/html-sanitize.js";
import {storedAvatar, mailboxColor} from "@/utils/avatar.js";

// Sender menu: the mailbox's own colour (same as its dot on the inbox
// chips) as a soft tile, and a title that never just repeats the address.
function senderTint(email) {
  const hue = mailboxColor(email)
  return { background: `color-mix(in srgb, ${hue} 16%, var(--psg-surface))`, color: `color-mix(in srgb, ${hue} 70%, var(--psg-text))` }
}
function senderTitle(acc) {
  const local = (acc.email || '').split('@')[0]
  if (acc.name && acc.name !== local) return acc.name
  // No display name: "sebastian.lenz" reads as "Sebastian Lenz".
  return local.split(/[._-]+/).filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || local
}
import {useWriterStore} from "@/store/writer.js";
import {saveDraft, deleteDrafts} from "@/utils/draft-sync.js";
import dayjs from "dayjs";
import {useI18n} from "vue-i18n";
import router from "@/router/index.js";
import {ElMessageBox} from "element-plus";
import {ElMessage} from "element-plus";
import {getDirectory} from "@/request/my.js";
import {contactList} from "@/request/contact.js";
import {templateList} from "@/request/template.js";
import {fillTemplateVariables, unfilledVariables} from "@/utils/template-vars.js";
import {contactGroupList} from "@/request/contact-group.js";
import {accountList, accountListAll} from "@/request/account.js";
import {aiComposeTransform} from "@/request/ai-mail.js";
import {useMobileNavigationStore} from "@/store/mobile-navigation.js";

defineExpose({
  open,
  openWithTemplate,
  openReply,
  openReplyAll,
  openForward,
  openDraft,
  openScheduled,
  requestMobileBack: () => close(),
  isOpen: () => show.value && windowState.value !== 'minimized',
})

const {t, locale} = useI18n()
const writerStore = useWriterStore();
const settingStore = useSettingStore()
const uiStore = useUiStore()
const mobileNavigation = useMobileNavigationStore()
const emailStore = useEmailStore();
const accountStore = useAccountStore()
const editor = ref({})
const userStore = useUserStore();
// Header title before a subject is typed: what kind of message this is.
const headerFallback = computed(() => form.sendType === 'reply' ? t('reply')
  : form.sendType === 'forward' ? t('forward') : t('newMessage'))
const show = ref(false);
const windowState = ref('normal'); // 'normal' | 'minimized' | 'maximized'

// Closing Compose hides it with v-show, and focus stayed in the hidden
// editor iframe: keydown never reached the window again, so every shortcut
// (j/k, e, #, c…) was dead until the user clicked the page. Hand focus back
// to what had it before Compose opened, or to the page.
let focusBeforeCompose = null
watch(show, (open) => {
  if (open) {
    const active = document.activeElement
    focusBeforeCompose = active && active !== document.body && !active.closest?.('.send') ? active : null
    return
  }
  nextTick(() => {
    const active = document.activeElement
    if (active && active !== document.body && active.closest?.('.send')) {
      active.blur?.()
      const back = focusBeforeCompose
      if (back?.isConnected && back.offsetParent !== null) back.focus?.({ preventScroll: true })
      else window.focus()
    }
    focusBeforeCompose = null
  })
})
function toggleMinimize() {
  windowState.value = windowState.value === 'minimized' ? 'normal' : 'minimized'
}
function toggleMaximize() {
  windowState.value = windowState.value === 'maximized' ? 'normal' : 'maximized'
  // A dragged offset belongs to the small window; carried into the centred
  // maximized one it pushed the header or the Send button off-screen.
  dragOffset.x = 0
  dragOffset.y = 0
}

// Maximized: a click on the dimmed page around the sheet puts it back to the
// normal size (the normal window stays put — a stray click there would
// otherwise throw away the user's place).
function headerDblClick(e) {
  if (windowState.value === 'minimized' || window.innerWidth < 768) return
  if (e.target.closest?.('button')) return
  toggleMaximize()
}

function onBackdropClick() {
  if (windowState.value === 'maximized' && window.innerWidth > 767) toggleMaximize()
}

// ── Phones: pull the full-screen composer down by its header to dock it ──
// as a bar above the tab bar (the draft stays as typed); tap the bar to
// bring it back. Follows the finger, with a little resistance.
const sheetDrag = reactive({ y0: 0, dy: 0, t0: 0, active: false, settling: false })
function sheetTouchStart(e) {
  if (window.innerWidth > 767 || windowState.value === 'minimized') return
  if (e.target.closest?.('button')) return
  sheetDrag.active = true
  sheetDrag.y0 = e.touches[0].clientY
  sheetDrag.t0 = performance.now()
}
function sheetTouchMove(e) {
  if (!sheetDrag.active) return
  const dy = e.touches[0].clientY - sheetDrag.y0
  if (dy <= 0) { sheetDrag.dy = 0; return }
  e.preventDefault()
  sheetDrag.dy = dy < 160 ? dy : 160 + (dy - 160) * 0.35
}
function sheetTouchEnd() {
  if (!sheetDrag.active) return
  sheetDrag.active = false
  const v = sheetDrag.dy / Math.max(performance.now() - sheetDrag.t0, 1)
  const dock = sheetDrag.dy > 140 || (sheetDrag.dy > 40 && v > 0.5)
  sheetDrag.settling = true
  sheetDrag.dy = dock ? window.innerHeight : 0
  setTimeout(() => {
    if (dock) {
      try { navigator.vibrate?.(10) } catch {}
      windowState.value = 'minimized'
    }
    sheetDrag.dy = 0
    sheetDrag.settling = false
  }, 200)
}

// ── Draggable compose window (desktop only — .send docks it bottom-right
// by default via flex alignment; this just adds a transform offset on top
// of that, same "offset from a fixed base" approach as layout/index.vue's
// pane-divider drag). Disabled while minimized, where the header's click
// handler above owns restoring instead. ──────────────────────────────────
const writeBoxRef = ref(null)
const dragOffset = reactive({ x: 0, y: 0 })
let dragStartX = 0
let dragStartY = 0
let dragStartOffsetX = 0
let dragStartOffsetY = 0
let dragBaseRect = null

function startDrag(e) {
  if (windowState.value !== 'normal') return
  if (window.innerWidth < 768) return
  if (e.target.closest('button, .el-dropdown, .wh-sender')) return
  const box = writeBoxRef.value
  if (!box) return
  const rect = box.getBoundingClientRect()
  dragBaseRect = { left: rect.left - dragOffset.x, top: rect.top - dragOffset.y, width: rect.width, height: rect.height }
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragStartOffsetX = dragOffset.x
  dragStartOffsetY = dragOffset.y
  document.body.style.userSelect = 'none'
  window.addEventListener('mousemove', onDrag)
  window.addEventListener('mouseup', stopDrag)
}

function onDrag(e) {
  if (!dragBaseRect) return
  const nextX = dragStartOffsetX + (e.clientX - dragStartX)
  const nextY = dragStartOffsetY + (e.clientY - dragStartY)
  // Keep at least `margin` px of the box reachable on every edge, so it
  // can never be dragged fully off-screen and lost.
  const margin = 40
  const minX = margin - (dragBaseRect.left + dragBaseRect.width)
  const maxX = window.innerWidth - margin - dragBaseRect.left
  const minY = margin - (dragBaseRect.top + dragBaseRect.height)
  const maxY = window.innerHeight - margin - dragBaseRect.top
  dragOffset.x = Math.min(maxX, Math.max(minX, nextX))
  dragOffset.y = Math.min(maxY, Math.max(minY, nextY))
}

function stopDrag() {
  dragBaseRect = null
  document.body.style.userSelect = ''
  window.removeEventListener('mousemove', onDrag)
  window.removeEventListener('mouseup', stopDrag)
}
const showCc = ref(false);
const moreFields = ref(false);
// Phones get one swipeable format row, everyday styles first and the
// font pickers last, instead of the desktop row wrapped onto two lines.
const isPhone = typeof window !== 'undefined' && window.innerWidth < 768
const phoneToolbar = 'bold italic underline strikethrough | forecolor backcolor | alignformat listformat link | moreformat | fontfamily fontsize'
const showBcc = ref(false);
const percent = ref(0)
let percentMessage = null
let sending = false
const defValue = ref('')
const contactsTabRef = ref({})
const directoryTabRef = ref({})
const showContacts = ref(false)
let contactsTouchStartY = 0
let contactsTouchDeltaY = 0
let contactsDragging = false
const templatesList = ref([])
const contactTab = ref('contacts')
const groupsList = ref([])
const groupsLoaded = ref(false)
const directoryList = ref([])
const directorySearch = ref('')
const directoryLoading = ref(false)
const directoryLoaded = ref(false)
const senderAccounts = ref([])
const senderLoaded = ref(false)
const showSchedulePicker = ref(false)
let scheduleTouchStartY = 0
let scheduleTouchDeltaY = 0
let scheduleDragging = false
const scheduledAt = ref('')
const aiPopoverOpen = ref(false)
const aiPreviewOpen = ref(false)
const aiPreviewText = ref('')
const aiSelectionText = ref('')
const aiActions = [
  { value: 'translate_zh', labelKey: 'aiTranslateZh' },
  { value: 'translate_en', labelKey: 'aiTranslateEn' },
  { value: 'rewrite', labelKey: 'aiPolish' },
  { value: 'formal', labelKey: 'aiFormal' },
  { value: 'concise', labelKey: 'aiConcise' },
  { value: 'grammar', labelKey: 'aiGrammar' },
]

// A docked (minimized) composer isn't a full-screen surface, so system back
// shouldn't close it; restoring it takes the back layer again.
watch([show, windowState], ([open, state]) => {
  uiStore.composeDocked = open && state === 'minimized'
  if (open && state !== 'minimized' && window.innerWidth <= 1024) {
    mobileNavigation.openLayer('compose', () => close() === true)
  } else {
    mobileNavigation.closeLayer('compose')
  }
})

function watchMobileSubLayer(source, key, close) {
  watch(source, (open) => {
    if (typeof window === 'undefined' || window.innerWidth > 1024) return
    if (open) {
      mobileNavigation.openLayer(key, () => {
        close()
        return true
      })
    } else {
      mobileNavigation.closeLayer(key)
    }
  })
}

watchMobileSubLayer(showContacts, 'compose-contacts', () => { showContacts.value = false })
watchMobileSubLayer(showSchedulePicker, 'compose-schedule', cancelSchedulePicker)
watchMobileSubLayer(aiPopoverOpen, 'compose-ai-menu', () => { aiPopoverOpen.value = false })
watchMobileSubLayer(aiPreviewOpen, 'compose-ai-preview', () => { aiPreviewOpen.value = false })

function escapeEditorText(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
}

async function runComposeAi(operation) {
  const selectedText = editor.value?.getSelectedText?.() || ''
  const selectedHtml = editor.value?.getSelectedContent?.() || ''
  if (!selectedText.trim()) {
    ElMessage({ message: t('aiNoSelection'), type: 'warning', plain: true })
    return
  }
  aiPopoverOpen.value = false
  aiSelectionText.value = selectedText
  try {
    const data = await aiComposeTransform({ operation, text: selectedText, html: selectedHtml })
    aiPreviewText.value = data?.resultText || ''
    if (aiPreviewText.value) aiPreviewOpen.value = true
  } catch (error) {
    ElMessage({ message: error?.message || t('aiAssistantFail'), type: 'error', plain: true })
  }
}

function replaceAiSelection() {
  if (!aiPreviewText.value) return
  editor.value?.replaceSelection?.(escapeEditorText(aiPreviewText.value))
  aiPreviewOpen.value = false
}
const scheduleTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
const schedulePresets = [
  { value: 'nextHour', labelKey: 'scheduleNextHour' },
  { value: 'tomorrowMorning', labelKey: 'scheduleTomorrowMorning' },
  { value: 'nextWorkday', labelKey: 'scheduleNextWorkday' },
]

function schedulePresetDate(value) {
  const now = dayjs()
  if (value === 'tomorrowMorning') {
    return now.add(1, 'day').hour(9).minute(0).second(0).millisecond(0)
  }
  if (value === 'nextWorkday') {
    let date = now.add(1, 'day').hour(9).minute(0).second(0).millisecond(0)
    while (date.day() === 0 || date.day() === 6) date = date.add(1, 'day')
    return date
  }
  return now.add(1, 'hour').startOf('hour')
}

function applySchedulePreset(value) {
  scheduledAt.value = schedulePresetDate(value).format('YYYY-MM-DD HH:mm:ss')
}

function isSchedulePresetActive(value) {
  return scheduledAt.value === schedulePresetDate(value).format('YYYY-MM-DD HH:mm:ss')
}

function openSchedulePicker() {
  if (!scheduledAt.value) applySchedulePreset('nextHour')
  showSchedulePicker.value = true
}

function toggleSchedulePicker() {
  if (showSchedulePicker.value) {
    showSchedulePicker.value = false
    return
  }
  openSchedulePicker()
}

// On touch devices the schedule controls behave like a bottom sheet. Only
// the sheet header/handle owns the vertical gesture so date inputs and quick
// action buttons keep their native scrolling and tapping behavior.
function scheduleTouchStart(event) {
  if (typeof window === 'undefined' || window.innerWidth > 767) return
  if (!event.target?.closest?.('.schedule-panel-header')) return
  scheduleTouchStartY = event.touches?.[0]?.clientY ?? 0
  scheduleTouchDeltaY = 0
  scheduleDragging = true
}

function scheduleTouchMove(event) {
  if (!scheduleDragging) return
  const currentY = event.touches?.[0]?.clientY ?? scheduleTouchStartY
  scheduleTouchDeltaY = Math.max(0, currentY - scheduleTouchStartY)
  if (scheduleTouchDeltaY > 0) {
    event.preventDefault()
    const panel = event.currentTarget
    if (panel) panel.style.transform = `translateY(${Math.min(scheduleTouchDeltaY, 180)}px)`
  }
}

function scheduleTouchEnd() {
  if (!scheduleDragging) return
  const shouldClose = scheduleTouchDeltaY > 76
  scheduleDragging = false
  scheduleTouchDeltaY = 0
  const panel = document.querySelector('.schedule-panel')
  if (panel) panel.style.transform = ''
  if (shouldClose) cancelSchedulePicker()
}

function cancelSchedulePicker() {
  showSchedulePicker.value = false
  scheduledAt.value = ''
}

function isScheduleDateDisabled(date) {
  return dayjs(date).isBefore(dayjs().startOf('day'))
}

const filteredDirectory = computed(() => {
  const q = directorySearch.value.trim().toLowerCase()
  if (!q) return directoryList.value
  return directoryList.value.filter(u =>
    u.email.toLowerCase().includes(q) ||
    (u.name || '').toLowerCase().includes(q)
  )
})
const mySelect = ref()
let selectStatus = false
const backReply = reactive({
  receiveEmail: [],
  subject: '',
  content: '',
  sendType: ''
})
const form = reactive({
  sendEmail: '',
  receiveEmail: [],
  cc: [],
  bcc: [],
  accountId: -1,
  name: '',
  subject: '',
  content: '',
  sendType: '',
  text: '',
  emailId: 0,
  attachments: [],
  draftId: null,
  // One mail per To recipient, so nobody sees the others.
  separate: false,
  // Ask recipients' mail apps for a read receipt (Disposition-Notification-To).
  requestReceipt: false,
  // Remind me if nobody replies within this many days; 0 = off.
  followUpDays: 0,
})

const selectRecipientList = ref([])
const contactTarget = ref('to')
// Who the mail being replied to came from, for the {{recipient_name}} variable.
const replySender = ref({ email: '', name: '' })

// Track unconfirmed text in the To / CC / BCC input-tag fields
const toPending  = ref('')
const ccPending  = ref('')
const bccPending = ref('')
// Typed entries that are not an address; send is held until they are fixed.
const invalidAddresses = ref([])

// Splits pasted or typed text into addresses, as Gmail does: commas,
// semicolons or spaces between them, and "Name <a@b.com>" taken as a@b.com.
function parseAddressInput(text) {
  const valid = [], invalid = []
  for (const segment of String(text || '').split(/[,，;；]/)) {
    const bracketed = [...segment.matchAll(/<([^>]*)>/g)].map(m => m[1])
    const parts = bracketed.length ? bracketed : segment.split(/\s+/)
    for (const part of parts) {
      const address = part.trim().replace(/^mailto:/i, '')
      if (!address) continue
      if (isEmail(address)) valid.push(address)
      else invalid.push(address)
    }
  }
  return { valid, invalid }
}

// Adds what was typed to a field; returns whether anything was added.
function addAddresses(list, text, { warn = true } = {}) {
  const { valid, invalid } = parseAddressInput(text)
  const taken = new Set(list.map(e => e.toLowerCase()))
  let added = false
  for (const address of valid) {
    if (taken.has(address.toLowerCase())) continue
    taken.add(address.toLowerCase())
    list.push(address)
    added = true
  }
  if (warn && invalid.length) {
    ElMessage({ message: t('invalidAddressMsg', { list: invalid.join(', ') }), type: 'warning', plain: true })
  }
  return { added, invalid }
}

// Commit any pending (unconfirmed) text before sending
function commitPendingInputs() {
  const invalid = []
  for (const [pending, list] of [[toPending, form.receiveEmail], [ccPending, form.cc], [bccPending, form.bcc]]) {
    if (!pending.value.trim()) continue
    invalid.push(...parseAddressInput(pending.value).invalid)
    addAddresses(list, pending.value, { warn: false })
    pending.value = ''
  }
  invalidAddresses.value = invalid
}

const senderInitial = computed(() => {
  const name = form.name?.trim()
  if (name) return name[0].toUpperCase()
  return form.sendEmail?.[0]?.toUpperCase() || '?'
})

// avatar of the currently selected sender account (switches on account change)
const currentSenderAvatar = computed(() => {
  // Try the specific sender account's avatar, then fall back to the logged-in user's avatar
  const primary = userStore.user?.email
  if (form.sendEmail === primary) return userStore.avatar
  return storedAvatar(form.sendEmail) || userStore.avatar
})

const contacts = computed(() => writerStore.sendRecipientRecord.map(item => ({email: item})))

// Everyone the user has exchanged mail with (server side), frequent first.
const autoContactsTabRef = ref({})
const autoContacts = ref([])
const autoContactsLoading = ref(false)
const autoContactSearch = ref('')
let autoContactsLoadedAt = 0

const filteredAutoContacts = computed(() => {
  const q = autoContactSearch.value.trim().toLowerCase()
  if (!q) return autoContacts.value
  return autoContacts.value.filter(c => c.email.includes(q) || (c.name || '').toLowerCase().includes(q))
})

async function loadAutoContacts() {
  // Refreshed at most once a minute; new mail rarely changes the list.
  if (autoContactsLoading.value || Date.now() - autoContactsLoadedAt < 60000) return
  autoContactsLoading.value = true
  try {
    autoContacts.value = await contactList()
    autoContactsLoadedAt = Date.now()
  } catch {} finally {
    autoContactsLoading.value = false
  }
}

async function openContacts() {
  showContacts.value = true
  await loadAutoContacts()
  nextTick(() => {
    form.receiveEmail.forEach(item => {
      if (writerStore.sendRecipientRecord.includes(item)) {
        contactsTabRef.value.toggleRowSelection({email: item});
      }
      const auto = autoContacts.value.find(c => c.email === item.toLowerCase())
      if (auto) autoContactsTabRef.value.toggleRowSelection?.(auto, true)
    })
  })
}

function contactsTouchStart(event) {
  if (typeof window === 'undefined' || window.innerWidth > 767) return
  if (!event.target?.closest?.('.el-dialog__header')) return
  contactsTouchStartY = event.touches?.[0]?.clientY ?? 0
  contactsTouchDeltaY = 0
  contactsDragging = true
}

function contactsTouchMove(event) {
  if (!contactsDragging) return
  const currentY = event.touches?.[0]?.clientY ?? contactsTouchStartY
  contactsTouchDeltaY = Math.max(0, currentY - contactsTouchStartY)
  if (contactsTouchDeltaY > 0) {
    event.preventDefault()
    const panel = document.querySelector('.contacts-dialog')
    if (panel) panel.style.transform = `translateY(${Math.min(contactsTouchDeltaY, 180)}px)`
  }
}

function contactsTouchEnd() {
  if (!contactsDragging) return
  const shouldClose = contactsTouchDeltaY > 76
  contactsDragging = false
  contactsTouchDeltaY = 0
  const panel = document.querySelector('.contacts-dialog')
  if (panel) panel.style.transform = ''
  if (shouldClose) showContacts.value = false
}

function deleteContact() {
  ElMessageBox.confirm(t('confirmDeletionOfContacts'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning'
  }).then(() => {
    const contactList = contactsTabRef.value.getSelectionRows().map(item => item.email);
    form.receiveEmail = form.receiveEmail.filter(item => !contactList.includes(item));
    writerStore.sendRecipientRecord = writerStore.sendRecipientRecord.filter(item => !contactList.includes(item));
  })
}

async function onTabChange(tab) {
  if (tab === 'directory' && !directoryLoaded.value) {
    directoryLoading.value = true
    try {
      directoryList.value = await getDirectory()
      directoryLoaded.value = true
    } finally {
      directoryLoading.value = false
    }
  }
  if (tab === 'groups' && !groupsLoaded.value) {
    try {
      groupsList.value = await contactGroupList()
      groupsLoaded.value = true
    } catch {}
  }
}

// The contacts dialog adds to To, Cc or Bcc, as picked at its top.
function addToTarget(email) {
  const field = { to: 'receiveEmail', cc: 'cc', bcc: 'bcc' }[contactTarget.value] || 'receiveEmail'
  if (!email || form[field].includes(email)) return
  form[field].push(email)
  if (field === 'cc') showCc.value = true
  if (field === 'bcc') showBcc.value = true
}

function insertGroup(g) {
  g.contacts.forEach(c => addToTarget(c.email))
  showContacts.value = false
}

function chooseContact() {
  const tableRef = { directory: directoryTabRef, contacts: autoContactsTabRef }[contactTab.value]?.value || contactsTabRef.value
  const selected = tableRef.getSelectionRows().map(item => item.email)

  selected.forEach(addToTarget)

  if (contactTab.value === 'recent' && contactTarget.value === 'to') {
    form.receiveEmail = form.receiveEmail.filter(item =>
      selected.includes(item) || !writerStore.sendRecipientRecord.includes(item)
    )
  }

  showContacts.value = false
}

function clearSelectContact() {
  contactsTabRef.value?.clearSelection?.()
  directoryTabRef.value?.clearSelection?.()
  autoContactsTabRef.value?.clearSelection?.()
  contactTab.value = 'contacts'
  contactTarget.value = 'to'
  directorySearch.value = ''
  autoContactSearch.value = ''
}

function selectChange(value) {
  form.receiveEmail.push(value)
  toPending.value = ''
  clearTyped(toTagRef)
}

const toTagRef = ref()
const ccTagRef = ref()
const bccTagRef = ref()

// After a suggestion is picked, drop the partial text typed to find it.
function clearTyped(tagRef) {
  const input = tagRef.value?.$el?.querySelector('input.el-input-tag__input')
  if (!input || !input.value) return
  input.value = ''
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

// Cc / Bcc get the same suggestions as To.
const ccSelect = ref()
const bccSelect = ref()
const fieldSelect = { cc: ccSelect, bcc: bccSelect }
const fieldSuggest = reactive({ cc: { list: [], open: false }, bcc: { list: [], open: false } })
const fieldPending = { cc: ccPending, bcc: bccPending }

function fieldInput(field, value) {
  fieldPending[field].value = value || ''
  loadAutoContacts()
  const state = fieldSuggest[field]
  state.list = recipientSuggestions(value, form[field])
  if (state.open !== state.list.length > 0) fieldSelect[field].value?.toggleMenu()
}

function closeFieldSuggest(field) {
  if (fieldSuggest[field].open) fieldSelect[field].value?.toggleMenu()
}

function pickSuggestion(field, value) {
  if (!form[field].some(e => e.toLowerCase() === value.toLowerCase())) form[field].push(value)
  fieldPending[field].value = ''
  clearTyped(field === 'cc' ? ccTagRef : bccTagRef)
}

function selectStatusChange(status) {
  selectStatus = status
}

const openSelect = () => {
  mySelect.value.toggleMenu()
}

// Suggestions while typing a recipient: mail-history contacts (frequent
// first, matched on address or name) plus locally remembered recipients.
function recipientSuggestions(value, exclude = form.receiveEmail) {
  const q = (value || '').trim().toLowerCase()
  if (!q) return []
  const taken = new Set(exclude.map(e => e.toLowerCase()))
  const out = []
  const push = (email, label) => {
    if (taken.has(email.toLowerCase())) return
    taken.add(email.toLowerCase())
    out.push({ email, label })
  }
  autoContacts.value
    .filter(c => c.email.startsWith(q) || (c.name || '').toLowerCase().split(/\s+/).some(w => w.startsWith(q)))
    .forEach(c => push(c.email, c.name ? `${c.name} <${c.email}>` : c.email))
  writerStore.sendRecipientRecord
    .filter(item => item.toLowerCase().startsWith(q))
    .forEach(item => push(item, item))
  return out.slice(0, 10)
}

function inputChange(value) {

  toPending.value = value || ''
  loadAutoContacts()
  selectRecipientList.value = recipientSuggestions(value)

  if (!selectStatus && selectRecipientList.value.length > 0) {
    openSelect()
  }

  if (selectStatus && selectRecipientList.value.length === 0) {
    openSelect()
  }

}

function addTagChange(val) {

  form.receiveEmail.splice(form.receiveEmail.length - 1, 1)
  toPending.value = ''

  const { added } = addAddresses(form.receiveEmail, val)
  if (selectStatus && added) openSelect()
}

function clearContent() {
  ElMessageBox.confirm(t('clearContentConfirm'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning'
  }).then(() => {
    // Clearing a mail that was already saved as a draft discards that draft
    // too, or it stayed behind in Drafts.
    if (form.draftId) deleteDrafts([form.draftId]).catch(() => {})
    resetForm()
  }).catch(() => {})

}

function delAtt(index) {
  form.attachments.splice(index, 1);
}

function chooseFile() {
  const doc = document.createElement("input")
  doc.setAttribute("type", "file")
  doc.multiple = true;
  doc.click()
  doc.onchange = async (e) => {

    const fileList = [...e.target.files];

    // The server takes at most 10 attachments per mail.
    const room = MAX_ATTACHMENTS - form.attachments.length
    if (fileList.length > room) {
      ElMessage({ message: t('attLimitMsg', { n: MAX_ATTACHMENTS }), type: 'warning', plain: true })
      fileList.splice(Math.max(room, 0))
    }

    for (const file of fileList) {

      const size = file.size
      const filename = file.name
      const contentType = file.type

      const content = await fileToBase64(file)
      form.attachments.push({content, filename, size, contentType})

    }

  }
}

const MAX_ATTACHMENTS = 10

function hasAnyRecipient() {
  return form.receiveEmail.length + form.cc.length + form.bcc.length > 0
}

// Shared by sendEmail() and sendScheduled() — returns false (and shows the
// relevant message) if the form isn't ready to leave Compose at all, real
// send or scheduled.
function validateBeforeSend() {
  // Commit any text typed but not yet confirmed as a tag (user skipped pressing Enter)
  commitPendingInputs()

  // To may be left empty when Cc or Bcc has someone, as in Gmail/Outlook.
  if (!hasAnyRecipient()) {
    ElMessage({ message: t('emptyRecipientMsg'), type: 'error', plain: true })
    return false
  }

  if (invalidAddresses.value.length) {
    ElMessage({ message: t('invalidAddressMsg', { list: invalidAddresses.value.join(', ') }), type: 'error', plain: true })
    return false
  }

  if (form.attachments.length > MAX_ATTACHMENTS) {
    ElMessage({ message: t('attLimitMsg', { n: MAX_ATTACHMENTS }), type: 'error', plain: true })
    return false
  }

  if (!form.content) {
    try { form.content = editor.value.getContent() } catch {}
  }

  if (form.separate && form.receiveEmail.length > 1 && (form.cc.length > 0 || form.bcc.length > 0)) {
    ElMessage({ message: t('separateNoCcMsg'), type: 'error', plain: true })
    return false
  }

  return true
}

// Real server-side scheduling — POSTs to /email/schedule, which persists the
// full send payload and a cron dispatches it later (mail-worker/src/service/
// scheduled-email-service.js). This used to just call sendEmail() straight
// away, silently ignoring the chosen time and sending immediately.
async function sendScheduled() {
  if (!scheduledAt.value) return
  if (dayjs(scheduledAt.value).isBefore(dayjs())) {
    ElMessage({ message: t('schedulePastMsg'), type: 'error', plain: true })
    return
  }
  if (!validateBeforeSend()) return
  if (!(await confirmBeforeSend())) return

  if (sending) {
    ElMessage({ message: t('sendingErrorMsg'), type: 'error', plain: true })
    return
  }

  sending = true
  try {
    await emailSchedule({
      ...toRaw(form),
      scheduledAt: scheduledAt.value,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    if (form.draftId) deleteDrafts([form.draftId]).catch(() => {})
    ElNotification({
      title: t('scheduleSuccessMsg'),
      type: 'success',
      message: h('span', { style: 'color: teal' }, form.subject),
      position: 'bottom-right',
    })
    show.value = false
    resetForm()
  } catch (e) {
    ElNotification({
      title: t('scheduleFailMsg'),
      type: 'error',
      message: h('span', { style: 'color: teal' }, e.message || ''),
      position: 'bottom-right',
    })
  } finally {
    sending = false
  }
}

// Undo Send: reuses the exact same server-side scheduled_email queue as
// Scheduled Send (see mail-worker/src/service/scheduled-email-service.js —
// create() arms a precise short-delay dispatch under its
// FAST_PATH_THRESHOLD_MS, with the once-a-minute cron as a backstop), just
// with a short delay (the user's own undoSendSeconds) instead of a user-picked
// future date. This is NOT a frontend setTimeout — the delayed delivery
// keeps happening server-side even if this tab/app closes; only the "Undo"
// button itself is naturally client-only (there's nothing to undo once the
// tab that could show it is gone, but the send still completing without an
// Undo option available is correct, not a bug).
// Per-sender preference (Settings → Profile), stored on the user row so it
// follows the account across devices. 10s if the server hasn't reported one.
function undoSendSeconds() {
  return userStore.user?.undoSendSeconds ?? 10
}

async function sendWithUndo() {
  sending = true
  const snapshot = { ...toRaw(form) }
  const undoSeconds = undoSendSeconds()
  // Whole seconds: scheduledAt below is serialized without milliseconds, so
  // an unrounded deadline would let the ring (and Undo) outlive the real
  // send by up to 999ms.
  const deadline = Math.floor((Date.now() + undoSeconds * 1000) / 1000) * 1000
  const scheduledAt = new Date(deadline)
    .toISOString().slice(0, 19).replace('T', ' ')

  let scheduleId = null
  try {
    const created = await emailSchedule({
      ...snapshot,
      scheduledAt,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    scheduleId = created.id
    // Undo reopens the mail in Compose, where it can be saved again.
    if (snapshot.draftId) deleteDrafts([snapshot.draftId]).catch(() => {})
  } catch (e) {
    ElNotification({
      title: t('sendFailMsg'),
      type: 'error',
      message: h('span', { style: 'color: teal' }, e.message || ''),
      position: 'bottom-right',
    })
    sending = false
    return
  }

  show.value = false
  resetForm()
  sending = false

  let undone = false
  const notif = ElNotification({
    title: t('messageSending'),
    duration: undoSeconds * 1000 + 500,
    position: 'bottom-right',
    customClass: 'undo-send-notification',
    icon: markRaw({ render: () => h(undoSendRing, { deadline, totalSeconds: undoSeconds }) }),
    message: () => h('div', { style: 'display:flex;align-items:center;gap:14px;justify-content:space-between' }, [
      h('span', { style: 'color:teal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, snapshot.subject || t('noSubject')),
      h('button', {
        style: 'color:var(--psg-primary);background:none;border:none;cursor:pointer;font-weight: 500;flex-shrink:0;font-size:13px',
        onClick: async () => {
          if (undone) return
          undone = true
          notif.close()
          try {
            await emailScheduleCancel(scheduleId)
            Object.assign(form, snapshot)
            defValue.value = ''
            setTimeout(() => { defValue.value = form.content })
            show.value = true
            ElMessage({ message: t('undoRestoredMsg'), type: 'success', plain: true })
          } catch (e) {
            // Already sent (fast path won the race against the click) — nothing to undo.
            ElMessage({ message: t('scheduledCancelFail'), type: 'error', plain: true })
          }
        },
      }, t('undo')),
    ]),
  })
}

async function sendEmail() {

  if (!validateBeforeSend()) return
  if (!(await confirmBeforeSend())) return

  if (sending) {
    ElMessage({
      message: t('sendingErrorMsg'),
      type: 'error',
      plain: true,
    })
    return
  }

  if (undoSendSeconds() > 0) {
    await sendWithUndo()
    return
  }

  percentMessage = ElMessage({
    message: () => h(sendPercent, {value: percent.value, desc: t('sending')}),
    dangerouslyUseHTMLString: true,
    plain: true,
    duration: 0,
    customClass: 'message-bottom'
  })

  sending = true

  show.value = false

  emailSend(form, (e) => {
    percent.value = Math.round((e.loaded * 98) / e.total)
  }).then(emailList => {
    const email = emailList[0]
    emailList.forEach(item => {
      if (item.emailId) emailStore.sendScroll?.addItem(item)
    })

    if (email?.saveFailed) {
      ElMessage({ message: t('sentButNotSavedMsg'), type: 'warning', plain: true, duration: 6000 })
    }

    if (email?.bccFailed) {
      ElMessage({ message: t('bccPartialMsg', { failed: email.bccFailed }), type: 'warning', plain: true, duration: 6000 })
    }

    if (email?.separateFailed) {
      ElMessage({
        message: t('separatePartialMsg', { sent: emailList.length, failed: email.separateFailed }),
        type: 'warning',
        plain: true
      })
    }

    ElNotification({
      title: t('sendSuccessMsg'),
      type: "success",
      message: h('span', {style: 'color: teal'}, email.subject),
      position: 'bottom-right'
    })

    userStore.refreshUserInfo();

    addRecipientRecord();

    // The draft this mail came from is done with.
    if (form.draftId) deleteDrafts([form.draftId]).catch(() => {})

    show.value = false
    resetForm();
  }).catch((e) => {
    ElNotification({
      title: t('sendFailMsg'),
      type: e.code === 403 ? 'warning' : 'error',
      message: h('span', {style: 'color: teal'}, e.message),
      position: 'bottom-right'
    })
    if (e.code === 401) {
      localStorage.removeItem('token');
      router.replace('/login');
    }
    show.value = true
    addRecipientRecord();
  }).finally(() => {
    percentMessage.close()
    percent.value = 0
    sending = false
  })
}

function addRecipientRecord() {
  // Cc and Bcc addresses are people you wrote to as well.
  const sentTo = [...new Set([...form.receiveEmail, ...form.cc, ...form.bcc])]
  writerStore.sendRecipientRecord = writerStore.sendRecipientRecord.filter(
      email => !sentTo.includes(email)
  );

  writerStore.sendRecipientRecord.unshift(...sentTo);
  writerStore.sendRecipientRecord = writerStore.sendRecipientRecord.slice(0, 500);
}

function resetForm() {
  senderAutoPicked.value = false
  replySender.value = { email: '', name: '' }
  form.receiveEmail = []
  form.cc = []
  form.bcc = []
  toPending.value = ''
  ccPending.value = ''
  bccPending.value = ''
  invalidAddresses.value = []
  form.subject = ''
  form.content = ''
  form.separate = false
  form.requestReceipt = false
  form.followUpDays = 0
  form.attachments = []
  form.sendType = ''
  form.emailId = 0
  form.draftId = null
  showCc.value = false
  showBcc.value = false
  backReply.content = ''
  backReply.subject = ''
  backReply.receiveEmail = []
  backReply.sendType = ''
  showSchedulePicker.value = false
  scheduledAt.value = ''
  lastSavedSnapshot = ''
  editor.value.clearEditor()
}

function addCcTag(val) {
  form.cc.splice(form.cc.length - 1, 1)
  ccPending.value = ''
  closeFieldSuggest('cc')
  addAddresses(form.cc, val)
}

function addBccTag(val) {
  form.bcc.splice(form.bcc.length - 1, 1)
  bccPending.value = ''
  closeFieldSuggest('bcc')
  addAddresses(form.bcc, val)
}

function change(content, text) {
  form.content = content;
  form.text = text
}

function focusChange() {
  if (selectStatus) openSelect()
}

// The "-- " separator lives inside the block so switching or removing the
// signature from the toolbar takes it along.
function sigInner(html) {
  return html ? `<p style="color:#999;margin-top:0">-- </p>${html}` : ''
}

function sigBlock(kind = 'reply') {
  const inner = sigInner(userStore.defaultSignature(kind, form.sendEmail))
  return inner ? `<p><br></p><div class="psg-signature">${inner}</div>` : ''
}

// Toolbar picker: a signature entry, or 'none' to take it out.
function applySignature(item) {
  editor.value?.setSignature?.(item && typeof item === 'object' ? sigInner(item.html) : '')
}

async function openForward(email) {
  if (!(await stashOpenDraft())) return
  resetForm();

  email.subject = email.subject || ''

  form.subject = /^(fwd?|转发)\s*[:：]/i.test(email.subject) ? email.subject : 'Fwd: ' + email.subject
  form.sendType = 'forward'
  // The original's attachments go along, as any mail client does; they can
  // be removed from the list before sending.
  form.attachments = forwardAttachments(email)

  defValue.value = ''

  setTimeout(() => {
    defValue.value = `
      ${sigBlock()}
      <p><br></p>
      <div>---------- ${t('forwardedMessage')} ----------<br>
        ${t('from')}: ${escapeHtml(email.name)} &lt;${escapeHtml(email.sendEmail)}&gt;<br>
        ${t('date')}: ${formatDetailDate(email.createTime)}<br>
        ${t('subject')}: ${escapeHtml(email.subject)}<br>
        ${t('recipient')}: ${escapeHtml(addressList(email.recipient) || email.toEmail)}<br>
        ${addressList(email.cc) ? `${t('cc')}: ${escapeHtml(addressList(email.cc))}<br>` : ''}
      </div>
      <p><br></p>
      ${quotedBody(email)}
    `
    _showWindow()
    replyFromReceivingAccount(email)

    nextTick(() => {
      backReply.content = editor.value.getContent()
      backReply.subject = form.subject
      backReply.receiveEmail = form.receiveEmail
      backReply.sendType = form.sendType
    })

  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// The original mail for a reply quote or a forward. HTML goes through the
// same sanitizer as the reader; plain text is escaped, otherwise a bare
// "Name <addr>" in it is parsed as a tag and swallows the rest of the text.
function quotedBody(email) {
  const html = formatImage(email.content)
  if (html) return parseMailHtml(html).innerHTML
  return `<pre style="font-family:inherit;word-break:break-word;white-space:pre-wrap;margin:0">${escapeHtml(email.text)}</pre>`
}

function quoteHeader(email) {
  return `${formatDetailDate(email.createTime)} ${escapeHtml(email.name)} &lt;${escapeHtml(email.sendEmail)}&gt; ${t('wrote')}:`
}

// "a@x, Name <b@y>" from a stored recipient/cc JSON list.
function addressList(json) {
  try {
    return JSON.parse(json || '[]')
      .filter(r => r?.address)
      .map(r => r.name ? `${r.name} <${r.address}>` : r.address)
      .join(', ')
  } catch { return '' }
}

// The original's stored attachments, sent by id: the server loads the file
// itself, so nothing is downloaded and uploaded again. Inline images are
// already part of the quoted body.
function forwardAttachments(email) {
  return (email.attList || [])
    .filter(att => att.attId && att.type !== 1)
    .map(att => ({ attId: att.attId, filename: att.filename, contentType: att.mimeType, size: att.size }))
}

async function openReplyAll(email) {
  if (!(await stashOpenDraft())) return
  resetForm()
  email.subject = email.subject || ''

  // reply to original sender
  form.receiveEmail.push(email.sendEmail)
  replySender.value = { email: email.sendEmail || '', name: email.name || '' }

  // also add all original recipients except our own send address
  const selfEmail = (accountStore.currentAccount.email || userStore.user.email || '').toLowerCase()
  try {
    const recipients = JSON.parse(email.recipient || '[]')
    recipients.forEach(r => {
      if (r.address && r.address.toLowerCase() !== selfEmail && !form.receiveEmail.includes(r.address)) {
        form.receiveEmail.push(r.address)
      }
    })
  } catch {}

  // CC from original
  try {
    const ccList = JSON.parse(email.cc || '[]')
    ccList.forEach(r => {
      if (r.address && r.address.toLowerCase() !== selfEmail) {
        form.cc.push(r.address)
        showCc.value = true
      }
    })
  } catch {}

  form.subject = (
    email.subject.startsWith('Re:') ||
    email.subject.startsWith('Re：') ||
    email.subject.startsWith('回复：') ||
    email.subject.startsWith('回复:')) ? email.subject : 'Re: ' + email.subject
  form.sendType = 'reply'
  form.emailId = email.emailId

  defValue.value = ''
  setTimeout(() => {
    defValue.value = `
    ${sigBlock()}
    <div></div>
    <div><br>
        ${quoteHeader(email)}
    </div>
    <blockquote class="mceNonEditable" style="margin:0 0 0 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex;">
      <article>${quotedBody(email)}</article>
    </blockquote>`
    _showWindow()
    replyFromReceivingAccount(email).then(() => dropOwnAddresses(email))
    applyReplyTo(email)
    nextTick(() => {
      backReply.content = editor.value.getContent()
      backReply.subject = form.subject
      backReply.receiveEmail = form.receiveEmail
      backReply.sendType = form.sendType
    })
  })
}

async function openReply(email) {
  if (!(await stashOpenDraft())) return
  resetForm();

  email.subject = email.subject || ''

  form.receiveEmail.push(email.sendEmail)
  replySender.value = { email: email.sendEmail || '', name: email.name || '' }
  form.subject = (
      email.subject.startsWith('Re:') ||
      email.subject.startsWith('Re：') ||
      email.subject.startsWith('回复：') ||
      email.subject.startsWith('回复:')) ? email.subject : 'Re: ' + email.subject
  form.sendType = 'reply'
  form.emailId = email.emailId

  defValue.value = ''

  setTimeout(() => {
    defValue.value = `
    ${sigBlock()}
    <div></div>
    <div>
    <br>
        ${quoteHeader(email)}
    </div>
    <blockquote class="mceNonEditable" style="margin: 0 0 0 0.8ex;border-left: 1px solid rgb(204,204,204);padding-left: 1ex;">
      <article>
          ${quotedBody(email)}
      </article>
    </blockquote>`
    _showWindow()
    replyFromReceivingAccount(email)
    applyReplyTo(email)

    nextTick(() => {
      backReply.content = editor.value.getContent()
      backReply.subject = form.subject
      backReply.receiveEmail = form.receiveEmail
      backReply.sendType = form.sendType
    })
  })

}

function formatImage(content) {
  return fillImageDomain(content, settingStore.settings.r2Domain);
}

async function insertTemplate(tpl) {
  const values = await templateVariableValues()
  if (tpl.subject && !form.subject) form.subject = fillTemplateVariables(tpl.subject, values)
  const current = editor.value.getContent()
  editor.value.clearEditor()
  setTimeout(() => {
    defValue.value = fillTemplateVariables(tpl.content, values, { html: true }) + (current ? '<br>' + current : '')
  })
}

// Values for the template variables the compose window can know: the
// recipient's name (from the mail being answered or the contact list, only
// when there is a single recipient), the sender's name and today's date.
async function templateVariableValues() {
  let recipientName = ''
  if (form.receiveEmail.length === 1) {
    const address = form.receiveEmail[0].toLowerCase()
    if (replySender.value.email.toLowerCase() === address) recipientName = replySender.value.name
    if (!recipientName) {
      await loadAutoContacts()
      recipientName = autoContacts.value.find(c => c.email.toLowerCase() === address)?.name || ''
    }
  }
  return {
    recipient_name: recipientName,
    editor_name: form.name,
    date: dayjs().format(locale.value === 'en' ? 'MMMM D, YYYY' : 'YYYY年M月D日'),
  }
}

// Template variables nobody filled in would go out as literal {{...}}.
// Gmail-style checks that warn rather than block: no subject, nothing
// written at all, or the text mentions an attachment and none is added.
async function confirmBeforeSend() {
  const ask = async (msg) => {
    try {
      await ElMessageBox.confirm(msg, t('sendAnywayTitle'), {
        confirmButtonText: t('sendAnyway'), cancelButtonText: t('cancel'), type: 'warning',
      })
      return true
    } catch {
      return false
    }
  }
  const ownText = writtenText(form.content)
  if (!form.subject.trim() && !ownText.trim() && !form.attachments.length) {
    if (!(await ask(t('emptySubjectBodyConfirm')))) return false
  } else if (!form.subject.trim()) {
    if (!(await ask(t('emptySubjectConfirm')))) return false
  }
  if (!form.attachments.length && ATTACHMENT_WORDS.test(form.subject + ' ' + ownText)) {
    if (!(await ask(t('missingAttachmentConfirm')))) return false
  }
  return confirmUnfilledVariables()
}

const ATTACHMENT_WORDS = /附件|附檔|附上|附带|附帶|随信|隨信|attach(ed|ment|ing)?\b|enclosed/i

// The text the user wrote, without the quoted mail of a reply or forward.
function writtenText(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  doc.querySelectorAll('blockquote').forEach(el => el.remove())
  const text = doc.body.textContent || ''
  const cut = text.indexOf('---------- ' + t('forwardedMessage'))
  return cut >= 0 ? text.slice(0, cut) : text
}

async function confirmUnfilledVariables() {
  const left = unfilledVariables(form.subject + ' ' + form.content)
  if (!left.length) return true
  try {
    await ElMessageBox.confirm(
      t('tplVarUnfilledMsg', { vars: left.map(v => t(v.labelKey)).join('、') }),
      t('tplVarUnfilledTitle'),
      { confirmButtonText: t('tplVarSendAnyway'), cancelButtonText: t('cancel'), type: 'warning' },
    )
    return true
  } catch {
    return false
  }
}

async function loadTemplates() {
  if (!templatesList.value.length) {
    try { templatesList.value = await templateList() } catch {}
  }
}

async function loadSenderAccounts() {
  if (senderLoaded.value) return
  try {
    senderAccounts.value = await accountListAll()
    senderLoaded.value = true
  } catch {}
}

// Reply from the mailbox the original mail was delivered to (or sent from),
// not whichever mailbox happens to be selected — otherwise a user with several
// addresses answers from the default one. Per-user toggle in Settings →
// Profile, on by default. Falls back to the default sender when that mailbox
// isn't one this user can send from.
async function replyFromReceivingAccount(email) {
  if (userStore.user?.replyFromReceived === false) return
  const defaultAccountId = form.accountId
  await loadSenderAccounts()
  // Window closed/reused, or the user already picked a sender, while loading.
  if (!show.value || form.emailId !== email.emailId || form.accountId !== defaultAccountId) return
  const acc = senderAccounts.value.find(a => a.accountId === email.accountId)
  if (!acc || acc.accountId === form.accountId) return
  selectSender(acc, true)
  // Reply-all built its recipient list excluding the *default* address; drop
  // the new sender's own address too so we don't mail ourselves.
  const self = (acc.email || '').toLowerCase()
  const original = (email.sendEmail || '').toLowerCase()
  for (const list of [form.receiveEmail, form.cc]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const addr = (list[i] || '').toLowerCase()
      if (addr === self && addr !== original) list.splice(i, 1)
    }
  }
}

// A mail with Reply-To (forms, lists, help desks) is answered at that
// address instead of From. List rows may not carry the field, so it is
// fetched with the mail's detail when missing.
async function applyReplyTo(email) {
  if (email.type !== 0) return
  let raw = email.replyTo
  if (raw === undefined) {
    try { raw = (await emailDetail(email.emailId))?.replyTo } catch { return }
  }
  let addrs = []
  try { addrs = JSON.parse(raw || '[]').map(r => r?.address).filter(Boolean) } catch {}
  if (!addrs.length || !show.value || form.emailId !== email.emailId) return
  const from = (email.sendEmail || '').toLowerCase()
  const i = form.receiveEmail.findIndex(a => (a || '').toLowerCase() === from)
  if (i < 0) return // the user already changed the recipients
  const lower = new Set(form.receiveEmail.filter((_, k) => k !== i).map(a => (a || '').toLowerCase()))
  form.receiveEmail.splice(i, 1, ...addrs.filter(a => !lower.has(a.toLowerCase())))
}

// Reply-all must not copy the user's other addresses (a mail that went to
// two of their mailboxes, or one they sent themselves) back onto the list.
// The original sender stays: replying to your own sent mail is legitimate.
async function dropOwnAddresses(email) {
  await loadSenderAccounts()
  if (!show.value || form.emailId !== email.emailId) return
  const own = new Set(senderAccounts.value.map(a => (a.email || '').toLowerCase()))
  own.add((userStore.user.email || '').toLowerCase())
  const original = (email.sendEmail || '').toLowerCase()
  for (const list of [form.receiveEmail, form.cc]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const addr = (list[i] || '').toLowerCase()
      if (own.has(addr) && addr !== original) list.splice(i, 1)
    }
  }
  if (!form.cc.length) showCc.value = false
}

// True only while the sender shown is the one Reply picked from the original
// mail's receiving address; any manual pick or new draft clears it.
const senderAutoPicked = ref(false)

function selectSender(acc, auto = false) {
  form.sendEmail = acc.email
  form.accountId = acc.accountId
  form.name = acc.name || ''
  senderAutoPicked.value = auto
}

// Shared setup called by open(), openReply(), openReplyAll(), openForward()
// Does NOT touch defValue — callers set their own editor content.
function _showWindow() {
  if (!accountStore.currentAccount.email) {
    form.sendEmail = userStore.user.email;
    form.accountId = userStore.user.account.accountId;
    form.name = userStore.user.name;
  } else {
    form.sendEmail = accountStore.currentAccount.email;
    form.accountId = accountStore.currentAccount.accountId;
    form.name = accountStore.currentAccount.name;
  }
  show.value = true;
  windowState.value = 'normal'
  dragOffset.x = 0
  dragOffset.y = 0
  try { editor.value.focus() } catch {}
  loadTemplates()
  loadSenderAccounts()
}

async function open(prefill) {
  // Compose / "c" while a mail is being written brings that window back
  // rather than wiping it (there is one Compose window).
  if (show.value && !prefill && !isPristine()) {
    windowState.value = windowState.value === 'minimized' ? 'normal' : windowState.value
    try { editor.value.focus() } catch {}
    return
  }
  if (!(await stashOpenDraft())) return
  resetForm()
  _showWindow()
  const sig = sigBlock('new')
  const sigHtml = sig ? `<p><br></p>${sig}` : ''
  defValue.value = ''
  setTimeout(() => { defValue.value = sigHtml })
  if (prefill?.to?.length) form.receiveEmail = [...new Set(prefill.to)]
  if (prefill?.bcc?.length) {
    form.bcc = [...new Set(prefill.bcc)]
    showBcc.value = true
  }
}

async function openWithTemplate(tpl) {
  if (!(await stashOpenDraft())) return
  resetForm()
  _showWindow()
  const sig = sigBlock('new')
  const sigHtml = sig ? `<p><br></p>${sig}` : ''
  form.subject = tpl.subject || ''
  defValue.value = ''
  setTimeout(() => { defValue.value = (tpl.content || '') + sigHtml })
}

async function openDraft(draft) {
  if (show.value && draft?.draftId && draft.draftId === form.draftId) {
    windowState.value = windowState.value === 'minimized' ? 'normal' : windowState.value
    return
  }
  if (!(await stashOpenDraft())) return
  resetForm()
  Object.assign(form, {...draft})
  // A draft's Cc/Bcc rows were hidden, so its Cc and Bcc went out unseen.
  showCc.value = form.cc?.length > 0
  showBcc.value = form.bcc?.length > 0
  lastSavedSnapshot = draftSnapshot()
  defValue.value = ''
  setTimeout(() => defValue.value = form.content)
  windowState.value = 'normal'
  dragOffset.x = 0
  dragOffset.y = 0
  loadTemplates()
  loadSenderAccounts()
  show.value = true;
  try { editor.value.focus() } catch {}
}

// Reopens Compose from a scheduled-email payload (the schedule was already
// cancelled server-side by /email/schedule/:id/edit before this is called —
// see mail-vue/src/request/email.js#emailScheduleEdit and
// scheduledEmailService.beginEdit). The payload has accountId but not the
// sender's email string, so resolve it against the loaded sender list the
// same way selectSender() does.
async function openScheduled(payload) {
  if (!(await stashOpenDraft())) return
  resetForm()
  _showWindow()
  await loadSenderAccounts()

  const { id, scheduledAt: originalScheduledAt, timezone, ...sendFields } = payload
  Object.assign(form, sendFields)

  const acc = senderAccounts.value.find(a => a.accountId === payload.accountId)
  if (acc) {
    form.sendEmail = acc.email
    form.name = acc.name || form.name
  }

  defValue.value = ''
  setTimeout(() => defValue.value = form.content)

  if (originalScheduledAt) {
    scheduledAt.value = originalScheduledAt
    showSchedulePicker.value = true
  }

  show.value = true
  try { editor.value.focus() } catch {}
}

// ── Keyboard ───────────────────────────────────────────────────────────
// Listened for in the capture phase, so the check for an open menu or
// dialog sees it before Element Plus / TinyMCE close it on the same Escape.
// (Keys typed inside the editor never reach this window — the editor passes
// Escape, Ctrl+Enter and Ctrl+Shift+C/B up as events instead.)
function isVisible(el) {
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
}

// Something layered over Compose that Escape should close first: a TinyMCE
// menu or dialog, an Element Plus dialog / message box, or a dropdown,
// select or popover (tooltips don't count).
function hasOpenOverlay() {
  if (document.querySelector('.tox-dialog-wrap, .tox-menu, .tox-pop')) return true
  for (const el of document.querySelectorAll('.el-overlay, .el-popper:not(.is-dark)')) {
    if (isVisible(el)) return true
  }
  return false
}

function composeHasFocus(target) {
  const box = writeBoxRef.value
  if (!box) return false
  const node = target instanceof Node ? target : document.activeElement
  // Nothing focused (a click on the dimmed page) still means Compose.
  return box.contains(node) || box.contains(document.activeElement) || node === document.body
}

// Escape: closes the send-later panel first, then leaves the maximized
// view, then closes Compose (which offers to keep the draft).
// Returns whether it acted.
function handleEscape() {
  if (!show.value || windowState.value === 'minimized' || hasOpenOverlay()) return false
  if (showSchedulePicker.value) cancelSchedulePicker()
  else if (windowState.value === 'maximized') toggleMaximize()
  else close()
  return true
}

function focusField(name) {
  nextTick(() => {
    try { ({ to: toTagRef, cc: ccTagRef, bcc: bccTagRef })[name]?.value?.focus?.() } catch {}
  })
}

// Gmail: Ctrl+Shift+C adds Cc, Ctrl+Shift+B adds Bcc.
function runComposeShortcut(name) {
  if (name === 'cc') { showCc.value = true; focusField('cc') }
  else if (name === 'bcc') { showBcc.value = true; focusField('bcc') }
}

// Enter in the subject moves on to the message body (not while an IME is
// still composing — that Enter only commits the characters).
function subjectEnter(e) {
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  try { editor.value.focus() } catch {}
}

const handleKeyDown = (event) => {
  if (!show.value || windowState.value === 'minimized') return
  if (event.isComposing || event.keyCode === 229) return
  const mod = event.ctrlKey || event.metaKey
  if (event.key === 'Escape' && !mod && !event.altKey) {
    // Open (not docked) Compose is a modal sheet, so Escape is its own
    // whatever has focus — unless a menu or dialog is on top (handleEscape
    // checks). Stopped once handled: the "save draft?" box close() may open
    // would otherwise see this same Escape and dismiss itself straight away.
    if (handleEscape()) {
      event.preventDefault()
      event.stopPropagation()
    }
    return
  }
  if (!composeHasFocus(event.target) || hasOpenOverlay()) return
  if (event.key === 'Enter' && mod) {
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) sendEmail()
  } else if (mod && event.shiftKey && !event.altKey && (event.code === 'KeyC' || event.code === 'KeyB')) {
    event.preventDefault()
    event.stopPropagation()
    runComposeShortcut(event.code === 'KeyC' ? 'cc' : 'bcc')
  } else if (mod && event.shiftKey && !event.altKey && event.code === 'KeyF') {
    event.preventDefault()
    event.stopPropagation()
    if (window.innerWidth >= 768) toggleMaximize()
  } else if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
    // Gmail: Ctrl+K inserts a link. Without this the app's command palette
    // opened on top of the half-written mail.
    event.preventDefault()
    event.stopPropagation()
    editor.value?.openLink?.()
  }
};

let autoSaveTimer = null
let lastSavedSnapshot = ''

function draftSnapshot() {
  return JSON.stringify([form.sendEmail, form.subject, form.receiveEmail, form.cc, form.bcc,
    form.content, form.attachments.length])
}

// The body has something the user put there — not just the signature block
// Compose inserted on open.
function bodyHasInput(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html')
  doc.querySelectorAll('.psg-signature').forEach(el => el.remove())
  return !!doc.body.textContent.trim() || !!doc.body.querySelector('img, table')
}

// True while the window holds nothing worth keeping: empty apart from the
// signature, or a reply/forward exactly as it was opened.
function isPristine() {
  const content = editor.value?.getContent?.() ?? form.content
  if (form.attachments.length && form.sendType !== 'forward') return false
  if (!form.subject && !hasAnyRecipient() && !bodyHasInput(content)) return true
  if (backReply.sendType === 'reply' || backReply.sendType === 'forward') {
    const sameSubject = form.subject === backReply.subject
    const sameContent = content === backReply.content
    let sameRecipients = form.receiveEmail.length === 1 && form.receiveEmail[0] === backReply.receiveEmail[0]
      && form.cc.length === 0 && form.bcc.length === 0
    if (backReply.sendType === 'forward' && !hasAnyRecipient()) sameRecipients = true
    return sameSubject && sameContent && sameRecipients
  }
  return false
}

// Opening another mail while one is being written keeps the open one as a
// draft first (there is one Compose window), instead of overwriting it.
// Returns false if that save failed — the caller then leaves it open.
async function stashOpenDraft() {
  if (!show.value) return true
  form.content = editor.value?.getContent?.() ?? form.content
  if (form.draftId || !isPristine()) {
    try {
      await saveDraft(form)
    } catch {
      ElMessage({ message: t('draftSaveFail'), type: 'error', plain: true })
      windowState.value = windowState.value === 'minimized' ? 'normal' : windowState.value
      return false
    }
    ElMessage({ message: t('draftKeptBeforeSwitch'), type: 'success', plain: true })
  }
  resetForm()
  return true
}

async function autoSaveDraft() {
  if (!show.value) return
  const content = editor.value?.getContent?.() ?? form.content
  form.content = content
  // Nothing typed yet (only the signature, or a reply/forward as it was
  // opened): no draft, like Gmail. Nothing changed since the last save: no
  // second save and no second "saved" toast every 30 seconds.
  if (!form.draftId && isPristine()) return
  const snapshot = draftSnapshot()
  if (form.draftId && snapshot === lastSavedSnapshot) return

  try {
    await persistDraft()
  } catch {
    return // tried again on the next tick
  }
  lastSavedSnapshot = snapshot

  ElMessage({ message: t('autoSavedDraft'), type: 'success', plain: true, duration: 1500 })
}

// Saves the open form as a server draft and keeps the returned id and
// attachment references, so the next save doesn't upload files again.
async function persistDraft() {
  const sentAttachments = form.attachments.slice()
  const saved = await saveDraft(form)
  if (!saved) { form.draftId = null; return }
  form.draftId = saved.draftId
  // Swap uploaded files for their references, unless the list changed meanwhile.
  if (form.attachments.length === sentAttachments.length
      && form.attachments.every((a, i) => a === sentAttachments[i])) {
    form.attachments.splice(0, form.attachments.length, ...(saved.attachments || []))
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown, true);
  autoSaveTimer = setInterval(autoSaveDraft, 30000)
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown, true);
  clearInterval(autoSaveTimer)
  window.removeEventListener('mousemove', onDrag)
  window.removeEventListener('mouseup', stopDrag)
});

function close() {

  if (selectStatus) openSelect();

  form.content = editor.value.getContent();

  if (form.draftId) {
    saveDraft(form).catch(() => ElMessage({ message: t('draftSaveFail'), type: 'error', plain: true }))
    show.value = false
    resetForm()
    return true;
  }

  if (isPristine()) {
    show.value = false
    resetForm()
    return true;
  }

  ElMessageBox.confirm(t('saveDraftConfirm'), {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning',
    distinguishCancelAndClose: true
  }).then(async () => {
    try {
      await saveDraft(form)
    } catch {
      ElMessage({ message: t('draftSaveFail'), type: 'error', plain: true })
      return
    }
    show.value = false
    await nextTick(() => {
      resetForm()
    })
  }).catch((action) => {
    if (action === 'cancel') {
      show.value = false
      resetForm()
    }
  })
  return undefined
}

</script>
<style>
.write-select .el-select-dropdown__list {
  padding: 4px 4px !important;
}
.write-select .el-select-dropdown__item {
  padding: 0 10px 0 10px;
}

.write-select .el-select-dropdown {
  min-width: 0 !important;
  border-radius: var(--psg-radius-xs) !important;
}

.write-template-dropdown {
  border-radius: var(--psg-radius-xs) !important;
}

/* Sender menu: roomy rounded rows; the chosen one gets a soft accent
   wash and a check instead of the generic grey highlight. */
.write-sender-dropdown {
  border-radius: var(--psg-radius-lg) !important;
}
.write-sender-dropdown .el-dropdown-menu { padding: 6px; }
.write-sender-dropdown .el-dropdown-menu__item {
  margin: 1px 0;
  padding: 6px 10px;
  border-radius: var(--psg-radius-md);
  line-height: normal;
}
.write-sender-dropdown .el-dropdown-menu__item.is-active-sender,
.write-sender-dropdown .el-dropdown-menu__item.is-active-sender:hover,
.write-sender-dropdown .el-dropdown-menu__item.is-active-sender:focus {
  background: var(--psg-primary-muted) !important;
}

/* Send-later date/time popup — desktop widget is fine anchored to the field,
   but on phones it overflowed and felt like an unrelated overlay popping up.
   Below 768px, pin it centered as its own compact sheet instead. */
@media (max-width: 767px) {
  .schedule-datetime-popper {
    position: fixed !important;
    top: 50% !important;
    left: 50% !important;
    right: auto !important;
    bottom: auto !important;
    transform: translate(-50%, -50%) !important;
    z-index: 3000 !important;
    margin: 0 !important;
  }
  .schedule-datetime-popper .el-popper__arrow {
    display: none !important;
  }
  .schedule-datetime-popper .el-picker-panel {
    width: min(320px, calc(100vw - 32px)) !important;
    border-radius: var(--psg-radius-xs) !important;
    box-shadow: var(--psg-shadow-lg) !important;
  }
  .schedule-datetime-popper .el-date-picker__content {
    width: auto !important;
  }
  .schedule-datetime-popper .el-date-table td {
    height: 36px;
  }
  .schedule-datetime-popper .el-picker-panel__footer {
    padding: 8px 12px;
  }
}
</style>
<style scoped lang="scss">
/* ── Overlay ── no backdrop-filter: TinyMCE repaints on every keystroke,
   blur forces GPU recompositing of all layers below → severe lag.
   Desktop: genuinely non-blocking — the wrapper only positions the panel,
   it doesn't capture clicks, so the inbox behind stays fully usable while
   composing (Gmail/Outlook-style floating window, not a modal dialog).
   Mobile: a real full-screen sheet, backdrop and all. */
.send {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(17, 17, 17, 0.12);
  z-index: 2000;

  html.dark & {
    background: rgba(0, 0, 0, 0.45);
  }

  @media (min-width: 768px) {
    align-items: flex-end;
    justify-content: flex-end;
    padding: 0 28px 28px 0;
    background: transparent;
    pointer-events: none;
  }
}

/* ── Dialog box ──────────────────────────────── */
.write-box {
  background: var(--psg-surface);
  --compose-radius: var(--psg-radius-xs);
  border-radius: var(--psg-radius-md);
  width: min(1300px, calc(100% - 16px));
  display: grid;
  grid-template-rows: auto 1fr;
  box-shadow: var(--psg-shadow-lg);
  overflow: hidden;
  transition: width 0.16s ease, height 0.16s ease;

  @media (max-width: 767px) {
    width: 100%;
    height: 100%;
  }

  /* Desktop: the wrapper ignores clicks (see .send above), the panel
     itself takes them back. */
  @media (min-width: 768px) {
    pointer-events: auto;

    /* "Normal" — a productivity panel, not a centered 1300px modal. */
    &[data-state="normal"] {
      width: min(680px, calc(100vw - 56px));
      height: min(680px, calc(100vh - 88px));
    }

    &[data-state="maximized"] {
      width: min(1300px, calc(100vw - 56px));
      height: min(860px, calc(100vh - 56px));
    }

    &[data-state="minimized"] {
      width: 300px;
      height: 52px;
    }
  }
}

/* ── Header — ink bar, adapts with theme like the rest of the app's
   ink accent (compose buttons, active nav) ──────── */
.wh {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 10px 0 20px;
  background: var(--psg-surface);
  height: 48px;
  flex-shrink: 0;
  border-bottom: 1px solid var(--psg-border);
}

.wh-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 500;
  color: var(--psg-text);
}

/* ── From row ── */
.field-row.from-row { gap: 10px; flex-wrap: wrap; padding-block: 7px; }

.from-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  max-width: 100%;
  padding: 0 12px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: var(--psg-field);
  color: var(--psg-text);
  font: inherit;
  font-size: 13px;
  cursor: default;

  &.selectable {
    cursor: pointer;
    @media (hover: hover) {
      &:hover { background: var(--psg-surface-active); }
    }
  }

  .sender-chevron { color: var(--psg-text-secondary); }
}

.from-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.from-name { font-weight: 500; white-space: nowrap; }
.from-email {
  color: var(--psg-text-secondary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.from-hint {
  font-size: 12px;
  color: var(--psg-text-secondary);
}

.wh-draggable {
  cursor: move;

  .wh-sender, .wh-action-btn { cursor: pointer; }
}

.wh-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.wh-badge {
  font-family: var(--psg-font-sans);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
  color: var(--psg-primary);
  background: var(--psg-primary-muted);
  padding: 2px 8px;
  border-radius: var(--psg-radius-xs);
  white-space: nowrap;
  flex-shrink: 0;
}

.wh-sender {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding-left: 14px;
  border-left: 1px solid color-mix(in srgb, var(--psg-on-primary) 15%, transparent);
  border-radius: var(--compose-radius);
  padding: 4px 8px 4px 14px;
  transition: background 0.14s;
  outline: none;
  cursor: default;

  &.selectable {
    cursor: pointer;
    &:hover { background: color-mix(in srgb, var(--psg-on-primary) 8%, transparent); }
  }
}

.sender-chevron {
  color: color-mix(in srgb, var(--psg-on-primary) 40%, transparent);
  flex-shrink: 0;
  margin-left: 2px;
  transition: transform 0.18s cubic-bezier(0.22,1,0.36,1);
}

/* Dropdown option rows */
.sender-menu-head {
  padding: 8px 12px 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--psg-text-muted);
}

.sender-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  /* Room for the menu's own padding on 280-320px phones. */
  min-width: min(280px, calc(100vw - 88px));
  padding: 4px 0;
}

.sender-opt-avatar {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: var(--psg-radius-sm);
  background: var(--psg-surface-muted);
  color: var(--psg-text-secondary);
  font-size: 15px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.opt-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border-radius: inherit;
}

/* Mailbox colour dot, matching the inbox chips and the From field. */
.sender-opt-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid var(--psg-surface);
}

.sender-opt-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sender-opt-name {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--psg-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sender-opt-email {
  font-size: 12.5px;
  line-height: 1.3;
  color: var(--psg-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sender-opt-check {
  color: var(--psg-primary);
  flex-shrink: 0;
}

.wh-avatar {
  width: 28px;
  height: 28px;
  border-radius: var(--compose-radius);
  background: var(--psg-on-primary);
  color: var(--psg-primary);
  font-size: 12px;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.wh-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.wh-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.wh-name {
  font-size: 12.5px;
  font-weight: 500;
  color: color-mix(in srgb, var(--psg-on-primary) 90%, transparent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wh-email {
  font-size: 10.5px;
  font-family: var(--psg-font-sans);
  font-variant-numeric: tabular-nums;
  color: color-mix(in srgb, var(--psg-on-primary) 45%, transparent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wh-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.wh-action-btn {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: var(--psg-radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: transparent;
  color: var(--psg-text-secondary);
  flex-shrink: 0;
  transition: background 0.12s, color 0.12s;

  @media (hover: hover) {
    &:hover {
      background: var(--psg-surface-muted);
      color: var(--psg-text);
    }
  }

  &.wh-close:hover {
    background: var(--psg-danger);
    color: var(--psg-on-primary);
  }
}

/* Minimized: the header is the whole window and doubles as a restore
   button — everything except the action buttons re-expands on click. */
.write-box[data-state="minimized"] .wh {
  cursor: pointer;
}

.write-box[data-state="minimized"] .container {
  display: none;
}

/* ── Fields container ────────────────────────── */
.container {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* Each field row */
.field-row {
  display: flex;
  align-items: center;
  min-height: 46px;
  padding: 0 20px;
  border-bottom: 1px solid var(--psg-border);
  flex-shrink: 0;
  gap: 0;
}

.field-label {
  flex-shrink: 0;
  width: 62px;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
  color: var(--psg-text-secondary);
}

.field-tag {
  flex: 1;
  min-width: 0;
}

.field-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-left: 8px;
}

.field-toggle.is-on {
  color: var(--psg-primary);
  background: var(--psg-primary-muted);
}

button.field-toggle { border: 0; background: transparent; font-family: inherit; }
.field-toggle {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--psg-text-secondary);
  cursor: pointer;
  user-select: none;
  padding: 3px 6px;
  border-radius: var(--compose-radius);
  transition: background 0.12s, color 0.12s;

  @media (hover: hover) {
    &:hover {
      background: var(--psg-surface-muted);
      color: var(--psg-text);
    }
  }
}

.icon-btn-sm {
  width: 26px;
  height: 26px;
  border: none;
  padding: 0;
  background: transparent;
  font: inherit;
  border-radius: var(--compose-radius);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--psg-text-secondary);
  transition: background 0.12s, color 0.12s;

  @media (hover: hover) {
    &:hover {
      background: var(--psg-surface-muted);
      color: var(--psg-text);
    }
  }
}

/* Subject row */
.subject-row {
  min-height: 50px;
  border-bottom: 1px solid var(--psg-border);
}

/* Editor fills remaining height */
.editor-wrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* Bottom toolbar */
.toolbar-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 16px 10px;
  border-top: 1px solid var(--psg-border);
  background: var(--psg-surface-muted);
  flex-shrink: 0;
  gap: 12px;
  position: relative;
  overflow: visible;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.compose-ai-actions { display: flex; flex-direction: column; gap: 2px; }
.compose-ai-actions button { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; border-radius: var(--psg-radius-xs); padding: 8px 9px; background: transparent; color: var(--psg-text); font-size: 12.5px; text-align: left; cursor: pointer; }
.compose-ai-actions button:hover { background: var(--psg-menu-active-bg); color: var(--psg-menu-active-text); }
.compose-ai-trigger { color: var(--psg-text-secondary) !important; }
.compose-ai-preview { max-height: 320px; overflow: auto; white-space: pre-wrap; word-break: break-word; padding: 12px; border: 1px solid var(--psg-border); border-radius: var(--psg-radius-xs); background: var(--psg-surface-muted); color: var(--psg-text); line-height: 1.65; font-size: 13px; }

.tb-btn {
  height: 30px;
  min-width: 30px;
  border: none;
  padding: 0;
  background: transparent;
  font: inherit;
  border-radius: var(--psg-radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--psg-text-secondary);
  transition: background 0.12s, color 0.12s;
  flex-shrink: 0;

  @media (hover: hover) {
    &:hover {
      background: var(--psg-surface-active);
      color: var(--psg-text);
    }
  }
}

.tb-btn--label {
  gap: 5px;
  padding: 0 10px;
  font-size: 13px;
  font-weight: 500;
}

.att-list {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  padding: 0 4px;
  max-width: 100%;

  .att-item {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    font-size: 11.5px;
    padding: 0 8px;
    background: var(--psg-card);
    border-radius: var(--psg-radius-full);
    white-space: nowrap;
    flex-shrink: 0;
    max-width: 200px;

    .att-filename {
      max-width: 100px;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
      font-weight: 500;
    }

    .att-size {
      font-family: var(--psg-font-sans);
      font-variant-numeric: tabular-nums;
      font-size: 10px;
      color: var(--psg-text-secondary);
    }
  }
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  position: relative;
}

.send-btn {
  height: 34px !important;
  padding: 0 20px !important;
  font-size: 13.5px !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
  border-radius: var(--compose-radius) !important;
  display: inline-flex !important;
  align-items: center !important;
}

.send-later-btn {
  height: 34px !important;
  width: auto !important;
  min-width: 34px !important;
  padding: 0 11px !important;
  gap: 6px;
  border-radius: var(--compose-radius) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0;
}

.send-later-label {
  white-space: nowrap;
}

.send-later-btn.is-active {
  background: var(--psg-primary-muted) !important;
  border-color: var(--psg-primary-light-7) !important;
  color: var(--psg-primary) !important;
}

.schedule-panel {
  position: absolute;
  right: 0;
  bottom: calc(100% + 10px);
  width: min(368px, calc(100vw - 40px));
  padding: 16px;
  background: var(--psg-surface);
  border: 1px solid var(--psg-border);
  border-radius: var(--compose-radius);
  box-shadow: var(--psg-shadow-lg);
  color: var(--psg-text);
  z-index: 20;
}

.schedule-panel-header {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 13px;
  border-bottom: 1px solid var(--psg-border);
}

.schedule-panel-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;

  > span:last-child {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  strong {
    font-size: 13px;
    font-weight: 500;
    line-height: 1.2;
  }

  small {
    color: var(--psg-text-muted);
    font-size: 11px;
    line-height: 1.3;
  }
}

.schedule-panel-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: var(--compose-radius);
  background: var(--psg-primary-muted);
  color: var(--psg-primary);
}

.schedule-panel-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border: 0;
  border-radius: var(--compose-radius);
  background: transparent;
  color: var(--psg-text-muted);
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: var(--psg-surface-active);
    color: var(--psg-text);
    outline: none;
  }
}

.schedule-panel-section {
  margin-top: 14px;
}

.schedule-panel-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}

.schedule-panel-label {
  color: var(--psg-text-secondary);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
}

.schedule-panel-timezone,
.schedule-panel-note {
  color: var(--psg-text-muted);
  font-family: var(--psg-font-sans);
  font-variant-numeric: tabular-nums;
  font-size: 10px;
}

.schedule-quick-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.schedule-quick-btn {
  min-width: 0;
  min-height: 34px;
  padding: 5px 7px;
  border: 1px solid transparent;
  border-radius: var(--compose-radius);
  background: var(--psg-card);
  color: var(--psg-text-secondary);
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.25;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;

  &:hover,
  &:focus-visible,
  &.is-active {
    background: var(--psg-primary-muted);
    border-color: var(--psg-primary-light-7);
    color: var(--psg-primary);
    outline: none;
  }
}

.schedule-picker {
  width: 100% !important;

  :deep(.el-input__wrapper) {
    min-height: 34px;
    border-radius: var(--compose-radius) !important;
  }
}

.schedule-panel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 15px;
  padding-top: 12px;
  border-top: 1px solid var(--psg-border);
}

.schedule-panel-note {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  white-space: nowrap;
}

.schedule-panel-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.schedule-confirm-btn,
.schedule-cancel-btn {
  height: 32px !important;
  padding: 0 12px !important;
  border-radius: var(--compose-radius) !important;
  font-size: 12px !important;
  font-weight: 500 !important;
}

/* Cancel is a Secondary action — it shouldn't compete with Confirm's
   primary green, so it stays a flat, low-contrast outline. */
.schedule-cancel-btn {
  background: var(--psg-surface-muted) !important;
  border-color: var(--psg-border) !important;
  color: var(--psg-text-secondary) !important;

  &:hover {
    background: var(--psg-surface-active) !important;
    border-color: var(--psg-border) !important;
    color: var(--psg-text) !important;
  }
}

/* El overrides — flat field inputs.
   The recipient fields sit inline in their row (no grey well, no hard
   ring); focus gets the same soft halo as the subject line, and chips use
   the app's rounded pill instead of Element's square tag. */
.el-input-tag.field-tag {
  min-height: 34px;
  padding: 2px 6px !important;
  margin-left: -6px;
  border: none !important;
  border-radius: var(--compose-radius) !important;
  background: transparent !important;
  box-shadow: none !important;
  transition: box-shadow 0.14s ease, background-color 0.14s ease;

  &.is-focused {
    background: transparent !important;
    box-shadow: 0 0 0 3px var(--psg-primary-muted) !important;
  }

  :deep(.el-input-tag__input) {
    font-size: 14px;
    color: var(--psg-text);
    outline: none !important;
    &:focus, &:focus-visible { outline: none !important; box-shadow: none !important; }
    &::placeholder { color: var(--psg-text-muted); }
  }

  :deep(.el-input-tag__inner) { gap: 4px 6px; }

  :deep(.el-tag) {
    height: 26px;
    padding: 0 6px 0 10px;
    border: 0 !important;
    border-radius: var(--psg-radius-full) !important;
    background: var(--psg-surface-muted) !important;
    color: var(--psg-text) !important;
    font-size: 12.5px;
    font-weight: 500;
  }

  :deep(.el-tag .el-tag__close) {
    color: var(--psg-text-muted);
    &:hover { background: var(--psg-surface-active); color: var(--psg-text); }
  }

  :deep(.el-input-tag__suffix) { padding-right: 0; }
}

:deep(.subject-input .el-input__wrapper) {
  border-radius: var(--compose-radius) !important;
  box-shadow: none !important;
  border: none !important;
  background: transparent !important;
  padding-left: 0 !important;
  transition: box-shadow 0.14s ease !important;

  &.is-focus {
    box-shadow: 0 0 0 3px var(--psg-primary-muted) !important;
    padding-left: 8px !important;
    margin-left: -8px;
  }

  .el-input__inner {
    font-size: 15px !important;
    font-weight: 500 !important;
    color: var(--psg-text) !important;
    letter-spacing: 0.01em !important;

    &::placeholder {
      font-weight: 400;
      color: var(--psg-text-muted);
    }
  }
}


.email-row {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:deep(.el-dialog) {
  width: 500px !important;
  border-radius: var(--psg-radius-xs) !important;
  overflow: hidden;
  @media (max-width: 540px) {
    width: calc(100% - 32px) !important;
  }
}

.contacts-target {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  font-size: 13px;
  color: var(--psg-text-secondary);
}

.contacts-bottom {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
  gap: 8px;
}

.contacts-tabs {
  :deep(.el-tabs__header) { margin-bottom: 10px; }
}

.dir-name {
  font-weight: 500;
  color: var(--psg-text);
}

.email-row {
  font-size: 13px;
  color: var(--psg-text-secondary);
}

.write-select {
  position: absolute;
  width: min(300px, calc(100% - 72px));
  left: 60px;
  z-index: 0;
  opacity: 0;
  pointer-events: none;
}

@media (max-width: 767px) {
  .send {
    align-items: stretch;
    justify-content: stretch;
    background: var(--psg-canvas);
  }

  .write-box {
    width: 100%;
    height: 100dvh;
    box-shadow: none;
    background: var(--psg-canvas);
  }

  /* Mobile fullscreen composer: header switches from the desktop ink bar
     to a flat surface bar with a large badge, matching mobile-header. */
  .wh {
    height: calc(64px + env(safe-area-inset-top, 0px));
    padding: calc(8px + env(safe-area-inset-top, 0px)) 10px 8px 16px;
    background: var(--psg-surface);
    border-bottom: 1px solid var(--psg-border);
  }

  .wh-left {
    gap: 10px;
    flex: 1;
    min-width: 0;
  }

  .wh-badge {
    font-family: inherit;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0;
    text-transform: none;
    color: var(--psg-text);
  }

  .wh-sender {
    display: none;
  }

  /* Mobile is always a full-screen sheet — minimize/maximize don't apply. */
  .wh-actions .wh-action-btn:not(.wh-close) {
    display: none;
  }

  .wh-close {
    width: 42px;
    height: 42px;
    border-radius: var(--compose-radius);
    color: var(--psg-text-secondary);

    &:active {
      background: var(--psg-surface-muted);
    }
  }

  .container {
    min-height: 0;
    padding: 10px 12px 0;
  }

  .field-row {
    min-height: 54px;
    padding: 0 14px;
    gap: 8px;
    border-bottom: 1px solid var(--psg-border);
    margin-bottom: 8px;
  }

  .field-label {
    width: 44px;
    font-size: 12px;
    letter-spacing: 0;
    text-transform: none;
  }

  .field-actions {
    gap: 4px;
    margin-left: 4px;
  }

  .field-toggle {
    height: 30px;
    display: inline-flex;
    align-items: center;
    padding: 0 9px;
    border-radius: var(--compose-radius);
    background: var(--psg-surface-muted);
    font-size: 12px;
  }

  .subject-row {
    min-height: 56px;
  }

  :deep(.subject-input .el-input__wrapper .el-input__inner) {
    font-size: 16px !important;
    font-weight: 500 !important;
  }

  .editor-wrap {
    flex: 1;
    min-height: 220px;
    overflow: hidden;
  }

  .toolbar-bar {
    padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px));
    gap: 8px;
  }

  .toolbar-left {
    overflow-x: auto;
  }

  .tb-btn {
    width: 40px;
    height: 40px;
    border-radius: var(--psg-radius-full);
    background: var(--psg-surface);
  }

  .tb-btn--label {
    width: auto;
    padding: 0 12px;
  }

  .toolbar-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .send-later-label {
    display: none;
  }

  .send-btn {
    height: 42px !important;
    min-width: 74px !important;
    border-radius: var(--compose-radius) !important;
    padding: 0 18px !important;
  }

  .send-later-btn {
    width: 42px !important;
    height: 42px !important;
    padding: 0 !important;
    border-radius: var(--compose-radius) !important;
  }

  .schedule-panel {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: calc(66px + env(safe-area-inset-bottom, 0px));
    width: auto !important;
    max-width: none;
    max-height: min(78dvh, 620px);
    overflow-y: auto;
    overscroll-behavior: contain;
    transition: transform 160ms ease;
  }

  .schedule-quick-grid {
    grid-template-columns: 1fr;
  }

  .schedule-quick-btn {
    min-height: 38px;
    text-align: left;
    padding: 0 12px;
  }

  .schedule-panel-footer {
    align-items: flex-end;
  }

  .schedule-panel-note {
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .schedule-picker {
    position: static;
    left: auto;
    right: auto;
    bottom: auto;
    z-index: auto;
  }
}

/* ══════════════════════════════════════════════════════════
   Compose — a sheet over a light dim. Header, From, To and
   Subject are full-width rows split by hairlines, like the head of a
   letter; the editor sits below; actions share one footer with the
   accent Send at the end. Minimised it docks bottom-right as a bar.
   ══════════════════════════════════════════════════════════ */
@media (min-width: 768px) {
  .send:not([data-state="minimized"]) {
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--bg-overlay);
    pointer-events: auto;
  }

  .write-box[data-state="normal"] {
    width: min(800px, calc(100vw - 48px));
    height: min(720px, calc(100vh - 48px));
  }

  .write-box[data-state="minimized"] {
    width: 320px;
    border-radius: var(--psg-radius-lg);
  }
}

.write-box {
  --compose-radius: var(--psg-radius-sm);
  border-radius: var(--psg-radius-xl);
  box-shadow: var(--psg-shadow-lg);
}

.wh {
  height: 52px;
  padding: 0 10px 0 20px;
  border-bottom: 1px solid var(--psg-border);
}

.write-box[data-state="minimized"] .wh { height: 52px; padding-left: 16px; border-bottom: 0; }

/* One title in the UI face: the subject once there is one, otherwise what
   kind of message this is. (The serif title beside a small "Compose" label
   read as two headings fighting.) */
.wh-title {
  font-family: var(--psg-font-sans);
  font-size: 15px;
  font-weight: 500;
  color: var(--psg-text);
}

.wh-left { gap: 0; }

.wh-action-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text-muted);
}

.wh-actions { gap: 0; }

/* Rows share one left edge (20px) with the header, the format bar and the
   action row, so everything in the window lines up on one margin. */
.field-row {
  margin: 0;
  min-height: 44px;
  padding: 0 20px;
  background: var(--psg-surface);
  border-bottom: 1px solid var(--psg-border);
}

.field-row.from-row { border-radius: 0; padding-block: 6px; }

.subject-row {
  min-height: 46px;
  border-radius: 0;
}

.field-label { width: 56px; font-size: 13px; font-weight: 400; color: var(--psg-text-muted); }

.field-actions { gap: 2px; }

.field-toggle {
  font-size: 13px;
  font-weight: 400;
  color: var(--psg-text-muted);
  padding: 4px 6px;
}

/* From reads as text with a caret, not a grey pill. */
.from-chip {
  border: 0;
  background: transparent;
  border-radius: var(--psg-radius-full);
  height: 30px;
  padding: 0 6px;
  gap: 6px;
  font-size: 14px;

  &.selectable:hover { background: var(--psg-surface-muted); }
}

.from-name { font-weight: 500; }
.from-email { font-size: 13px; color: var(--psg-text-muted); }

.editor-wrap { padding: 0; }

/* The format bar sits under the text, inset to the same 20px margin. */
.editor-wrap :deep(.tox .tox-editor-header) {
  padding: 4px 10px !important;
}
/* Colour buttons: the caret tab hugs its swatch icon. */
.editor-wrap :deep(.tox .tox-split-button .tox-tbtn:not(.tox-split-button__chevron)) {
  width: 30px !important;
  min-width: 30px !important;
}
.editor-wrap :deep(.tox .tox-toolbar__primary) { padding: 0 !important; }

.att-row {
  flex-shrink: 0;
  padding: 8px 20px 0;
}
.att-row .att-list { padding: 0; flex-wrap: wrap; overflow: visible; }

.toolbar-bar {
  padding: 10px 14px 12px 20px;
  border-top: 0;
  background: transparent;
  gap: 8px;
}

.toolbar-left { gap: 2px; }

.tb-btn {
  height: 36px;
  min-width: 36px;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text-secondary);
}

.tb-sep {
  width: 1px;
  height: 20px;
  margin: 0 8px 0 10px;
  background: var(--psg-border);
  flex-shrink: 0;
}

.compose-ai-trigger { color: var(--psg-text-secondary) !important; }

/* Send and Send later are one split button: the label does the common
   thing, the clock half opens the schedule panel. */
.send-group {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.send-btn {
  height: 36px !important;
  padding: 0 18px 0 20px !important;
  font-size: 14px !important;
  font-weight: 500 !important;
  border-radius: var(--psg-radius-full) 0 0 var(--psg-radius-full) !important;
}

.send-group .send-later-btn {
  height: 36px !important;
  width: 36px !important;
  min-width: 36px !important;
  padding: 0 !important;
  margin-left: 0 !important;
  border-radius: 0 var(--psg-radius-full) var(--psg-radius-full) 0 !important;
  border-left: 1px solid color-mix(in srgb, var(--psg-on-primary) 28%, transparent) !important;
}

.send-group .send-later-btn.is-active {
  background: var(--psg-primary-active) !important;
  border-color: var(--psg-primary-active) !important;
  color: var(--psg-on-primary) !important;
}

.schedule-panel {
  left: 0;
  right: auto;
  border: 1px solid var(--psg-border);
  border-radius: var(--psg-radius-lg);
}

/* Let editor menus (TinyMCE renders its popup sink inside .editor-wrap)
   spill past the card instead of being clipped; the header carries the
   top corners itself so nothing square pokes out. */
.write-box:not([data-state="minimized"]) { overflow: visible; }
.write-box:not([data-state="minimized"]) .editor-wrap { overflow: visible; }
.write-box:not([data-state="minimized"]) .wh { border-radius: var(--psg-radius-xl) var(--psg-radius-xl) 0 0; }

/* One column that never grows past the panel: without this the grid track
   sizes to its widest unwrappable child (toolbar, From row), and with the
   panel overflow-visible above that pushed the close and Send buttons
   off-screen on phones. */
.write-box { grid-template-columns: minmax(0, 1fr); }

/* The sender dropdown's wrapper must be allowed to shrink, or a long
   "Name <address>" pushes the From row past the screen edge on phones. */
.from-row .el-dropdown { min-width: 0; max-width: 100%; margin-left: -6px; }
.from-chip { min-width: 0; }
.from-name { overflow: hidden; text-overflow: ellipsis; min-width: 0; flex-shrink: 1; }

/* Phones: the composer is full-screen, so square corners all round. */
@media (max-width: 767px) {
  .write-box:not([data-state="minimized"]),
  .write-box:not([data-state="minimized"]) .wh { border-radius: 0; }

  /* Docked: a bar floating just above the tab bar; tap it to reopen. */
  .send[data-state="minimized"] {
    inset: auto 12px calc(86px + env(safe-area-inset-bottom, 0px)) 12px;
    background: transparent;
    pointer-events: none;
  }
  .write-box[data-state="minimized"] {
    height: 56px;
    border-radius: var(--psg-radius-lg);
    background: var(--psg-surface);
    box-shadow: var(--psg-shadow-md);
    pointer-events: auto;
  }
  .write-box[data-state="minimized"] .wh {
    height: 56px;
    padding: 0 8px 0 16px;
    border-bottom: 0;
    border-radius: var(--psg-radius-lg);
  }

  /* The header is the drag handle: a small grabber hints at it. */
  .write-box:not([data-state="minimized"]) .wh { position: relative; touch-action: none; }
  .write-box:not([data-state="minimized"]) .wh::before {
    content: '';
    position: absolute;
    top: calc(4px + env(safe-area-inset-top, 0px));
    left: 50%;
    width: 36px;
    height: 4px;
    margin-left: -18px;
    border-radius: 2px;
    background: var(--psg-border);
  }
}


.field-more { display: none; }
.subject-input { flex: 1; min-width: 0; }

/* ══════════════════════════════════════════════════════════
   Phones — one white sheet, edge to edge, like the mail reader:
   rows run full width on hairlines (no grey canvas, no inset cards),
   the To row keeps its width for recipients (Cc / Bcc / read receipt
   fold behind a caret), and the format bar is a single swipeable row.
   ══════════════════════════════════════════════════════════ */
@media (max-width: 767px) {
  .send:not([data-state="minimized"]),
  .write-box:not([data-state="minimized"]) { background: var(--psg-surface); }

  .container { padding: 0; background: var(--psg-surface); }

  .wh { height: calc(56px + env(safe-area-inset-top, 0px)); padding-left: 16px; }
  .wh-title { font-size: 17px; }

  .field-row {
    min-height: 48px;
    margin: 0;
    padding: 0 8px 0 16px;
    gap: 4px;
  }

  .field-label { width: 52px; font-size: 14px; }

  .field-row.from-row { flex-wrap: nowrap; padding-block: 4px; }
  .from-chip { font-size: 14px; }
  .from-email { display: none; }

  /* Recipients get the row; the extras fold away behind the caret. */
  .field-more { display: flex; }
  .icon-btn-sm { width: 36px; height: 36px; }
  .field-more svg { transition: transform var(--psg-dur-fast, .15s) ease; }
  .to-row.is-expanded .field-more svg { transform: rotate(180deg); }
  .to-row .field-actions { display: none; }
  .to-row.is-expanded { flex-wrap: wrap; }
  .to-row.is-expanded .field-actions {
    display: flex;
    order: 10;
    flex-basis: 100%;
    margin: 0;
    padding: 0 0 8px 56px;
    gap: 4px;
  }
  .field-toggle {
    height: 30px;
    padding: 0 10px;
    background: transparent;
    border: 1px solid var(--psg-border);
    font-size: 13px;
    color: var(--psg-text-secondary);
  }
  .field-toggle.is-on {
    border-color: transparent;
    background: var(--psg-primary-muted);
    color: var(--psg-primary);
  }

  .el-input-tag.field-tag.is-focused { box-shadow: none !important; }
  .el-input-tag.field-tag :deep(.el-tag) { max-width: 100%; }

  .subject-row { min-height: 50px; }
  :deep(.subject-input .el-input__wrapper.is-focus) {
    box-shadow: none !important;
    padding-left: 0 !important;
    margin-left: 0;
  }

  .editor-wrap { min-height: 200px; }
  .editor-wrap :deep(.tox .tox-editor-header) { padding: 2px 6px !important; }

  .att-row { padding: 8px 16px 0; }

  .toolbar-bar {
    padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)) 16px;
    border-top: 0;
  }
  .toolbar-left { overflow: visible; gap: 0; }
  .tb-btn { width: 40px; height: 40px; background: transparent; }
  .tb-sep { margin: 0 4px 0 8px; }
  .send-btn { height: 40px !important; min-width: 0 !important; padding: 0 18px 0 20px !important; }
  .send-group .send-later-btn { height: 40px !important; width: 40px !important; min-width: 40px !important; }
}
</style>
