import { ref } from 'vue'

const SEEN_KEY = 'psg-whats-new-seen'

// Newest first. Add an entry when bumping the version; a version without one
// updates silently.
export const RELEASE_NOTES = [
  {
    version: '3.5.0',
    date: '2026-12-23',
    items: [
      {
        icon: 'psg:shield',
        zh: { title: '两步验证', desc: '在设置的个人信息里开启，登录时再输入验证器 App 的验证码。' },
        'zh-Hant': { title: '兩步驗證', desc: '在設定的個人資料裡開啟，登入時再輸入驗證器 App 的驗證碼。' },
        en: { title: 'Two-step sign-in', desc: 'Turn it on under Settings, Profile. Signing in then also needs a code from your authenticator app.' },
      },
      {
        icon: 'psg:chat',
        zh: { title: '按对话合并', desc: '往来邮件在列表里合成一行，可以在设置里关闭。勾选多封后可以一起归档、加标签或标为垃圾邮件。' },
        'zh-Hant': { title: '按對話合併', desc: '往來郵件在清單裡合成一行，可以在設定裡關閉。勾選多封後可以一起封存、加標籤或標為垃圾郵件。' },
        en: { title: 'Conversations', desc: 'Replies share one row in the list; you can turn this off in Settings. Selected mail can be archived, labelled or marked as spam together.' },
      },
      {
        icon: 'psg:clock',
        zh: { title: '会议邀请和提醒', desc: '直接在邮件里接受或拒绝会议邀请；发信时可以设定几天没人回复就提醒你。' },
        'zh-Hant': { title: '會議邀請和提醒', desc: '直接在郵件裡接受或拒絕會議邀請；發信時可以設定幾天沒人回覆就提醒你。' },
        en: { title: 'Invitations and follow-ups', desc: 'Accept or decline an invitation inside the mail, and get reminded when nobody replies to yours.' },
      },
      {
        icon: 'psg:globe',
        zh: { title: '繁体中文和双语对照', desc: '语言选单新增繁体中文；翻译邮件时可以让原文和译文对照阅读。' },
        'zh-Hant': { title: '繁體中文和雙語對照', desc: '語言選單新增繁體中文；翻譯郵件時可以讓原文和譯文對照閱讀。' },
        en: { title: 'Traditional Chinese and bilingual reading', desc: 'Pick Traditional Chinese in the language menu, and read a translation together with its original.' },
      },
    ],
  },
  {
    version: '3.4.0',
    date: '2026-12-23',
    items: [
      {
        icon: 'psg:palette',
        zh: { title: '全新界面', desc: '邮箱铺在一幅手绘全景前，天色随早晚变化；没有打开邮件时就能看到它。' },
        en: { title: 'A new look', desc: 'The mailbox now lies in front of a drawn panorama whose sky follows the time of day. Close a mail to see it.' },
      },
      {
        icon: 'psg:all-mail',
        zh: { title: '导航移到左侧', desc: '发邮件、文件夹、标签、分组、模板、规则和管理页面都在同一列。' },
        en: { title: 'Navigation on the left', desc: 'Compose, folders, labels, groups, templates, rules and the admin pages are now in one column.' },
      },
      {
        icon: 'psg:filter',
        zh: { title: '列表内筛选', desc: '点列表上方的漏斗图标筛选当前文件夹；顶部搜索框仍搜索全部邮箱。' },
        en: { title: 'Filter a list', desc: 'Use the funnel above a list to filter that folder. The search box at the top still searches every mailbox.' },
      },
    ],
  },
  {
    version: '3.3.0',
    date: '2026-10-10',
    items: [
      {
        icon: 'psg:palette',
        zh: { title: '全新樱色主题', desc: '主色由橙色换成柔和的樱粉，浅色与深色模式均已适配。' },
        en: { title: 'New sakura theme', desc: 'The accent is now a soft sakura pink instead of orange, in both light and dark mode.' },
      },
      {
        icon: 'psg:clock',
        zh: { title: '稍后提醒', desc: '邮件可以先移出收件箱，到时间后自动回来并标为未读。' },
        en: { title: 'Snooze', desc: 'Move a mail out of the inbox and get it back, unread, at the time you pick.' },
      },
      {
        icon: 'psg:send',
        zh: { title: '发信更顺手', desc: '可以只填抄送或密送；漏写主题、忘了附件会先提醒；Ctrl+Enter 直接发送。' },
        en: { title: 'Smoother sending', desc: 'Send with only Cc or Bcc, get a nudge for a missing subject or attachment, and press Ctrl+Enter to send.' },
      },
    ],
  },
]

export const whatsNewVisible = ref(false)

export function currentNotes() {
  return RELEASE_NOTES.find(n => n.version === __APP_VERSION__) || null
}

function readSeen() {
  try { return localStorage.getItem(SEEN_KEY) } catch { return null }
}

export function markWhatsNewSeen() {
  try { localStorage.setItem(SEEN_KEY, __APP_VERSION__) } catch {}
}

// Opens once per version that has notes. Installs that predate this feature
// have no stored version, so a missing key counts as "not seen yet" rather
// than a first install: they are the ones this dialog is for.
export function showWhatsNewIfUpdated() {
  if (readSeen() !== __APP_VERSION__ && currentNotes()) whatsNewVisible.value = true
  else markWhatsNewSeen()
}

export function openWhatsNew() {
  if (currentNotes()) whatsNewVisible.value = true
}
