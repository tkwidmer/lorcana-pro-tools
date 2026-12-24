// The Decklist Inspector's derivations over matched decklist entries
// ({ key, name, count, card }, as decklistShared's resolveDeckList gives them).
import { cardInks } from './decklistShared'
import { VALID_INKS } from './inkColors'

export const COST_BUCKET_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9+']

export function inkableCounts(matchedEntries) {
  let inkable = 0
  let uninkable = 0
  for (const e of matchedEntries) {
    if (e.card.inkwell) inkable += e.count
    else uninkable += e.count
  }
  return { inkable, uninkable }
}

// Copies per cost (0 counts as 1, 9 and up together), each split by the
// card's first ink (steel when it has none). `inks` lists the inks present,
// in canonical order, and every bucket carries one segment per ink.
export function costCurve(matchedEntries) {
  const inksUsed = new Set()
  const curveBuckets = COST_BUCKET_LABELS.map(label => ({ label, total: 0, byInk: {} }))
  for (const e of matchedEntries) {
    const cost = e.card.cost ?? 0
    const idx = Math.min(Math.max(cost, 1), 9) - 1
    const ink = cardInks(e.card)[0] || 'steel'
    inksUsed.add(ink)
    curveBuckets[idx].total += e.count
    curveBuckets[idx].byInk[ink] = (curveBuckets[idx].byInk[ink] || 0) + e.count
  }
  const inks = VALID_INKS.filter(i => inksUsed.has(i))
  const buckets = curveBuckets.map(b => ({
    label: b.label,
    total: b.total,
    segments: inks.map(ink => ({ ink, value: b.byInk[ink] || 0 })),
  }))
  return { buckets, inks }
}

// The deck as generateDecklistShareImage's input, named by its inks.
export function shareImageInput(matchedEntries, inks) {
  return {
    deckName: inks.join(' / '),
    entries: matchedEntries.map(({ card, name, count }) => ({
      fullName: card.fullName,
      name,
      cost: card.cost,
      type: card.type,
      color: cardInks(card)[0],
      qty: count,
      imageUrl: card.images?.full,
      inkwell: card.inkwell,
    })),
  }
}
