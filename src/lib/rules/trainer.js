// Rules Trainer, "What changed" drill: quiz cards built from the rules whose
// wording changed between two versions of a document, and the spaced
// repetition that decides which cards a round holds. Pure; the page does the
// loading and the localStorage I/O.

// A change is quizzed only if it survives two checks:
// 1. Its words differ. Case, punctuation, quote style and whitespace are
//    ignored, so "shift" → "Shift", ' → ’ and a dropped comma make no card.
// 2. Both wordings are at least MIN_LENGTH characters, which drops section
//    headings: too short to tell apart on anything but memory of the title.
const MIN_LENGTH = 40

function words(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean)
}

export function isTrivialChange({ oldText, newText }) {
  if (Math.min((oldText || '').length, (newText || '').length) < MIN_LENGTH) return true
  return words(oldText).join(' ') === words(newText).join(' ')
}

// The two wordings cut down to where they differ, with CONTEXT words kept on
// each side, so a one-word change in a long rule is not a spot-the-difference
// puzzle. The answer shows the full rule.
const CONTEXT = 20

export function excerpts(oldText, newText) {
  const a = oldText.split(' ')
  const b = newText.split(' ')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const from = Math.max(0, start - CONTEXT)
  const cut = list => {
    const to = Math.min(list.length, list.length - end + CONTEXT)
    return (from > 0 ? '… ' : '') + list.slice(from, to).join(' ') + (to < list.length ? ' …' : '')
  }
  return { old: cut(a), current: cut(b) }
}

// `diff` is loadVersionDiff()'s result. Only `changed` rules make cards: an
// added or removed rule has no second wording to choose against.
export function buildCards(diff) {
  return (diff?.changed || [])
    .filter(change => !isTrivialChange(change))
    .map(({ id, oldText, newText }) => ({ id, oldText, newText, ...excerpts(oldText, newText) }))
}

// --- Seeded order ---------------------------------------------------------

function hashSeed(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Fisher-Yates on a copy; the same seed string always gives the same order.
export function shuffle(items, seed) {
  const rng = mulberry32(hashSeed(String(seed)))
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// The card's two wordings in a seeded order.
export function cardOptions(card, seed) {
  return shuffle(
    [{ text: card.current, isCurrent: true }, { text: card.old, isCurrent: false }],
    `${seed}:${card.id}`,
  )
}

// --- Spaced repetition: Leitner boxes over rounds --------------------------
//
// progress = { round, cards: { [id]: { box, round } } }. A card with no entry
// is new. A right answer moves a card up a box (to MAX_BOX), a miss sends it
// back to box 1. Box b comes up every 2^(b-1) rounds: box 1 every round, box 2
// every second, box 3 every fourth. `round` on a card is the round it was last
// answered in, so it is not asked twice in one round.
export const MAX_BOX = 3

export const emptyProgress = () => ({ round: 0, cards: {} })

export function isDue(entry, round) {
  if (!entry) return true
  return entry.round !== round && round % 2 ** (entry.box - 1) === 0
}

export function dueCards(cards, progress) {
  return cards.filter(card => isDue(progress.cards[card.id], progress.round))
}

export function answer(progress, id, correct) {
  const box = correct ? Math.min(MAX_BOX, (progress.cards[id]?.box || 1) + 1) : 1
  return { ...progress, cards: { ...progress.cards, [id]: { box, round: progress.round } } }
}

// The next round that has a card due. Every 2^(MAX_BOX-1)th round holds every
// card, so the loop ends.
export function nextRound(cards, progress) {
  if (!cards.length) return progress
  let next = { ...progress, round: progress.round + 1 }
  while (!dueCards(cards, next).length) next = { ...next, round: next.round + 1 }
  return next
}

// For the round summary and the header counts.
export function progressCounts(cards, progress) {
  const entries = cards.map(card => progress.cards[card.id]).filter(Boolean)
  const thisRound = entries.filter(e => e.round === progress.round)
  return {
    answered: thisRound.length,
    missed: thisRound.filter(e => e.box === 1).length,
    learned: entries.filter(e => e.box === MAX_BOX).length,
  }
}
