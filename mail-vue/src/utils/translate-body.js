// Puts a translation into a mail body, in place of the original or below it.

// Text nodes worth sending to the translator: visible, with at least one letter.
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'TEMPLATE', 'CODE'])
export function translatableTextNodes(root) {
  const nodes = []
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
        if (SKIP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT
      }
      return /\p{L}/u.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    }
  })
  while (walker.nextNode()) nodes.push(walker.currentNode)
  return nodes
}

export const translatableLines = text => String(text || '').split('\n')
  .map((line, index) => ({ line, index })).filter(({ line }) => /\p{L}/u.test(line))

// Keeps the original's own leading/trailing whitespace so inline spacing survives.
const keepSpace = (original, translation) => original.match(/^\s*/)[0] + translation + original.match(/\s*$/)[0]

const BLOCKS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BODY', 'CENTER', 'DD', 'DIV', 'DT', 'FIGCAPTION', 'FOOTER',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'LI', 'MAIN', 'P', 'PRE', 'SECTION', 'TD', 'TH'])
const blockOf = node => { let el = node.parentElement; while (el.parentElement && !BLOCKS.has(el.tagName)) el = el.parentElement; return el }

// A run is the text of one paragraph or line: links and bold inside it are
// separate text nodes, but their translation is shown as one sentence.
function appendBelow(doc, nodes, translations) {
  const breaks = [...doc.body.querySelectorAll('br')]
  const hasBreakBetween = (a, b) => breaks.some(br =>
    (a.compareDocumentPosition(br) & 4) && (br.compareDocumentPosition(b) & 4))
  const runs = []
  nodes.forEach((node, i) => {
    const block = blockOf(node)
    const last = runs.at(-1)
    const text = keepSpace(node.nodeValue, translations[i] || '')
    if (last?.block === block && !hasBreakBetween(last.node, node)) { last.text += text; last.node = node }
    else runs.push({ block, node, text })
  })
  for (const { block, node, text } of runs) {
    if (!text.trim()) continue
    const span = doc.createElement('span')
    span.textContent = text.trim()
    span.setAttribute('style', 'display:block;margin:2px 0 6px;opacity:.7')
    let after = node
    while (after.parentNode !== block) after = after.parentNode
    // Closing punctuation belongs to the original line.
    for (let next = after.nextSibling; next && next.tagName !== 'BR' && !BLOCKS.has(next.tagName); next = next.nextSibling) {
      if (/\p{L}/u.test(next.textContent)) break
      after = next
    }
    after.after(span)
    // The span is a block, so a line break right after it would leave a gap.
    if (span.nextSibling?.tagName === 'BR') span.nextSibling.remove()
  }
}

export function translateHtml(html, translations, bilingual) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const nodes = translatableTextNodes(doc.body)
  if (bilingual) appendBelow(doc, nodes, translations)
  else nodes.forEach((node, i) => { if (translations[i]) node.nodeValue = keepSpace(node.nodeValue, translations[i]) })
  return doc.documentElement.outerHTML
}

export function translateLines(text, translations, bilingual) {
  const lines = String(text || '').split('\n')
  translatableLines(text).forEach(({ line, index }, i) => {
    if (!translations[i]) return
    lines[index] = bilingual ? `${line}\n${translations[i]}\n` : keepSpace(line, translations[i])
  })
  return lines.join('\n')
}
