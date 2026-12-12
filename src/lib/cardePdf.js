import { toSimpleName } from './cardAnalysis'

// carde.io's decklists PDF (the admin's "Download decklists") read into Field
// Breakdown's input: one `4 Card Name - Version` list per deck, a blank line
// between. The PDF is ReportLab's: one deck per page, each page an ASCII85 +
// Flate stream of `(text) Tj` lines in WinAnsi, a header (deck title, player,
// event), a rule, then the cards. A long card name is cut short with "…", so
// it is completed from the card database.
// ponytail: reads this one layout, not PDFs in general; pdfjs-dist if carde.io
// changes its generator.
// WinAnsi is Latin-1 except 0x80-0x9F, spelled out here: Node 20's
// TextDecoder('windows-1252') leaves that range as control characters.
const HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'
const winAnsiChar = (b) => (b >= 0x80 && b <= 0x9f ? HIGH[b - 0x80] : String.fromCharCode(b))
const winAnsi = (bytes) => Array.from(new Uint8Array(bytes), winAnsiChar).join('')

function ascii85(text) {
  const src = text.replace(/\s/g, '').replace(/~>$/, '').replace(/z/g, '!!!!!')
  const out = []
  for (let i = 0; i < src.length; i += 5) {
    const group = src.slice(i, i + 5)
    let n = 0
    for (const ch of group.padEnd(5, 'u')) n = n * 85 + ch.charCodeAt(0) - 33
    out.push(...[n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].slice(0, group.length - 1))
  }
  return new Uint8Array(out)
}

const inflate = (bytes) => new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()

// A PDF string literal's escapes: \ddd is a WinAnsi byte, \( \) \\ themselves.
const unescape = (s) => s.replace(/\\(\d{1,3}|.)/g, (_, e) => (/\d/.test(e) ? winAnsiChar(parseInt(e, 8)) : e))

// The file's bytes → each page's card lines, the text under the header rule.
async function pdfDecks(bytes) {
  const file = winAnsi(bytes)
  const decks = []
  for (const [, stream] of file.matchAll(/\/ASCII85Decode \/FlateDecode[^>]*>>\s*stream\r?\n([\s\S]*?)endstream/g)) {
    const page = winAnsi(await inflate(ascii85(stream)))
    const list = page.slice(page.lastIndexOf(' l S'))
    decks.push([...list.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => unescape(m[1])).filter((line) => /^\d+ /.test(line)))
  }
  return decks.filter((d) => d.length)
}

export async function decklistsFromPdf(bytes, cards) {
  const complete = (line) => {
    if (!line.endsWith('…')) return line
    const [, count, name] = line.match(/^(\d+) (.*)…$/)
    const start = toSimpleName(name)
    return `${count} ${cards.find((c) => toSimpleName(c.fullName).startsWith(start))?.fullName ?? name}`
  }
  const decks = await pdfDecks(bytes)
  if (!decks.length) throw new Error('No decklists found in this file')
  return decks.map((d) => d.map(complete).join('\n')).join('\n\n')
}
