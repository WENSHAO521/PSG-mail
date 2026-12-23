import { reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { emailContext, emailFollowUp, emailInviteReply, emailReceipt, emailUnsubscribe } from '@/request/email.js'
import { ruleBlock, ruleDelete } from '@/request/rule.js'
import { undoToast } from '@/utils/undo-toast.js'

const EMPTY = { thread: [], canBlock: false, blockedRuleId: null, followUp: null, unsubscribe: null, receipt: null, invite: null }

// What surrounds the opened mail besides its body — the conversation,
// invitation, read-receipt request, unsubscribe link, block and follow-up —
// loaded in one request per opened mail, with the actions on it.
export function useMailContext(email) {
  const { t } = useI18n()
  const context = reactive({ ...EMPTY, busy: false })

  const isOpen = id => email.value?.emailId === id

  watch(() => email.value?.emailId, async id => {
    Object.assign(context, EMPTY, { busy: false })
    if (!id) return
    try {
      const data = await emailContext(id)
      if (isOpen(id)) Object.assign(context, data)
    } catch {
      // The mail itself is readable without any of this.
    }
  }, { immediate: true })

  const done = message => ElMessage({ message, type: 'success', plain: true })

  // One action at a time; its result is dropped once another mail is open.
  async function act(request, apply) {
    const id = email.value?.emailId
    if (!id || context.busy) return
    context.busy = true
    try {
      const data = await request(id)
      if (isOpen(id)) apply(data)
    } catch {
      // The request layer has already shown why.
    } finally {
      if (isOpen(id)) context.busy = false
    }
  }

  const replyInvite = status => act(id => emailInviteReply(id, status), data => {
    context.invite.reply = data.reply
    done(t('inviteReplySent'))
  })

  const answerReceipt = send => act(id => emailReceipt(id, send), data => {
    context.receipt.state = data.state
    if (send) done(t('receiptSent'))
  })

  async function unsubscribe() {
    const sender = email.value.name || email.value.sendEmail
    try {
      await ElMessageBox.confirm(t('unsubscribeConfirm', { sender }), t('unsubscribe'), {
        confirmButtonText: t('unsubscribe'), cancelButtonText: t('cancel'),
      })
    } catch { return }
    await act(emailUnsubscribe, data => {
      if (data.done) {
        context.unsubscribe.done = true
        done(t('unsubscribeDone'))
        return
      }
      // Opened from this second click: a tab opened after a request is
      // blocked by browsers as a pop-up.
      ElMessageBox.confirm(t('unsubscribeOnSite', { host: new URL(data.url).host }), t('unsubscribe'), {
        confirmButtonText: t('unsubscribeOpen'), cancelButtonText: t('cancel'),
      }).then(() => window.open(data.url, '_blank', 'noopener,noreferrer')).catch(() => {})
    })
  }

  const unblock = () => act(() => ruleDelete(context.blockedRuleId), () => {
    context.blockedRuleId = null
    done(t('unblockDone'))
  })

  const block = () => act(() => ruleBlock(email.value.sendEmail), rule => {
    context.blockedRuleId = rule.id
    // Another mail may be open by the time Undo is clicked.
    undoToast(t('blockDone', { email: email.value.sendEmail }), t('undo'), async () => {
      try {
        await ruleDelete(rule.id)
        if (context.blockedRuleId === rule.id) context.blockedRuleId = null
        done(t('unblockDone'))
      } catch {
        // The request layer has already shown why.
      }
    })
  })

  // days: 0 cancels the reminder.
  const setFollowUp = days => act(id => emailFollowUp(id, days), data => {
    context.followUp = data
    email.value.followUp = data
    done(days ? t('followUpSet', { n: days }, days) : t('followUpCancelled'))
  })

  return { context, replyInvite, answerReceipt, unsubscribe, block, unblock, setFollowUp }
}
