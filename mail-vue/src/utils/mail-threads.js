// Which mails answer each other: they name one another in Message-ID,
// In-Reply-To or References.
const messageIds = mail => `${mail.messageId || ''} ${mail.inReplyTo || ''} ${mail.relation || ''}`.match(/[^<>\s,]+@[^<>\s,]+/g) || []

// Map of newest emailId → every mail of that conversation.
export function groupThreads(mails) {
  const parent = new Map()
  const find = key => {
    let root = key
    while (parent.get(root) !== root) root = parent.get(root)
    while (parent.get(key) !== root) { const next = parent.get(key); parent.set(key, root); key = next }
    return root
  }
  const add = key => { if (!parent.has(key)) parent.set(key, key) }

  for (const mail of mails) {
    add(mail.emailId)
    for (const id of messageIds(mail)) {
      add(id)
      parent.set(find(id), find(mail.emailId))
    }
  }

  const byRoot = new Map()
  for (const mail of mails) {
    const root = find(mail.emailId)
    if (byRoot.has(root)) byRoot.get(root).push(mail)
    else byRoot.set(root, [mail])
  }
  return new Map([...byRoot.values()].map(list => [Math.max(...list.map(mail => mail.emailId)), list]))
}
