<template>
  <div class="email-container" :class="{ 'explorer-list': !!props.explorerTitle }">

    <!-- Shared folder header: every mail folder uses the same explorer rhythm. -->
    <div v-if="props.explorerTitle" class="explorer-head">
      <div class="explorer-header">
        <h2 class="explorer-title">{{ props.explorerTitle }}</h2>
        <span class="explorer-count" v-if="searchQuery.trim()">{{ $t('searchResultCount', { count: searchResultCount }) }}</span>
        <span class="explorer-count" v-else-if="total">{{ $t('emailCount', { total }) }}</span>
      </div>

      <MailboxChips v-if="props.showMailboxSwitch" />

      <!-- Filter for the loaded rows, opened from the toolbar: the search box
           above the sheet already searches every mailbox. -->
      <div v-if="filterVisible" class="explorer-search-row">
        <!-- All Mail needs backend multi-field search (sender/subject/user/account)
             instead of the plain client-side filter below — it supplies its own
             input here so every folder still shares one header/search-row
             markup and CSS instead of a second hand-copied implementation. -->
        <slot name="explorer-search">
          <Icon icon="psg:search" width="15" height="15" class="explorer-search-icon" aria-hidden="true" />
          <input
            ref="filterInputRef"
            v-model="searchQuery"
            class="explorer-search-input"
            :placeholder="props.explorerSearchPlaceholder || $t('searchPlaceholder')"
            :aria-label="props.explorerSearchPlaceholder || $t('searchPlaceholder')"
            @keydown.esc="closeFilter"
          />
          <button type="button" class="explorer-search-clear"
                  :aria-label="$t('close')" :title="$t('close')" @click="closeFilter">
            <Icon icon="psg:close-circle" width="14" height="14" aria-hidden="true" />
          </button>
        </slot>
      </div>
    </div>

    <!-- ── Toolbar ── -->
    <div class="mail-toolbar">
      <div class="toolbar-left">
        <button v-if="selectionMode" type="button" class="mobile-selection-close"
                :aria-label="$t('cancel')" @click="clearSelectionMode">
          <Icon icon="psg:close" width="16" height="16" />
        </button>
        <el-checkbox
          v-model="checkAll"
          :indeterminate="isIndeterminate"
          :disabled="!emailList.length || loading"
          @change="handleCheckAllChange"
        />
        <!-- With mails selected the folder tools give way to what can be done
             with the selection. -->
        <template v-if="selectedIds.length > 0">
          <span class="selected-count">{{ $t('selectedCount', { n: selectedIds.length }) }}</span>
          <button v-if="props.archiveEmail" type="button" class="icon-btn"
                  :aria-label="$t('archive')" :title="$t('archive')" @click="archiveSelected">
            <Icon icon="psg:archive" width="17" height="17" />
          </button>
          <button v-if="props.spamEmail" type="button" class="icon-btn"
                  :aria-label="$t('markAsSpam')" :title="$t('markAsSpam')" @click="spamSelected">
            <Icon icon="psg:spam" width="17" height="17" />
          </button>
          <button v-perm="'email:delete'" class="icon-btn icon-danger"
                  :aria-label="$t('delete')" :title="$t('delete')" @click="handleDelete">
            <Icon icon="psg:trash" width="17" height="17" />
          </button>
          <el-popover v-if="props.type !== 'all-email'" v-model:visible="labelMenuOpen" placement="bottom-start" width="220" trigger="click">
            <template #reference>
              <button type="button" class="icon-btn" :aria-label="$t('labelApply')" :title="$t('labelApply')">
                <Icon icon="psg:tag" width="17" height="17" />
              </button>
            </template>
            <div class="label-menu">
              <p v-if="!labelStore.labels.length" class="label-menu-empty">{{ $t('labelEmpty') }}</p>
              <button v-for="l in labelStore.labels" :key="l.labelId" type="button" class="label-menu-item"
                      @click="labelSelected(l)">
                <span class="label-menu-dot" :style="{ background: l.color }"></span>{{ l.name }}
              </button>
            </div>
          </el-popover>
          <button v-if="showUnread" type="button" class="icon-btn"
                  :aria-label="$t('markAsRead')" :title="$t('markAsRead')" @click="handleRead">
            <Icon icon="psg:mail" width="19" height="19" />
          </button>
          <button type="button" class="icon-btn" :aria-label="$t('exportEml')" :title="$t('exportEml')" @click="handleExportEml">
            <Icon icon="psg:download" width="17" height="17" />
          </button>
        </template>
        <template v-else>
        <div v-if="!props.hideInlineSearch" class="toolbar-search" :class="{ 'has-value': searchQuery }">
          <Icon icon="psg:search" width="15" height="15" class="search-icon-inline"/>
          <input
            ref="searchInputRef"
            v-model="searchQuery"
            class="search-input-inline"
            :placeholder="$t('searchPlaceholder')"
            @keydown.esc="searchQuery = ''"
          />
          <button v-if="searchQuery" type="button" class="search-clear-inline"
                  :aria-label="$t('clear')" @click="searchQuery = ''">
            <Icon icon="psg:close-circle" width="15" height="15" />
          </button>
        </div>
        <div class="filter-chips" v-if="showUnread">
          <button type="button" class="filter-chip" :class="{ active: !unreadOnly }"
                  :aria-pressed="!unreadOnly" @click="unreadOnly = false">{{ $t('all') }}</button>
          <button type="button" class="filter-chip" :class="{ active: unreadOnly }"
                  :aria-pressed="unreadOnly" @click="unreadOnly = true">{{ $t('unreadOnly') }}</button>
        </div>
        <div class="filter-chips" v-if="props.showAccountScope">
          <button type="button" class="filter-chip" :class="{ active: props.allAccounts }"
                  :aria-pressed="props.allAccounts" @click="emit('account-scope', true)">{{ $t('allAccounts') }}</button>
          <button type="button" class="filter-chip" :class="{ active: !props.allAccounts }"
                  :aria-pressed="!props.allAccounts" @click="emit('account-scope', false)">{{ $t('currentAccount') }}</button>
        </div>
        <slot name="first"></slot>
        <button v-if="props.showSort" type="button" class="sort-btn folder-sort-btn"
                :aria-label="props.timeSort !== 0 ? $t('sortOldest') : $t('sortNewest')"
                :title="props.timeSort !== 0 ? $t('sortOldest') : $t('sortNewest')"
                @click="emit('sort')">
          <span class="sort-btn-label">{{ props.timeSort !== 0 ? $t('sortOldest') : $t('sortNewest') }}</span>
          <Icon icon="psg:sort" width="13" height="13" class="sort-btn-icon" aria-hidden="true" />
          <Icon icon="psg:chevron-down" width="12" height="12" class="sort-btn-chevron" aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn" :aria-label="$t('refresh')" :title="$t('refresh')" @click="refresh">
          <Icon icon="psg:refresh" width="17" height="17" />
        </button>
        <button v-if="props.type === 'draft' && getSelectedDraftsIds().length > 0" v-perm="'email:delete'" class="icon-btn icon-danger"
                :aria-label="$t('delete')" :title="$t('delete')" @click="handleDelete">
          <Icon icon="psg:trash" width="17" height="17" />
        </button>
        <el-tooltip v-if="(props.unreadTotal ?? unreadCount) > 0 && showUnread"
                    :content="$t('markAllRead')" placement="bottom">
          <button type="button" class="icon-btn" :aria-label="$t('markAllRead')" @click="handleMarkAllRead">
            <Icon icon="psg:mail" width="19" height="19" />
          </button>
        </el-tooltip>
        <button v-if="props.explorerTitle && !$slots['explorer-search']" type="button" class="icon-btn"
                :class="{ 'is-on': filterVisible }" :aria-pressed="filterVisible"
                :aria-label="$t('filterList')" :title="$t('filterList')" @click="toggleFilter">
          <Icon icon="psg:filter" width="17" height="17" />
        </button>
        <template v-if="!props.explorerTitle">
          <span class="mail-count" v-if="total && !searchQuery.trim()">{{ $t('emailCount', { total }) }}</span>
          <span class="mail-count" v-if="searchQuery.trim()">{{ $t('searchResultCount', { count: searchResultCount }) }}</span>
        </template>
        </template>
      </div>
    </div>

    <!-- ── Email list ── -->
    <div ref="scroll" class="scroll"
      @touchstart.passive="ptrTouchStart"
      @touchmove.passive="ptrTouchMove"
      @touchend.passive="ptrTouchEnd"
    >
      <div class="ptr-bar" :style="ptrBarStyle">
        <Icon icon="psg:refresh" width="20"
          :class="{ 'ptr-spin': ptrSpinning }"
          :style="{ transform: ptrSpinning ? '' : `rotate(${ptrAngle}deg)`, opacity: ptrOpacity }" />
      </div>
      <UseVirtualList
        ref="scrollbarRef"
        @scroll="onScroll"
        :list="list"
        :options="{ itemHeight: itemHeight, overscan: 15 }"
        class="virtual"
        :class="{ 'virtual--received': props.type === 'email' }"
        data-overscroll="contain"
        style="height: 100%"
        v-if="!loading && emailList.length > 0"
        :key="keyCount"
      >
        <template #default="{ data: item }">

          <!-- ── Mail row ── -->
          <div class="mail-row-wrap" v-if="!item.expand"
            @touchstart.passive="swipeTouchStart($event, item)"
            @touchmove="swipeTouchMove($event, item)"
            @touchend.passive="swipeTouchEnd($event, item)"
            @wheel="rowWheel($event, item)"
          >
            <button v-if="swipeOpenId === item.emailId" type="button"
                    class="swipe-bg swipe-bg--more"
                    @click.stop="openSwipeMore($event, item)">
              <Icon icon="psg:more" width="18" /><span>{{ $t('more') }}</span>
            </button>
            <div v-else class="swipe-bg swipe-bg--archive" :style="{ opacity: swipeArchiveOpacity(item) }">
              <Icon icon="psg:archive" width="18" /><span>{{ $t('archive') }}</span>
            </div>
            <!-- Row: petal (unread) · avatar · name/time, subject,
                 arrived-on chip + preview (the admin All Mail list shows sender → recipient). -->
            <div
              class="mrow"
              :style="rowSwipeStyle(item)"
              :class="{
                'is-unread': showUnread && threadOf(item).some(e => e.unread === EmailUnreadEnum.UNREAD),
                'is-open': isOpen(item),
                'is-checked': item.checked,
                'is-selecting': selectionMode,
              }"
              :data-active="item.rightChecked || undefined"
              tabindex="0"
              role="button"
              :aria-current="isOpen(item) || undefined"
              @keydown.enter.self="onRowClick($event, item)"
              @keydown.space.self.prevent="onRowClick($event, item)"
              @click="onRowClick($event, item)"
              @contextmenu="handleContextmenu($event, item)"
            >
              <div class="mrow-lead">
                <span class="mrow-dot" aria-hidden="true"></span>
              </div>
              <div class="mrow-avatar" :style="avatarTint(item.sendEmail || item.name)">
                <span class="mrow-avatar-letter">{{ senderLetter(item) }}</span>
                <img v-if="senderImg(item)" :src="senderImg(item)" class="mrow-avatar-img" alt=""
                     @error="e => { e.target.style.display = 'none'; markGravatarMiss(item.sendEmail) }" />
                <el-checkbox class="mrow-cb" v-model="item.checked" @click.stop
                             :aria-label="$t('select')" />
              </div>
              <div class="mrow-body">
                <div class="mrow-line">
                  <span v-if="showStatus" class="mrow-status">
                    <el-tooltip effect="dark" :content="item.statusIcon?.content">
                      <Icon :icon="item.statusIcon?.icon" :style="`color: ${item.statusIcon?.color}`" width="14" height="14" />
                    </el-tooltip>
                  </span>
                  <span class="mrow-name"><slot name="name" :email="item">{{ item.name }}</slot></span>
                  <span v-if="threadOf(item).length > 1" class="mrow-count"
                        :title="$t('conversationCount', { n: threadOf(item).length })">{{ threadOf(item).length }}</span>
                  <Icon v-if="item.isStar && showStar" icon="psg:star" width="14" height="14" class="mrow-star is-starred" />
                  <span class="mrow-time">{{ item.formatCreateTime }}</span>
                  <div class="mrow-actions">
                    <button v-if="archiveEmail" type="button" class="icon-btn" :title="$t('archive')" :aria-label="$t('archive')"
                            @click.stop="archiveAction(item.emailId)">
                      <Icon icon="psg:archive" width="16" height="16" />
                    </button>
                    <button v-if="restoreEmail" type="button" class="icon-btn" :title="$t('restore')" :aria-label="$t('restore')"
                            @click.stop="restoreEmail(item.emailId)">
                      <Icon icon="psg:unarchive" width="16" height="16" />
                    </button>
                    <button v-if="showStar" type="button" class="icon-btn" :title="$t('star')" :aria-label="$t('star')"
                            @click.stop="starChange(item)">
                      <Icon icon="psg:star" width="16" height="16" :class="{ 'is-starred': item.isStar }" />
                    </button>
                    <button v-perm="'email:delete'" type="button" class="icon-btn icon-danger" :title="$t('delete')" :aria-label="$t('delete')"
                            @click.stop="rightDeleteItem(item)">
                      <Icon icon="psg:trash" width="16" height="16" />
                    </button>
                  </div>
                </div>
                <div class="mrow-subject">
                  <span v-if="item.code" class="code-tag" @click.stop="copyCode(item.code)">[{{ t('codeLabel') }}{{ item.code }}]</span>
                  <span class="mrow-subject-text"><slot name="subject" :email="item">{{ item.subject || $t('noSubject') }}</slot></span>
                  <span class="mrow-labels" v-if="item.labels && item.labels.length">
                    <span v-for="l in item.labels" :key="l.labelId" class="mrow-label" :style="{ background: labelStore.resolve(l).color }" :title="labelStore.resolve(l).name"></span>
                  </span>
                </div>
                <div class="mrow-line mrow-line--meta">
                  <span v-if="item.snoozeUntil" class="snooze-tag">
                    <Icon icon="psg:clock" width="12" height="12" /> {{ t('snoozeUntilShort', { time: dayjs(item.snoozeUntil).format('MM-DD HH:mm') }) }}
                  </span>
                  <span v-if="item.followUp" class="snooze-tag">
                    <Icon icon="psg:bell" width="12" height="12" />
                    {{ item.followUp.state ? t('followUpNoReply') : t('followUpShort', { time: dayjs(item.followUp.due).format('MM-DD') }) }}
                  </span>
                  <span v-if="mailboxChip(item)" class="mailbox-chip" :style="{ '--chip': mailboxColor(mailboxChip(item)) }"
                        :title="mailboxChip(item)">{{ mailboxChip(item).split('@')[0] }}</span>
                  <span v-if="showUserInfo" class="mrow-preview">{{ mailFlow(item) }}</span>
                  <span v-else class="mrow-preview">{{ item.formatText }}</span>
                </div>
              </div>
            </div>
          </div>

          <skeletonBlock v-else-if="item.expand === 'loading'"
                         :rows="1" :showStar="showStar" :accountShow="accountShow"
                         :showStatus="showStatus" :showUserInfo="showUserInfo" :type="type" />
          <div class="no-more" v-else-if="item.expand === 'noMoreData'">
            {{ $t('noMoreData') }}
          </div>
        </template>
      </UseVirtualList>

      <skeletonBlock v-if="firstLoad && showFirstLoading"
                     :rows="20" :showStar="showStar" :accountShow="accountShow"
                     :showStatus="showStatus" :showUserInfo="showUserInfo" :type="type" />
      <skeletonBlock v-if="loading"
                     :rows="skeletonRows" :showStar="showStar" :accountShow="accountShow"
                     :showStatus="showStatus" :showUserInfo="showUserInfo" :type="type" />
      <div class="empty empty--compact" v-if="loadError && emailList.length === 0 && !loading">
        <Scene name="error" />
        <span class="empty-title">{{ $t('listLoadFailed') }}</span>
        <el-button size="small" @click="refreshList">{{ $t('retry') }}</el-button>
      </div>
      <div class="empty empty--compact" v-if="noLoading && emailList.length === 0 && !loading">
        <Scene :name="props.scene" />
        <span class="empty-title">{{ $t('noMessagesFound') }}</span>
      </div>
      <div class="empty empty--compact" v-if="unreadOnly && !searchQuery.trim() && unreadCount === 0 && emailList.length > 0 && !loading">
        <Scene name="inbox" />
        <span class="empty-title">{{ $t('noUnreadMail') }}</span>
      </div>
      <div class="empty empty--compact" v-if="searchQuery.trim() && searchResultCount === 0 && emailList.length > 0 && !loading">
        <Scene name="search" />
        <span class="empty-title">{{ $t('noSearchResults') }}</span>
      </div>
    </div>

    <!-- Context menu -->
    <el-dropdown
      ref="dropdownRef"
      @visible-change="visibleChange"
      :virtual-ref="triggerRef"
      :show-arrow="false"
      :popper-options="{ modifiers: [{ name: 'offset', options: { offset: [0, 0] } }] }"
      virtual-triggering
      trigger="contextmenu"
      placement="bottom-start"
    >
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-if="rightClickEmail.code" @click="copyCode(rightClickEmail.code)">
            <div class="ctx-item"><Icon icon="psg:copy" width="16" height="16" /><span>{{ t('copyCode') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['email'].includes(props.type)" @click="emailRead(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:mail" width="18" height="18" /><span>{{ t('markAsRead') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['email','star'].includes(props.type)" @click="openReply(rightClickEmail)">
            <div class="ctx-item"><Icon icon="psg:reply" width="18" height="18" /><span>{{ t('reply') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['email','star'].includes(props.type)" @click="openReplyAll(rightClickEmail)">
            <div class="ctx-item"><Icon icon="psg:reply-all" width="18" height="18" /><span>{{ t('replyAll') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['email','send','star'].includes(props.type)" @click="openForward(rightClickEmail)">
            <div class="ctx-item"><Icon icon="psg:forward" width="17" height="17" /><span>{{ t('forward') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['email','send','star'].includes(props.type)" @click="starChange(rightClickEmail)">
            <div class="ctx-item"><Icon icon="psg:star" width="17" height="17" /><span>{{ t('star') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'all-email'" @click="handleSearch('user', rightClickEmail.userEmail)">
            <div class="ctx-item"><Icon icon="psg:search" width="18" height="18" /><span>{{ t('searchUser') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'all-email'" @click="handleSearch('account', rightClickEmail.toEmail)">
            <div class="ctx-item"><Icon icon="psg:search" width="18" height="18" /><span>{{ t('searchEmail') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'all-email'" @click="handleSearch('name', rightClickEmail.name)">
            <div class="ctx-item"><Icon icon="psg:search" width="18" height="18" /><span>{{ t('searchSender') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'email'" @click="archiveAction(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:archive" width="18" height="18" /><span>{{ t('archive') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="['archive','snoozed'].includes(props.type)" @click="unarchiveAction(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:unarchive" width="16" height="16" /><span>{{ props.type === 'snoozed' ? t('unsnooze') : t('unarchive') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'trash'" @click="restoreAction(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:unarchive" width="16" height="16" /><span>{{ t('restore') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'email'" @click="markSpamAction(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:warning" width="18" height="18" /><span>{{ t('markAsSpam') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item v-if="props.type === 'spam'" @click="unmarkSpamAction(rightClickEmail.emailId)">
            <div class="ctx-item"><Icon icon="psg:check-circle" width="18" height="18" /><span>{{ t('notSpam') }}</span></div>
          </el-dropdown-item>
          <el-dropdown-item @click="rightDelete(rightClickEmail.emailId)">
            <div class="ctx-item danger"><Icon icon="psg:trash" width="18" height="18" /><span>{{ t('delete') }}</span></div>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

  </div>
</template>

<script setup>
import {Icon} from "@iconify/vue";
import Scene from "@/components/scene/index.vue"
import skeletonBlock from "@/components/email-scroll/skeleton/index.vue"
import MailboxChips from "@/components/mailbox-chips/index.vue"
import {computed, useSlots, onActivated, onDeactivated, reactive, ref, watch, nextTick, onMounted, onUnmounted, markRaw, toRaw } from "vue";
import {useEmailStore} from "@/store/email.js";
import {useLabelStore} from "@/store/label.js";
import {useUiStore} from "@/store/ui.js";
import {useSettingStore} from "@/store/setting.js";
import {sleep} from "@/utils/time-utils.js"
import { avatarLetter, avatarTint, mailboxColor, storedAvatar, gravatarCandidate, markGravatarMiss } from '@/utils/avatar.js'
import { useAvatarCacheStore } from '@/store/avatar-cache.js'
import {fromNow} from "@/utils/day.js";
import dayjs from "dayjs";
import {useI18n} from "vue-i18n";
import {EmailUnreadEnum} from "@/enums/email-enum.js";
import { UseVirtualList } from '@vueuse/components'
import { useScroll } from '@vueuse/core'
import { downloadEml } from '@/utils/download-eml.js'
import { htmlToPlainText } from '@/utils/html-sanitize.js'
import { deleteIsUndoable, trashUndoToast } from '@/utils/trash-undo.js'
import { groupThreads } from '@/utils/mail-threads.js'
import { labelApply } from '@/request/label.js'

const props = defineProps({
  // Tag each row with its mailbox (the address a received mail arrived on, or
  // the address a sent mail went out from) — for views that mix several
  // mailboxes (All inboxes, a catch-all account, Sent across all accounts).
  showMailbox: { type: Boolean, default: false },
  // Address switcher chips above the list (inbox views).
  showMailboxSwitch: { type: Boolean, default: false },
  // "All accounts / This account" chips (Sent); the parent owns the state.
  showAccountScope: { type: Boolean, default: false },
  allAccounts: { type: Boolean, default: false },
  getEmailList: Function,
  // Server-side "mark every mail in this folder read" (Inbox views). Without
  // it only the loaded rows are marked.
  markAllRead: Function,
  // Unread total from the server, when the parent knows it.
  unreadTotal: { type: Number, default: undefined },
  emailDelete: Function,
  emailRead: Function,
  starAdd: Function,
  starCancel: Function,
  cancelSuccess: Function,
  starSuccess: Function,
  actionLeft: { type: String, default: '0' },
  timeSort: { type: Number, default: 0 },
  showStatus: { type: Boolean, default: false },
  showAccountIcon: { type: Boolean, default: true },
  showUserInfo: { type: Boolean, default: false },
  showStar: { type: Boolean, default: true },
  allowStar: { type: Boolean, default: true },
  type: { type: String, default: 'email' },
  showFirstLoading: { type: Boolean, default: true },
  showUnread: { type: Boolean, default: false },
  spamEmail: { type: Function, default: null },
  unspamEmail: { type: Function, default: null },
  archiveEmail: { type: Function, default: null },
  unarchiveEmail: { type: Function, default: null },
  restoreEmail: { type: Function, default: null },
  hideInlineSearch: { type: Boolean, default: false },
  explorerTitle: { type: String, default: '' },
  explorerSubtitle: { type: String, default: '' },
  explorerSearchPlaceholder: { type: String, default: '' },
  showSort: { type: Boolean, default: false },
  // Which illustration an empty folder shows (components/scene).
  scene: { type: String, default: 'inbox' },
})

const emit = defineEmits(['jump', 'refresh-before', 'delete-draft', 'right-search', 'sort', 'account-scope'])
const {t} = useI18n()
const settingStore = useSettingStore()
const uiStore = useUiStore();
const emailStore = useEmailStore();
const labelStore = useLabelStore();
const loading = ref(false);
const followLoading = ref(false);
const noLoading = ref(false);
// Set when the last page request failed; with nothing loaded the list would
// otherwise sit blank, since a fully-empty list never re-fires the bottom-reached watch.
const loadError = ref(false);
const emailList = reactive([])
const expandList = reactive([])
const total = ref(0);
const checkAll = ref(false);
const isIndeterminate = ref(false);
const scroll = ref(null)
const firstLoad = ref(true)
let scrollTop = 0
const latestEmail = ref(null)
const scrollbarRef = ref(null)
let reqLock = false
let pendingRefresh = false
let viewportWidth = ref(innerWidth)
let isMobile = ref(innerWidth < 1367)
let skeletonRows = 0
const keyCount = ref(0);
const dropdownRef = ref(null);
const dropdownCloseLock = ref(false);
const dropdownShow = ref(false);
const rightClickEmail = ref({});
const searchQuery = ref('');
const slots = useSlots()
const filterOpen = ref(false)
const filterInputRef = ref(null)
// All Mail puts its own multi-field search in this row, so it is always open.
const filterVisible = computed(() => !!slots['explorer-search'] || filterOpen.value || !!searchQuery.value)
function toggleFilter() {
  if (filterVisible.value) { closeFilter(); return }
  filterOpen.value = true
  nextTick(() => filterInputRef.value?.focus())
}
function closeFilter() {
  searchQuery.value = ''
  filterOpen.value = false
}
const unreadOnly = ref(false);
const searchInputRef = ref(null);
const checkedEmailCount = ref(0);
const selectionMode = ref(false)
const longPressedId = ref(null)
let longPressTimer = null
let timer = null
const position = ref(DOMRect.fromRect({ x: 0, y: 0 }))
const triggerRef = ref({ getBoundingClientRect() { return position.value; } })
const queryParam = reactive({ size: 50 });

const unreadCount = computed(() =>
  props.showUnread ? emailList.filter(e => e.unread === EmailUnreadEnum.UNREAD).length : 0
)

// The rows the user can see: the search / unread filter applies to keyboard
// and swipe navigation and to the reader's position counter too.
const filterActive = () => !!searchQuery.value.trim() || unreadOnly.value
const visibleRows = () => rows.value.filter(e => e.emailId)
let lastVisibleIndex = -1

// Open the message `delta` rows away from the one in the reader (J/K,
// reader swipes). Returns false at either end of the loaded list.
function openRelative(delta) {
  const rows = visibleRows()
  let idx = rows.findIndex(isOpen)
  // The open message can drop out of the unread filter once it is read:
  // continue from where it was.
  if (idx < 0 && lastVisibleIndex >= 0) idx = delta > 0 ? lastVisibleIndex - 1 : lastVisibleIndex
  const next = rows[(idx < 0 ? (delta > 0 ? -1 : rows.length) : idx) + delta]
  if (!next) {
    if (delta > 0 && !noLoading.value && !filterActive()) loadData()
    return false
  }
  jumpDetails(next)
  return true
}

// markRaw: Pinia would hand back a reactive proxy, and the identity checks
// below would never match, leaving a stale list behind after deactivation.
const listApi = markRaw({ openRelative, refreshList })
function claimActiveList() { emailStore.activeList = listApi }
function releaseActiveList() { if (toRaw(emailStore.activeList) === listApi) emailStore.activeList = null }
onMounted(claimActiveList)
onActivated(claimActiveList)
onDeactivated(releaseActiveList)
onUnmounted(releaseActiveList)

defineExpose({ refreshList, deleteEmail, addItem, handleList, emailList, firstLoad, latestEmail, noLoading, total, unreadCount, openRelative })

onActivated(() => {
  requestAnimationFrame(() => {
    const index = scrollTop / itemHeight.value
    scrollbarRef.value?.scrollTo(index);
  })
})

const onResize = () => {
  viewportWidth.value = innerWidth
  isMobile.value = innerWidth < 1367
}
const onWheel = () => { if (dropdownShow.value) dropdownRef.value.handleClose() }

onMounted(() => {
  timer = setInterval(() => {
    emailList.forEach(email => { email.formatCreateTime = fromNow(email.createTime); })
  }, 1000 * 60);
  window.addEventListener('resize', onResize)
  window.addEventListener('wheel', onWheel)
})

onUnmounted(() => {
  clearInterval(timer)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('wheel', onWheel)
})

getEmailList()

function onScroll(e) { scrollTop = e.target.scrollTop; }

const { arrivedState } = useScroll(scrollbarRef, { offset: { bottom: 1200 } })

const searchResultCount = computed(() => {
  if (!searchQuery.value.trim()) return emailList.length
  const q = searchQuery.value.toLowerCase()
  return emailList.filter(e => e.name?.toLowerCase().includes(q) || e.subject?.toLowerCase().includes(q)).length
})

const filteredMails = computed(() => {
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    return emailList.filter(e => e.name?.toLowerCase().includes(q) || e.subject?.toLowerCase().includes(q))
  }
  if (unreadOnly.value) {
    return emailList.filter(e => e.unread === EmailUnreadEnum.UNREAD)
  }
  return emailList
})

// ── Conversations ──
// Mails that answer each other share one row, shown as the newest of them.
// Grouping covers the loaded mails only, so it costs no extra requests.
// `threads` maps the row's emailId to every mail behind it.
const THREADED_TYPES = ['email', 'archive', 'send']
const threads = computed(() => uiStore.groupThreads && THREADED_TYPES.includes(props.type)
  ? groupThreads(filteredMails.value) : null)
const threadOf = item => threads.value?.get(item.emailId) || [item]
const threadIds = emailId => threadOf({ emailId }).map(e => e.emailId)
const rows = computed(() => threads.value
  ? filteredMails.value.filter(e => threads.value.has(e.emailId))
  : filteredMails.value)
const isOpen = item => {
  const openId = emailStore.contentData.email?.emailId
  return !!openId && threadOf(item).some(e => e.emailId === openId)
}

const list = computed(() => filterActive() ? rows.value : [...rows.value, ...expandList])

// Collapsing can leave a page too short to scroll, and it is scrolling that
// asks for the next page.
const MIN_ROWS = 15
function fillShortList() {
  if (threads.value && !noLoading.value && !loadError.value && rows.value.length < MIN_ROWS) getEmailList()
}
watch(() => uiStore.groupThreads, () => { keyCount.value++; fillShortList() })

function mailboxChip(item) {
  if (!props.showMailbox) return ''
  if (item.type === 0) return item.toEmail || ''
  if (item.type === 1) return item.sendEmail || ''
  return ''
}

// .mrow: three text lines (name/time, subject, chip + preview) + 4px gap.
const itemHeight = computed(() => 76)

watch(itemHeight, () => { keyCount.value++ })

watch(followLoading, (v) => {
  if (v) expandList.push({ emailId: 0, expand: 'loading' })
  else { const i = expandList.findIndex(x => x.expand === 'loading'); if (i > -1) expandList.splice(i, 1); }
})

watch(noLoading, (v) => {
  if (v) expandList.push({ emailId: 0, expand: 'noMoreData' })
  else { const i = expandList.findIndex(x => x.expand === 'noMoreData'); if (i > -1) expandList.splice(i, 1); }
})

watch(() => arrivedState.bottom, (isBottom) => { if (isBottom && !loading.value) loadData(); });

watch(() => emailList.map(item => item.checked), () => {
  if (emailList.length > 0) updateCheckStatus();
}, { deep: true });

watch(unreadOnly, () => { if (props.showUnread) getEmailList(true) })
watch(() => emailStore.deleteIds, () => { if (emailStore.deleteIds) deleteEmail(emailStore.deleteIds) })
watch(() => emailStore.cancelStarEmailId, () => {
  emailList.forEach(email => { if (email.emailId === emailStore.cancelStarEmailId) email.isStar = 0 })
})
watch(() => emailStore.addStarEmailId, () => {
  emailList.forEach(email => { if (email.emailId === emailStore.addStarEmailId) email.isStar = 1 })
})

function openReply(email) { uiStore.writerRef.openReply(email) }
function openReplyAll(email) { uiStore.writerRef.openReplyAll(email) }
function openForward(email) { uiStore.writerRef.openForward(email) }

function visibleChange(e) {
  dropdownShow.value = e;
  dropdownCloseLock.value = true;
  setTimeout(() => { dropdownCloseLock.value = false; }, 1500)
  if (!e && rightClickEmail.value.rightChecked) rightClickEmail.value.rightChecked = false
}

const handleContextmenu = (event, email) => {
  if (props.type === 'draft') return
  if (rightClickEmail.value.rightChecked) rightClickEmail.value.rightChecked = false
  const { clientX, clientY } = event
  position.value = DOMRect.fromRect({ x: clientX, y: clientY })
  event.preventDefault();
  dropdownRef.value?.handleOpen();
  rightClickEmail.value = email;
  rightClickEmail.value.rightChecked = true
}

function getSkeletonRows() {
  if (emailList.length > 20) return skeletonRows = 20
  if (emailList.length === 0) return skeletonRows = 1
  skeletonRows = emailList.length
}

const accountShow = computed(() => uiStore.accountShow && settingStore.settings.manyEmail === 0)

function htmlToText(email) {
  if (email.content) {
    let text = htmlToPlainText(email.content);
    text = text.replace(/\s+/g, ' ').trim();
    return cleanSpace(text)
  }
  if (email.text) return cleanSpace(email.text)
  return ''
}

// Admin All Mail: which way the mail went. A received mail (type 0) ran
// sender → the owning mailbox; a sent one ran the owner → its recipient.
// (It used to print the owner on both sides of a received mail.)
function mailFlow(item) {
  return item.type === 0
    ? `${item.sendEmail} → ${item.toEmail || item.userEmail}`
    : `${item.sendEmail || item.userEmail} → ${item.toEmail}`
}

function cleanSpace(text) {
  // Zero-width and soft-hyphen characters go; a no-break or ideographic
  // space is still a space ("Hello&nbsp;world" used to read "Helloworld").
  return text
    .replace(/[​-‏﻿͏­]/g, '')
    .replace(/[ 　]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const avatarCache = useAvatarCacheStore()
function senderLetter(item) { return avatarLetter(item.name, item.sendEmail) }
function senderImg(item) {
  return avatarCache.get(item.sendEmail) || storedAvatar(item.sendEmail) || gravatarCandidate(item.sendEmail)
}

function starChange(email) {
  if (!email.isStar) {
    if (!props.allowStar) return;
    email.isStar = 1;
    props.starAdd(email.emailId).then(() => { email.isStar = 1; props.starSuccess(email) }).catch(e => { console.error(e); email.isStar = 0 })
  } else {
    email.isStar = 0;
    props.starCancel(email.emailId).then(() => { email.isStar = 0; props.cancelSuccess?.(email) }).catch(e => { console.error(e); email.isStar = 1; })
  }
}

function changeAccountShow() { uiStore.accountShow = !uiStore.accountShow; }

const handleRead = () => { const ids = getSelectedMailsIds(); props.emailRead(ids); localRead(ids); }

function archiveSelected() { props.archiveEmail(getSelectedMailsIds()) }
function spamSelected() { props.spamEmail(getSelectedMailsIds()) }

const labelMenuOpen = ref(false)
function labelSelected(label) {
  labelMenuOpen.value = false
  const ids = new Set(getSelectedMailsIds())
  labelApply(label.labelId, [...ids]).then(() => {
    emailList.forEach(item => {
      if (!ids.has(item.emailId)) return
      item.checked = false
      item.labels = item.labels || []
      if (!item.labels.some(l => l.labelId === label.labelId)) {
        item.labels.push({ labelId: label.labelId, name: label.name, color: label.color })
      }
    })
    ElMessage({ message: t('labelApplied'), type: 'success', plain: true })
  }).catch(() => {})
}

function handleMarkAllRead() {
  const ids = emailList.filter(e => e.unread === EmailUnreadEnum.UNREAD).map(e => e.emailId)
  if (props.markAllRead) {
    props.markAllRead().then(() => localRead(ids))
      .catch(() => ElMessage({ message: t('operationFailMsg'), type: 'error', plain: true }))
    return
  }
  if (!ids.length) return
  props.emailRead(ids)
  localRead(ids)
}

function emailRead(emailId) { const ids = threadIds(emailId); props.emailRead(ids); localRead(ids); }

function localRead(emailIds) {
  emailIds.forEach(emailId => {
    const index = emailList.findIndex(email => email.emailId === emailId);
    if (index > -1) { emailList[index].unread = EmailUnreadEnum.READ; emailList[index].checked = false; }
  })
}

function rightDeleteItem(item) {
  if (props.type === 'draft') {
    ElMessageBox.confirm(t('delOneEmailConfirm'), { confirmButtonText: t('confirm'), cancelButtonText: t('cancel'), type: 'warning' })
      .then(() => emit('delete-draft', [item.draftId]))
    return
  }
  rightDelete(item.emailId)
}

// Folders whose delete only moves mail to Deleted (restorable).
function softDeletes() {
  return !['trash', 'draft', 'all-email'].includes(props.type) && deleteIsUndoable()
}

function removeEmails(emailIds) {
  return props.emailDelete(emailIds).then(() => {
    if (softDeletes()) trashUndoToast(t, emailIds)
    else ElMessage({ message: t('delSuccessMsg'), type: 'success', plain: true })
    deleteEmail(emailIds)
    emailStore.deleteIds = emailIds
  }).catch(() => {
    ElMessage({ message: t('delFailMsg') || 'Delete failed', type: 'error', plain: true })
  })
}

function rightDelete(emailId) {
  if (softDeletes()) { removeEmails(threadIds(emailId)); return }
  const confirmText = props.type === 'trash' ? t('permanentDeleteConfirm') : t('delOneEmailConfirm')
  ElMessageBox.confirm(confirmText, {
    confirmButtonText: t('confirm'),
    cancelButtonText: t('cancel'),
    type: 'warning',
  }).then(() => removeEmails([emailId])).catch(() => {})
}

function archiveAction(emailId) { if (props.archiveEmail) props.archiveEmail(threadIds(emailId)) }
function unarchiveAction(emailId) { if (props.unarchiveEmail) props.unarchiveEmail(threadIds(emailId)) }
function restoreAction(emailId) { if (props.restoreEmail) props.restoreEmail(emailId) }
function markSpamAction(emailId) { if (props.spamEmail) props.spamEmail(threadIds(emailId)) }
function unmarkSpamAction(emailId) { if (props.unspamEmail) props.unspamEmail(emailId) }
function handleSearch(type, value) { emit('right-search', type, value); }

async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(code);
    ElMessage({ message: t('copySuccessMsg'), type: 'success', plain: true })
  } catch (err) {
    ElMessage({ message: t('copyFailMsg'), type: 'error', plain: true })
  }
}

function handleDelete() {
  if (softDeletes()) { removeEmails(getSelectedMailsIds()); return }
  const confirmText = props.type === 'trash' ? t('permanentDeleteConfirm') : t('delEmailsConfirm')
  ElMessageBox.confirm(confirmText, { confirmButtonText: t('confirm'), cancelButtonText: t('cancel'), type: 'warning' })
    .then(() => {
      if (props.type === 'draft') { emit('delete-draft', getSelectedDraftsIds()); return; }
      removeEmails(getSelectedMailsIds())
    }).catch(() => {})
}

function deleteEmail(emailIds) {
  const idSet = new Set(emailIds)
  let removed = 0
  for (let i = emailList.length - 1; i >= 0; i--) {
    if (idSet.has(emailList[i].emailId)) { emailList.splice(i, 1); removed++ }
  }
  total.value = Math.max(0, total.value - removed)
  if (emailList.length < queryParam.size && !noLoading.value) getEmailList()
}

function addItem(email) {
  const existIndex = emailList.findIndex(item => item.emailId === email.emailId)
  if (existIndex > -1) return false;
  email.formatText = htmlToText(email);
  email.formatCreateTime = fromNow(email.createTime);
  if (props.timeSort) {
    if (noLoading.value) { handleList([email]); emailList.push(email); }
    if (email.emailId > latestEmail.value?.emailId) latestEmail.value = email
    total.value++; return true;
  }
  const index = emailList.findIndex(item => item.emailId < email.emailId)
  if (index !== -1) { handleList([email]); emailList.splice(index, 0, email); }
  else if (noLoading.value) { handleList([email]); emailList.push(email); }
  if (email.emailId > latestEmail.value?.emailId) latestEmail.value = email
  total.value++; return true;
}

async function handleExportEml() {
  const emailIds = getSelectedMailsIds()
  for (const emailId of emailIds) {
    try {
      await downloadEml(emailId)
    } catch {
      ElMessage({ message: t('exportEmlFail'), type: 'error', plain: true })
    }
    if (emailIds.length > 1) await sleep(300)
  }
}

// Only rows on screen count as selected: never act on a mail the filter hides.
// A conversation row stands for all of its mails.
const checkedRows = () => rows.value.filter(item => item.checked)
const selectedIds = computed(() => props.type === 'draft' ? [] : checkedRows().flatMap(threadOf).map(item => item.emailId))
function handleCheckAllChange(val) {
  emailList.forEach(item => { item.checked = false })
  if (val) rows.value.forEach(item => { item.checked = true })
  isIndeterminate.value = false
}
function getSelectedMailsIds() { return selectedIds.value }
function getSelectedDraftsIds() { return checkedRows().map(item => item.draftId); }
function updateCheckStatus() {
  const n = checkedRows().length;
  checkedEmailCount.value = n;
  checkAll.value = n > 0 && n === rows.value.length;
  isIndeterminate.value = n > 0 && n < rows.value.length;
}

function jumpDetails(email) {
  if (dropdownShow.value) { dropdownRef.value.handleClose(); return; }
  if (!dropdownCloseLock.value) { const sel = window.getSelection(); if (sel.toString().trim()) return }
  const rows = visibleRows()
  lastVisibleIndex = rows.findIndex(e => e.emailId === email.emailId)
  // Opening a conversation reads all of it; the reader marks the newest mail.
  const olderUnread = props.showUnread
    ? threadOf(email).filter(e => e !== email && e.unread === EmailUnreadEnum.UNREAD).map(e => e.emailId) : []
  if (olderUnread.length) { props.emailRead(olderUnread); localRead(olderUnread) }
  if (filterActive()) {
    emailStore.contentData.emailIndex = lastVisibleIndex + 1
    emailStore.contentData.emailTotal = rows.length
  } else {
    emailStore.contentData.emailIndex = emailList.findIndex(e => e.emailId === email.emailId) + 1
    emailStore.contentData.emailTotal = total.value
  }
  emit('jump', email)
}

function getEmailList(refresh = false) {
  if (reqLock) {
    // A refresh asked for while a page is still loading runs once it lands,
    // instead of being dropped.
    if (refresh) pendingRefresh = true
    return;
  }
  let emailId = emailList.length > 0 ? emailList.at(-1).emailId : 0;
  reqLock = true
  if (!refresh) {
    if (loading.value || noLoading.value) { reqLock = false; return }
  } else {
    getSkeletonRows(); emailId = 0; loading.value = true; scrollTop = 0;
  }
  if (emailList.length === 0) loading.value = true;
  else followLoading.value = !refresh;
  let start = Date.now();
  // The Unread filter is applied by the server, so older unread mail shows too.
  // `more`: a follow-up page, not a fresh load.
  props.getEmailList(emailId, queryParam.size, { unread: unreadOnly.value ? 1 : 0, more: !refresh && emailList.length > 0 }).then(async data => {
    let duration = Date.now() - start;
    if (duration < 300 && !emailId) await sleep(300 - duration)
    firstLoad.value = false
    let list = data.list.map(item => ({ ...item, checked: false }));
    if (refresh) emailList.length = 0
    latestEmail.value = data.latestEmail
    handleList(list); emailList.push(...list);
    if (refresh) scrollbarRef.value?.setScrollTop(0);
    noLoading.value = data.list.length < queryParam.size;
    followLoading.value = data.list.length >= queryParam.size;
    if (data.total != null) total.value = data.total;
    loadError.value = false
  }).catch(() => {
    loadError.value = true
  }).finally(() => {
    loading.value = false; firstLoad.value = false; followLoading.value = false; reqLock = false;
    if (pendingRefresh) { pendingRefresh = false; getEmailList(true) }
    else fillShortList()
  })
}

function handleList(list) {
  list.forEach(email => {
    email.formatText = htmlToText(email)
    email.formatCreateTime = fromNow(email.createTime);
    email.test = t('received')
    const statusIconMap = {
      0: { icon: 'psg:mail',         color: 'var(--psg-text-muted)', content: t('received') },
      1: { icon: 'psg:send',         color: 'var(--psg-text-muted)', content: t('sent') },
      2: { icon: 'psg:check-circle', color: 'var(--psg-success)',    content: t('delivered') },
      3: { icon: 'psg:warning',      color: 'var(--psg-danger)',     content: t('bounced') },
      8: { icon: 'psg:warning',      color: 'var(--psg-danger)',     content: t('bounced') },
      4: { icon: 'psg:warning',      color: 'var(--psg-warning)',    content: t('complained') },
      5: { icon: 'psg:clock',        color: 'var(--psg-warning)',    content: t('delayed') },
      7: { icon: 'psg:mail',         color: 'var(--psg-warning)',    content: t('noRecipient') },
    };
    if (email.isDel) email.isDelContent = t('selectDeleted');
    email.statusIcon = statusIconMap[email.status];
  })
}

function refresh() { emit('refresh-before'); refreshList() }

function refreshList() {
  checkAll.value = false; isIndeterminate.value = false; searchQuery.value = '';
  getEmailList(true);
}

function loadData() { getEmailList() }

// ── Pull-to-refresh ─────────────────────────────────────────────────────────
const ptrOffset   = ref(0)
const ptrSpinning = ref(false)
let _ptrStartY = 0

const ptrBarStyle = computed(() => ({ height: `${Math.min(ptrOffset.value, 52)}px` }))
const ptrOpacity  = computed(() => Math.min(ptrOffset.value / 52, 1))
const ptrAngle    = computed(() => ptrOffset.value * 4)

let _ptrArmed = false

function ptrTouchStart(e) {
  _ptrStartY = e.touches[0].clientY
  // Only a pull that starts with the list already at the top refreshes; a
  // fling that reaches the top mid-gesture must not jump straight to 64px.
  _ptrArmed = scrollTop <= 4 && !selectionMode.value
}

function ptrTouchMove(e) {
  if (!_ptrArmed) return
  // A horizontal row swipe owns this gesture.
  if (swipeTouch.value?.dir === 'h') { _ptrArmed = false; ptrOffset.value = 0; return }
  if (scrollTop > 4) { ptrOffset.value = 0; return }
  const dy = e.touches[0].clientY - _ptrStartY
  ptrOffset.value = dy > 0 ? Math.min(dy * 0.55, 64) : 0
}

function ptrTouchEnd() {
  _ptrArmed = false
  if (ptrOffset.value >= 52) {
    ptrSpinning.value = true
    vibrate(30)
    refresh()
    setTimeout(() => { ptrSpinning.value = false; ptrOffset.value = 0 }, 1200)
  } else {
    ptrOffset.value = 0
  }
}

// ── Swipe-to-delete / swipe-to-star ────────────────────────────────────────
const swipeOffsets = reactive(new Map())
const swipeTouch   = ref(null)
const swipeOpenId  = ref(null)

function swipeTouchStart(e, item) {
  const touch = e.touches[0]
  // Keep the browser/OS edge-back gesture outside the mail-row gesture
  // recognizer. Users can still use the row gesture from the content area.
  if (touch.clientX <= 24 || touch.clientX >= window.innerWidth - 24) {
    swipeTouch.value = null
    return
  }
  if (swipeOpenId.value && swipeOpenId.value !== item.emailId) swipeOpenId.value = null
  swipeTouch.value = { id: item.emailId, sx: touch.clientX, sy: touch.clientY, dir: null }
  clearTimeout(longPressTimer)
  longPressTimer = setTimeout(() => {
    if (swipeTouch.value?.id !== item.emailId || swipeTouch.value?.dir) return
    selectionMode.value = true
    item.checked = true
    longPressedId.value = item.emailId
    vibrate(18)
  }, 420)
}

function swipeTouchMove(e, item) {
  const st = swipeTouch.value
  if (!st || st.id !== item.emailId) return
  const dx = e.touches[0].clientX - st.sx
  const dy = e.touches[0].clientY - st.sy
  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(longPressTimer)
  if (!st.dir) {
    if (Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) > 12) st.dir = 'h'
    else if (Math.abs(dy) > 12) st.dir = 'v'
    else return
  }
  if (st.dir !== 'h') return
  e.preventDefault()
  swipeOffsets.set(item.emailId, Math.max(-120, Math.min(90, dx)))
}

function swipeTouchEnd(e, item) {
  const st = swipeTouch.value
  if (!st || st.id !== item.emailId) return
  clearTimeout(longPressTimer)
  swipeTouch.value = null
  if (longPressedId.value === item.emailId) {
    longPressedId.value = null
    swipeOffsets.set(item.emailId, 0)
    return
  }
  settleSwipe(item)
}

// Shared by touch and trackpad: right past the threshold archives, left
// past it parks the row open on its "More" action.
function settleSwipe(item, fromWheel = false) {
  const offset = swipeOffsets.get(item.emailId) || 0
  if (offset > 70 && props.archiveEmail) {
    vibrate(20)
    swipeOffsets.set(item.emailId, 0)
    archiveAction(item.emailId)
  } else if (offset < -70 && !fromWheel) {
    vibrate(15)
    swipeOpenId.value = item.emailId
    swipeOffsets.set(item.emailId, -116)
  } else {
    swipeOpenId.value = null
    swipeOffsets.set(item.emailId, 0)
  }
}

// ── Trackpad: two-finger horizontal swipe on a row ─────────────────────────
// Same thresholds as touch. Horizontal wheel deltas are claimed (so the
// browser doesn't treat them as history back/forward) only when the swipe is
// clearly sideways; vertical scrolling is untouched.
const wheelSettle = new Map()
function rowWheel(e, item) {
  if (selectionMode.value || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5 || Math.abs(e.deltaX) < 1) return
  e.preventDefault()
  if (swipeOpenId.value && swipeOpenId.value !== item.emailId) {
    swipeOffsets.set(swipeOpenId.value, 0)
    swipeOpenId.value = null
  }
  const current = swipeOffsets.get(item.emailId) || 0
  swipeOffsets.set(item.emailId, Math.max(-120, Math.min(90, current - e.deltaX)))
  wheelDragging.value = item.emailId
  clearTimeout(wheelSettle.get(item.emailId))
  wheelSettle.set(item.emailId, setTimeout(() => {
    wheelDragging.value = null
    settleSwipe(item, true)
  }, 160))
}
const wheelDragging = ref(null)

function rowSwipeStyle(item) {
  const offset = swipeOffsets.get(item.emailId) || 0
  const dragging = (swipeTouch.value?.id === item.emailId && swipeTouch.value?.dir === 'h')
    || wheelDragging.value === item.emailId
  if (offset === 0 && !dragging) return {}
  return { transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 0.25s ease' }
}

function swipeDeleteOpacity(item) {
  return 0
}

function swipeArchiveOpacity(item) {
  const o = swipeOffsets.get(item.emailId) || 0
  return o > 0 && props.archiveEmail ? Math.min(1, o / 70) : 0
}

function onRowClick(e, item) {
  if (longPressedId.value === item.emailId) {
    longPressedId.value = null
    return
  }
  if (selectionMode.value) {
    item.checked = !item.checked
    return
  }
  if (swipeOpenId.value === item.emailId || Math.abs(swipeOffsets.get(item.emailId) || 0) > 5) {
    swipeOpenId.value = null
    swipeOffsets.set(item.emailId, 0)
    return
  }
  jumpDetails(item)
}

function clearSelectionMode() {
  emailList.forEach(item => { item.checked = false })
  selectionMode.value = false
  longPressedId.value = null
}

function openSwipeMore(event, item) {
  swipeOpenId.value = null
  swipeOffsets.set(item.emailId, 0)
  position.value = DOMRect.fromRect({
    x: Math.max(20, Math.min(window.innerWidth - 20, event.clientX || window.innerWidth - 20)),
    y: event.clientY || window.innerHeight - 72,
  })
  rightClickEmail.value = item
  rightClickEmail.value.rightChecked = true
  dropdownRef.value?.handleOpen()
}

// ── Haptic feedback (Web Vibration API — no plugin needed) ──────────────────
function vibrate(ms) { try { navigator.vibrate?.(ms) } catch {} }
</script>

<style lang="scss" scoped>
/* ── Container ────────────────────────────────────────────── */
.email-container {
  display: grid;
  grid-template-rows: auto 1fr;
  /* Keep the component's implicit grid track inside the pane. Without an
     explicit minmax track, the all-mail row's intrinsic min-content width
     wins on narrow phones and the list renders wider than the viewport. */
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  min-width: 0;
  overflow: hidden;
  background: var(--psg-surface);
  font-size: 14px;
  color: var(--psg-text);
  /* The list pane is a narrow column (~380-420px) even on a wide desktop
     window — row layout must respond to its own width, not the viewport's,
     so the desktop 4-column row doesn't apply where it doesn't fit. */
  container-type: inline-size;
  container-name: mail-scroll;

  &.explorer-list {
    grid-template-rows: auto auto minmax(0, 1fr);
  }

}

/* ── Shared folder explorer header ───────────────────────── */
.explorer-head {
  min-width: 0;
  background: var(--psg-surface);
}

.explorer-header {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
  padding: 18px 20px 0;
}

.explorer-count {
  color: var(--psg-text-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.explorer-title {
  margin: 0;
  font-family: var(--psg-font-display);
  font-stretch: var(--psg-title-stretch);
  font-size: 24px;
  font-weight: var(--psg-title-weight);
  line-height: 32px;
  color: var(--psg-text);
}

.explorer-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--psg-text-secondary);
}

.explorer-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  margin: 12px 20px 0;
  padding: 0 10px;
  background: var(--psg-surface-muted);
  border: 0;
  border-radius: var(--psg-radius-full);
  transition: box-shadow var(--psg-dur-fast) var(--psg-ease);

  /* Inset ring: an outer one is painted over by the toolbar row below. */
  &:focus-within {
    background: var(--psg-surface);
    box-shadow: inset 0 0 0 2px var(--psg-primary);
  }
}

.explorer-search-icon {
  flex-shrink: 0;
  color: var(--psg-text-muted);
}

.explorer-search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--psg-text);
  font-size: 14px;

  &::placeholder { color: var(--psg-text-muted); }
}

.explorer-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text-muted);
  cursor: pointer;
  flex-shrink: 0;

  &:hover { color: var(--psg-text); }
}

/* ── Toolbar ──────────────────────────────────────────────── */
.mail-toolbar {
  height: 46px;
  display: flex;
  align-items: center;
  padding: 0 12px 0 20px;
  background: var(--psg-surface);
  flex-shrink: 0;

  .toolbar-left {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px;
    height: 100%;
    overflow: hidden;
  }

  /* count lives inside toolbar-left, pushed right with margin-left:auto */
  .mail-count {
    margin-left: auto;
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    font-weight: 400;
    color: var(--psg-text-muted);
    white-space: nowrap;
    padding: 0 4px 0 12px;
  }
}

.mobile-selection-close {
  display: none;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: var(--psg-radius-sm);
  color: var(--psg-text-secondary);
  background: transparent;
  cursor: pointer;
}

/* ── Integrated search in toolbar ────────────────────────── */
.toolbar-search {
  flex: 1;
  min-width: 60px;
  max-width: 220px;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px;

  &:focus-within {
    outline: 2px solid var(--psg-focus);
    outline-offset: -2px;
    border-radius: var(--psg-radius-sm);
  }

  .search-icon-inline {
    color: var(--psg-text-secondary);
    flex-shrink: 0;
    opacity: 0.6;
  }

  .search-input-inline {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: var(--psg-text);

    &::placeholder {
      color: var(--psg-text-secondary);
      opacity: 0.6;
    }
  }

  .search-clear-inline {
    border: 0;
    padding: 0;
    background: transparent;
    color: var(--psg-text-secondary);
    cursor: pointer;
    flex-shrink: 0;
    opacity: 0.6;
    &:hover { opacity: 1; color: var(--psg-text); }
  }
}

/* ── All / Unread: plain words, the chosen one filled ─────── */
.selected-count {
  flex: 1;
  margin-left: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--psg-text);
  white-space: nowrap;
}
.label-menu { display: flex; flex-direction: column; max-height: 280px; overflow-y: auto; }
.label-menu-empty { margin: 0; padding: 8px; font-size: 13px; color: var(--psg-text-secondary); }
.label-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  &:hover, &:focus-visible { background: var(--psg-surface-muted); }
}
.label-menu-dot { width: 9px; height: 9px; flex-shrink: 0; border-radius: 50%; }

.filter-chips {
  display: flex;
  align-items: center;
  margin: 0 6px;
  flex-shrink: 0;
}

.filter-chip {
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  font-family: var(--psg-font-sans);
  color: var(--psg-text-muted);
  transition: background-color var(--psg-dur-fast) var(--psg-ease), color var(--psg-dur-fast) var(--psg-ease);
  white-space: nowrap;

  @media (hover: hover) {
    &:hover:not(.active) { color: var(--psg-text); }
  }

  &.active {
    background: var(--psg-surface-active);
    color: var(--psg-text);
    font-weight: 600;
  }
}

/* Keep the standard folder controls aligned with All Mail. */
.sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: transparent;
  color: var(--psg-text-secondary);
  cursor: pointer;
  flex-shrink: 0;
  font-family: var(--psg-font-sans);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.10s ease, color 0.10s ease;

  @media (hover: hover) {
    &:hover { background: var(--psg-surface-active); color: var(--psg-text); }
  }
}

.sort-btn-icon { display: none; }
.sort-btn-chevron { display: block; }

/* ── Icon button ──────────────────────────────────────────── */
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  /* min 32px for touch targets */
  width: 32px;
  height: 32px;
  border: 0;
  background: transparent;
  border-radius: var(--psg-radius-full);
  cursor: pointer;
  color: var(--psg-text-muted);
  transition: background-color var(--psg-dur-fast) var(--psg-ease), color var(--psg-dur-fast) var(--psg-ease);
  flex-shrink: 0;

  &.is-on { background: var(--psg-surface-active); color: var(--psg-text); }

  @media (hover: hover) {
    &:hover {
      background: var(--psg-surface-active);
      color: var(--psg-text);
    }

    &.icon-danger:hover {
      background: var(--psg-danger-muted);
      color: var(--psg-danger);
    }
  }
}

@media (max-width: 767px) {
  .explorer-header {
    padding: 12px 14px 0;
  }

  .explorer-search-row {
    height: 40px;
    margin: 8px 14px 0;
  }

  .mail-toolbar {
    height: 58px;
    padding: 8px 12px;

    .toolbar-left {
      gap: 8px;
      padding: 0 8px;
    }

    .mail-count {
      display: none;
    }

    .filter-chips {
      display: flex;
    }
  }

  .explorer-list .mail-toolbar .toolbar-left {
    overflow-x: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar { display: none; }
  }

  .toolbar-search {
    max-width: none;
    height: 42px;
    padding: 0 6px;

    .search-input-inline {
      font-size: 14px;
      font-weight: 500;
    }
  }

  .icon-btn {
    width: 38px;
    height: 38px;
    border-radius: var(--psg-radius-sm);
  }

  :deep(.el-checkbox) {
    --el-checkbox-input-width: 18px;
    --el-checkbox-input-height: 18px;
  }

  .scroll {
    padding: 0;
  }

  :deep(.mail-row-wrap) {
    padding: 0;
  }
}

/* ── Scroll area ──────────────────────────────────────────── */
.scroll {
  height: 100%;
  overflow: hidden;
  background: var(--psg-surface);

  .virtual { will-change: scroll-position; }

  .empty {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100%;

    &--compact {
      flex-direction: column;
      gap: 14px;
      min-height: 168px;
      height: auto;
      padding: 42px 24px;
      color: var(--psg-text-muted);
      text-align: center;
    }


    .empty-title {
      font-size: 14px;
      line-height: 1.4;
      color: var(--psg-text-secondary);
    }
  }

  .no-more {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 12px 0;
    font-family: var(--psg-font-sans);
    font-size: 12px;
    text-transform: none;
    letter-spacing: 0;
    color: var(--psg-text-muted);
  }
}

/* ── Mail row wrapper ─────────────────────────────────────── */
:deep(.mail-row-wrap) {
  padding: 0;
  position: relative;
  overflow: hidden;
  touch-action: pan-y;
}

/* ── Mail row ──────────────────────────────────────────────── */

/* ── Narrow list pane (desktop split view is ~380-420px wide even on a
   huge monitor): same stacked sender/subject/preview layout as mobile,
   keyed to the pane's own width via a container query rather than the
   viewport, so it also applies here. ── */
@container mail-scroll (max-width: 480px) {
  .sort-btn-label {
    display: none;
  }

  .sort-btn-icon {
    display: block;
  }

  .sort-btn-chevron {
    display: none;
  }

  .sort-btn {
    padding: 0 6px;
  }
}

@media (max-width: 767px) {
  .mobile-selection-close { display: inline-grid; place-items: center; }
}

/* 480px: hide preview text, boost sender/subject readability */
@media (max-width: 480px) {
}

/* ── Col 1: Checkbox + unread indicator ───────────────────── */

@media (hover: hover) {
}

/* ── Col 2: Sender ────────────────────────────────────────── */

/* ── Col 3: Subject + snippet ─────────────────────────────── */

/* ── Col 4: Time + actions ────────────────────────────────── */

/* ── Unread state — stronger sender/subject, no separate row background ── */

/* ── Admin "all mail" row: stacked card ──────────────────────
   Sender+date on the first line, subject on the second, snippet on the
   third, from→to flow on the fourth. Admin rows never carry `is-unread`
   (all-email doesn't pass showUnread), so the dimmed/read opacity rule
   above would otherwise mute every sender and subject permanently — these
   selectors are more specific (two classes) than that rule, so they win
   regardless of source order and keep sender/subject at full strength. ── */

/* ── Context menu ─────────────────────────────────────────── */
.ctx-item {
  display: flex;
  align-items: center;
  gap: 10px;

  &.danger { color: var(--psg-danger); }
}

:deep(.el-dropdown-menu__item:last-child) { padding-bottom: 8px; }
:deep(.el-dropdown-menu__item:first-child) { padding-top: 8px; }
:deep(.el-dropdown-menu__item) { padding: 6px 14px; }

/* ── Pull-to-refresh bar ─────────────────────────────────── */
.ptr-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--psg-surface-muted);
  color: var(--psg-text-muted);
  will-change: height;
}

:deep(.ptr-spin) { animation: ptr-rotate 0.7s linear infinite !important; }

@keyframes ptr-rotate { to { transform: rotate(360deg) !important; } }

/* ── Swipe action background layers ─────────────────────── */
.swipe-bg {
  position: absolute;
  top: 0; bottom: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  font-size: 13px;
  font-weight: 500;
  color: var(--psg-on-primary);
  pointer-events: none;
  border: 0;
  font: inherit;
  font-family: var(--psg-font-sans);
  letter-spacing: 0;
  text-transform: none;
  transition: opacity 0.05s;

  &--archive { left: 0; right: 0; background: var(--psg-primary); justify-content: flex-start; }
  &--more {
    right: 0;
    width: 116px;
    justify-content: center;
    background: var(--psg-surface-active);
    color: var(--psg-text);
    cursor: pointer;
    pointer-events: auto;
  }
}

/* ══════════════════════════════════════════════════════════
   Mail row (.mrow). Three lines in a fixed 76px row (the virtual list
   needs a constant height): name + time, subject, arrived-on chip +
   preview. Rows are parted by space, not rules. Unread mail has a petal
   from the cherry tree beside the sender, plus weight; read mail never
   fades below the secondary ink.
   ══════════════════════════════════════════════════════════ */
:deep(.mrow) {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  height: 74px;
  box-sizing: border-box;
  margin: 1px 8px;
  padding: 7px 12px 7px 14px;
  background: var(--psg-surface);
  border-radius: var(--psg-radius-md);
  cursor: pointer;
  transition: background-color var(--psg-dur-fast) var(--psg-ease);

  @media (hover: hover) {
    &:hover { background: var(--psg-surface-muted); }
  }

  &.is-open,
  &[data-active] {
    background: var(--psg-surface-active);
  }

  &.is-checked { background: var(--psg-primary-muted); }

  &:focus { outline: none; }
  &:focus-visible {
    outline: 2px solid var(--psg-primary);
    outline-offset: -2px;
  }

  .mrow-lead {
    position: absolute;
    left: 0;
    top: 12px;
  }

  /* The petal: two opposite corners rounded away. */
  .mrow-dot {
    display: block;
    width: 9px;
    height: 9px;
    border-radius: 100% 0;
    background: transparent;
  }

  &.is-unread .mrow-dot { background: var(--psg-primary); }

  /* Avatar doubles as the select target: checkbox shows on hover, once
     checked, or while in (mobile long-press) selection mode. */
  .mrow-avatar {
    position: relative;
    width: 36px;
    height: 36px;
    margin-top: 2px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--psg-surface-active);
    color: var(--psg-text-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .mrow-avatar-letter {
    color: inherit;
    font-size: 13px;
    font-weight: 500;
    line-height: 1;
  }

  .mrow-avatar-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .mrow-cb {
    position: absolute;
    inset: 0;
    height: auto;
    justify-content: center;
    background: var(--psg-surface);
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--psg-border);
    opacity: 0;
    transition: opacity var(--psg-dur-fast) var(--psg-ease);
  }

  @media (hover: hover) {
    &:hover .mrow-cb { opacity: 1; }
  }
  &.is-checked .mrow-cb,
  &.is-selecting .mrow-cb { opacity: 1; }

  .mrow-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0;
  }

  .mrow-line {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 20px;
  }

  .mrow-status { display: flex; flex-shrink: 0; }

  .mrow-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 400;
    color: var(--psg-text-secondary);
  }

  .mrow-star { flex-shrink: 0; color: var(--psg-primary); }

  .mrow-time {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--psg-text-muted);
    white-space: nowrap;
  }

  .mrow-actions {
    display: none;
    align-items: center;
    flex-shrink: 0;
    margin: -6px -8px -6px 0;

    .icon-btn { width: 28px; height: 28px; }
  }

  @media (hover: hover) {
    &:hover .mrow-time,
    &[data-active] .mrow-time { display: none; }
    &:hover .mrow-actions,
    &[data-active] .mrow-actions { display: flex; }
  }

  .mrow-subject {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 20px;
    font-size: 14px;
    color: var(--psg-text-secondary);

    .code-tag {
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
      font-size: 12px;
      color: var(--psg-text);
      border: 1px solid var(--psg-border);
      padding: 0 4px;
      border-radius: 4px;
    }
  }

  .mrow-subject-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mrow-labels { display: inline-flex; gap: 4px; flex-shrink: 0; }
  .mrow-label { width: 6px; height: 6px; border-radius: 50%; }

  .mrow-line--meta { height: 20px; }

  .mrow-preview {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    color: var(--psg-text-muted);
  }

  .mrow-name:has(+ .mrow-count) { flex: 0 1 auto; }
  .mrow-count {
    flex: 1;
    font-size: 12px;
    line-height: 16px;
    font-variant-numeric: tabular-nums;
    color: var(--psg-text-muted);
  }
  .snooze-tag {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    font-weight: 400;
    line-height: 16px;
    color: var(--psg-warning);
  }

  .mailbox-chip {
    flex-shrink: 0;
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    font-weight: 400;
    line-height: 16px;
    color: var(--psg-text-muted);

    /* Which mailbox the mail belongs to: a small identity dot and the
       local part, set as quiet meta rather than a tinted tag. */
    &::before {
      content: '';
      display: inline-block;
      width: 6px;
      height: 6px;
      margin-right: 6px;
      border-radius: 50%;
      background: var(--chip);
      vertical-align: 1px;
    }
  }

  &.is-unread {
    .mrow-name { color: var(--psg-text); font-weight: 650; }
    .mrow-subject { color: var(--psg-text); font-weight: 500; }
    .mrow-time { color: var(--psg-text); }
  }
}

:deep(.is-starred path) { fill: currentColor; }
.icon-btn :deep(.is-starred) { color: var(--psg-primary); }

/* The mobile header already names the folder. */
@media (max-width: 767px) {
  .explorer-header { display: none; }
}
</style>
