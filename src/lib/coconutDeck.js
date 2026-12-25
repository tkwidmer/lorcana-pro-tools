// A [Format Coconut] deck's entries: the pure half of the deck builder. An
// entry is { fullName, name, version, cost, color, type, qty }, with `type`
// the effective type (Song apart from Action).
import { coconutDisplayName } from './coconutCards'
import { getEffectiveType } from './coconutCardFilters'
import { getCardLimit } from './coconutFormat'
import { resolveColors } from './inkColors'

// Cost 7+ all bucket together, matching the mana-curve convention used
// elsewhere in the app (DrawOddsPage's quest-pressure curves, etc.).
export const CURVE_BUCKETS = [1, 2, 3, 4, 5, 6, 7]

export function costBucket(cost) {
  const c = Math.max(1, cost ?? 1)
  return c >= 7 ? 7 : c
}

export function byCostThenName(a, b) {
  return (a.cost - b.cost) || a.fullName.localeCompare(b.fullName)
}

// Map<lowercase fullName, card>; the first printing of a name wins.
export function indexByFullName(cards) {
  const map = new Map()
  for (const c of cards) {
    if (c.fullName && !map.has(c.fullName.toLowerCase())) map.set(c.fullName.toLowerCase(), c)
  }
  return map
}

// LorcanaJSON's card image field isn't exercised the same way anywhere else
// in this repo, so this checks a few plausible shapes rather than assuming
// one exact key.
export function cardImageUrl(card) {
  if (!card) return null
  return card.images?.full || card.images?.large || card.images?.thumbnail || card.images?.small || card.imageUrl || null
}

export function deckEntry(card, qty, typeOf = getEffectiveType) {
  return {
    fullName: card.fullName,
    name: card.name,
    version: card.version,
    cost: card.cost,
    color: card.color,
    type: typeOf(card),
    qty,
  }
}

export function countCards(entries) {
  return entries.reduce((sum, e) => sum + e.qty, 0)
}

// One more copy of `card`, up to its limit in a deck built on `coconutCard`.
export function addCard(entries, card, coconutCard) {
  const idx = entries.findIndex(e => e.fullName.toLowerCase() === card.fullName.toLowerCase())
  if (idx === -1) return [...entries, deckEntry(card, 1)]
  if (entries[idx].qty >= getCardLimit(card, coconutCard)) return entries
  return entries.map((e, i) => (i === idx ? { ...e, qty: e.qty + 1 } : e))
}

// Sets a card's copies, clamped to its limit; zero or less removes it.
export function setCardQty(entries, fullName, qty, coconutCard) {
  if (qty <= 0) return entries.filter(e => e.fullName !== fullName)
  const limit = getCardLimit(entries.find(e => e.fullName === fullName), coconutCard)
  const clamped = Math.min(qty, limit)
  return entries.map(e => (e.fullName === fullName ? { ...e, qty: clamped } : e))
}

// { [type]: entries sorted by cost then name }
export function groupByType(entries) {
  const byType = {}
  for (const e of entries) {
    byType[e.type] = byType[e.type] ?? []
    byType[e.type].push(e)
  }
  for (const t of Object.keys(byType)) byType[t].sort(byCostThenName)
  return byType
}

// Copies per ink and per type, and the mana curve overall and for characters
// only (actions, items and locations skew the overall one low).
export function deckInsights(entries) {
  const inkCounts = {}
  const typeCounts = {}
  const curveAll = {}
  const curveChar = {}
  for (const e of entries) {
    const ink = resolveColors([e.color])[0]
    if (ink) inkCounts[ink] = (inkCounts[ink] ?? 0) + e.qty
    typeCounts[e.type] = (typeCounts[e.type] ?? 0) + e.qty
    const bucket = costBucket(e.cost)
    curveAll[bucket] = (curveAll[bucket] ?? 0) + e.qty
    if (e.type === 'Character') curveChar[bucket] = (curveChar[bucket] ?? 0) + e.qty
  }
  return { inkCounts, typeCounts, curveAll, curveChar }
}

// The deck a new build starts from: four copies of the Coconut card's base
// card when the card data has it.
export function newDeck({ id, coconutCard, inks, cardsByFullName, now }) {
  const baseCard = cardsByFullName.get(coconutCard.baseFullName.toLowerCase())
  return {
    id,
    name: coconutDisplayName(coconutCard),
    coconutCardId: coconutCard.id,
    inks,
    cards: baseCard ? [deckEntry(baseCard, 4)] : [],
    createdAt: now,
  }
}
