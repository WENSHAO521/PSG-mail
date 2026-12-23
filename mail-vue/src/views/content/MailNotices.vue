<template>
  <!-- Calendar invitation -->
  <section v-if="invite" class="invite" :class="{ 'is-cancelled': cancelled }">
    <div class="invite-day" aria-hidden="true">
      <span>{{ start?.format(locale === 'en' ? 'MMM' : 'M月') }}</span>
      <strong>{{ start?.format('D') }}</strong>
    </div>
    <div class="invite-main">
      <h2 class="invite-title">{{ invite.summary || $t('inviteUntitled') }}</h2>
      <p class="invite-line">{{ when }}<template v-if="invite.repeats"> ({{ $t('inviteRepeats') }})</template></p>
      <p v-if="invite.location" class="invite-line">{{ invite.location }}</p>
      <p v-if="invite.organizer?.email" class="invite-line invite-line--quiet">
        {{ $t('inviteOrganizer', { name: invite.organizer.name || invite.organizer.email }) }}
      </p>
      <p v-if="cancelled" class="invite-cancelled">{{ $t('inviteCancelled') }}</p>
      <div v-else-if="canReply" class="invite-actions" role="group" :aria-label="$t('inviteReply')">
        <button v-for="option in REPLIES" :key="option.status" type="button" class="invite-btn"
                :class="{ 'is-on': invite.reply === option.status }" :aria-pressed="invite.reply === option.status"
                :disabled="context.busy" @click="emit('reply-invite', option.status)">
          <Icon v-if="invite.reply === option.status" icon="psg:check" width="14" height="14" />{{ $t(option.label) }}
        </button>
      </div>
    </div>
  </section>

  <div v-if="context.receipt?.state === 0 && !email.isSpam" class="notice" role="status">
    <Icon icon="psg:mail" width="18" height="18" class="notice-icon" />
    <span class="notice-text">{{ $t('receiptAsked') }}</span>
    <button v-if="hasPerm('email:send')" type="button" class="psg-link" :disabled="context.busy" @click="emit('receipt', true)">{{ $t('receiptSend') }}</button>
    <button type="button" class="psg-link dim" :disabled="context.busy" @click="emit('receipt', false)">{{ $t('receiptDecline') }}</button>
  </div>

  <div v-if="context.blockedRuleId" class="notice" role="status">
    <Icon icon="psg:block" width="18" height="18" class="notice-icon" />
    <span class="notice-text">{{ $t('blockedNotice') }}</span>
    <button type="button" class="psg-link" :disabled="context.busy" @click="emit('unblock')">{{ $t('unblock') }}</button>
  </div>

  <div v-if="context.followUp" class="notice" role="status">
    <Icon icon="psg:bell" width="18" height="18" class="notice-icon" />
    <span class="notice-text">{{ context.followUp.state ? $t('followUpOverdue') : $t('followUpWaiting', { date: followUpDate }) }}</span>
    <button v-if="context.followUp.state" type="button" class="psg-link" :disabled="context.busy" @click="emit('follow-up', 3)">
      {{ $t('followUpWaitMore', { n: 3 }) }}
    </button>
    <button type="button" class="psg-link dim" :disabled="context.busy" @click="emit('follow-up', 0)">{{ $t('followUpStop') }}</button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'
import { Icon } from '@iconify/vue'
import { hasPerm } from '@/perm/perm.js'

const props = defineProps({
  email: { type: Object, required: true },
  context: { type: Object, required: true },
})
const emit = defineEmits(['reply-invite', 'receipt', 'unblock', 'follow-up'])
const { locale } = useI18n()

const REPLIES = [
  { status: 'ACCEPTED', label: 'inviteAccept' },
  { status: 'TENTATIVE', label: 'inviteTentative' },
  { status: 'DECLINED', label: 'inviteDecline' },
]

const invite = computed(() => props.context.invite)
const cancelled = computed(() => invite.value.cancelled || invite.value.method === 'CANCEL')
const canReply = computed(() => invite.value.method === 'REQUEST' && !!invite.value.organizer?.email && !props.email.isSpam && hasPerm('email:send'))

// { at } is a moment (shown in the reader's own time), { date } a whole day,
// { local } a time whose zone the file doesn't say.
const toDay = value => value ? dayjs(value.at ?? value.date ?? value.local) : null
const start = computed(() => toDay(invite.value?.start))
const when = computed(() => {
  if (!start.value) return ''
  const dayFormat = locale.value === 'en' ? 'ddd, MMM D, YYYY' : 'YYYY年M月D日 ddd'
  const end = toDay(invite.value.end)
  if (invite.value.start.date) {
    // An all-day event ends on the day after its last one.
    const last = end?.subtract(1, 'day')
    return last?.isAfter(start.value, 'day') ? `${start.value.format(dayFormat)} – ${last.format(dayFormat)}` : start.value.format(dayFormat)
  }
  const from = start.value.format(`${dayFormat} HH:mm`)
  if (!end) return from
  return `${from} – ${end.format(end.isSame(start.value, 'day') ? 'HH:mm' : `${dayFormat} HH:mm`)}`
})

const followUpDate = computed(() => dayjs(props.context.followUp.due).format(locale.value === 'en' ? 'MMM D' : 'M月D日'))
</script>

<style scoped lang="scss">
.invite {
  display: flex;
  gap: 18px;
  margin: 0 0 18px;
  padding: 18px;
  border-radius: var(--psg-radius-lg);
  background: var(--psg-card);
  color: var(--psg-text);
}
.invite-day {
  flex-shrink: 0;
  align-self: flex-start;
  width: 60px;
  padding: 7px 0 9px;
  border-radius: var(--psg-radius-md);
  background: var(--psg-surface);
  text-align: center;
  span { display: block; font-size: 12px; font-weight: 500; color: var(--psg-primary); }
  strong { display: block; font-size: 26px; line-height: 1.1; font-weight: var(--psg-title-weight); font-variant-numeric: tabular-nums; }
}
.invite-main { flex: 1; min-width: 0; }
.invite-title { margin: 0 0 4px; font-size: 16px; line-height: 1.35; font-weight: 600; overflow-wrap: anywhere; }
.invite-line { margin: 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.invite-line--quiet { color: var(--psg-text-secondary); }
.invite-cancelled { margin: 8px 0 0; font-size: 14px; font-weight: 500; color: var(--psg-danger); }
.is-cancelled .invite-title { text-decoration: line-through; }
.invite-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.invite-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--psg-radius-full);
  background: var(--psg-button);
  color: var(--psg-text);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  &:disabled { cursor: default; opacity: .6; }
  &.is-on { background: var(--psg-primary-muted); color: var(--psg-primary-hover); }
  @media (hover: hover) { &:hover:not(:disabled, .is-on) { background: var(--psg-button-hover); } }
}

.notice {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin: 0 0 18px;
  padding: 12px 16px;
  border-radius: var(--psg-radius-lg);
  background: var(--psg-card);
  color: var(--psg-text);
}
.notice-icon { flex-shrink: 0; color: var(--psg-text-secondary); }
.notice-text { flex: 1 1 200px; min-width: 0; font-size: 13px; line-height: 1.5; }
@media (max-width: 640px) {
  // The question gets the whole line, its answers sit together below it.
  .notice-text { flex-basis: calc(100% - 32px); }
  .notice-text + .psg-link { margin-left: 32px; }
}
</style>
