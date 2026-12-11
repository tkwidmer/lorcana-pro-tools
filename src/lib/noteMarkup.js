// Coaching Log notes: plain text with light, Discord-style marks. parseNotes()
// turns the text into a tree that NoteText renders as React elements, so note
// text never becomes HTML. The three edit helpers are the NoteEditor toolbar:
// each takes the textarea's text and selection and returns the new
// `{ text, start, end }`.
//
//   **bold**   *italic*   [text](https://link)   a bare https:// link
//   "- " at the start of a line is a bullet; a blank line starts a new
//   paragraph; any other line break is kept.

// A bare link stops before trailing punctuation, so "see https://x.y." works.
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g

// Inline nodes: a string, { type: 'strong' | 'em', children } or
// { type: 'link', href, text }.
function parseInline(text) {
  const nodes = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) nodes.push(text.slice(last, m.index))
    if (m[1] !== undefined) nodes.push({ type: 'strong', children: parseInline(m[1]) })
    else if (m[2] !== undefined) nodes.push({ type: 'em', children: parseInline(m[2]) })
    else nodes.push({ type: 'link', href: m[4] ?? m[5], text: m[3] ?? m[5] })
    last = m.index + m[0].length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

// Blocks: { type: 'p', lines: inline[][] } or { type: 'ul', items: inline[][] }.
export function parseNotes(text) {
  const blocks = []
  let open = null
  for (const line of text.split('\n')) {
    if (line.trim() === '') { open = null; continue }
    const bullet = line.startsWith('- ')
    const type = bullet ? 'ul' : 'p'
    if (open?.type !== type) {
      open = bullet ? { type, items: [] } : { type, lines: [] }
      blocks.push(open)
    }
    if (bullet) open.items.push(parseInline(line.slice(2)))
    else open.lines.push(parseInline(line))
  }
  return blocks
}

function replaceRange(text, start, end, insert) {
  return text.slice(0, start) + insert + text.slice(end)
}

// Wrap the selection in `mark`; with nothing selected, insert `placeholder`
// wrapped and selected, ready to type over.
export function wrapSelection(text, start, end, mark, placeholder) {
  const inner = text.slice(start, end) || placeholder
  return {
    text: replaceRange(text, start, end, mark + inner + mark),
    start: start + mark.length,
    end: start + mark.length + inner.length,
  }
}

// Turn the selection into a link's text and select the address to type over.
export function insertLink(text, start, end) {
  const label = text.slice(start, end) || 'link text'
  const urlStart = start + label.length + 3
  return { text: replaceRange(text, start, end, `[${label}](https://)`), start: urlStart, end: urlStart + 'https://'.length }
}

// Make every line the selection touches a bullet.
export function bulletLines(text, start, end) {
  const from = text.lastIndexOf('\n', start - 1) + 1
  const out = text.slice(from, end).split('\n').map(l => (l.startsWith('- ') ? l : `- ${l}`)).join('\n')
  return { text: replaceRange(text, from, end, out), start: from + out.length, end: from + out.length }
}
