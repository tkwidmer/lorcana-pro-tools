import { toSimpleName } from './cardAnalysis'

// carde.io's decklists PDF (the admin's "Download decklists") read into Field
// Breakdown's input and the Stream Overlay panel's room: each deck's player
// and its `4 Card Name - Version` list. The PDF is ReportLab's: one deck per page, each page an ASCII85 +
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

// One `BT 1 0 0 1 x y Tm (text) Tj … ET` line: where it sits and its text.
// A character WinAnsi lacks (an emoji in a player's name) is drawn as a
// ZapfDingbats square in the middle of the line: it reads as U+FFFD here.
function lines(text, dingbats) {
  return [...text.matchAll(/BT 1 0 0 1 (\S+) (\S+) Tm (.*) ET/g)].map(([, x, y, body]) => ({
    x,
    y,
    text: [...body.matchAll(/(?:\/(F\d+) [^(]*)?\(((?:\\.|[^\\)])*)\) Tj/g)]
      .map(([, font, str]) => (font === dingbats ? '�'.repeat(unescape(str).length) : unescape(str))).join(''),
  }))
}

// A player's name as the PDF spells it, to match a name from elsewhere.
export const pdfName = (name) => Array.from(name, (ch) => (ch.length === 1 && (ch < '\u0080' || ch > '\u009f') && ch <= 'ÿ') || HIGH.includes(ch) ? ch : '�').join('')

// The file's bytes → { event, decks: [{ player, list }] }: per page the header's
// Player and Event values and the card lines under the header rule.
export async function roomFromPdf(bytes, cards) {
  const complete = (line) => {
    if (!line.endsWith('…')) return line
    const [, count, name] = line.match(/^(\d+) (.*)…$/)
    const start = toSimpleName(name)
    return `${count} ${cards.find((c) => toSimpleName(c.fullName).startsWith(start))?.fullName ?? name}`
  }
  const file = winAnsi(bytes)
  const dingbats = file.match(/\/BaseFont \/ZapfDingbats \/Name \/(F\d+)/)?.[1]
  const decks = []
  let event = ''
  for (const [, stream] of file.matchAll(/\/ASCII85Decode \/FlateDecode[^>]*>>\s*stream\r?\n([\s\S]*?)endstream/g)) {
    const page = winAnsi(await inflate(ascii85(stream)))
    const rule = page.lastIndexOf(' l S')
    const header = lines(page.slice(0, rule), dingbats)
    const value = (label) => {
      const at = header.find((l) => l.text === label)
      return header.find((l) => l.y === at?.y && l !== at)?.text ?? ''
    }
    const list = lines(page.slice(rule), dingbats).map((l) => l.text).filter((line) => /^\d+ /.test(line)).map(complete).join('\n')
    if (!list) continue
    decks.push({ player: value('Player:'), list })
    event = value('Event:')
  }
  if (!decks.length) throw new Error('No decklists found in this file')
  return { event, decks }
}
