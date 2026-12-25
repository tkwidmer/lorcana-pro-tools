// Shared between DecklistInspectorPage (the editable tool) and
// DecklistOverlayPage (the read-only OBS Browser Source view) so the two
// stay visually identical without duplicating the grouping/encoding logic.
import { INK_HEX, INK_TEXT_ON, resolveColors } from './inkColors'
import { parseDeckList } from './parseDeckList'
import { toSimpleName } from './cardAnalysis'

export const BUCKET_ORDER = ['Character', 'Action', 'Item', 'Location']
export const BUCKET_LABEL = {
  Character: 'Characters',
  Action: 'Actions / Songs',
  Item: 'Items',
  Location: 'Locations',
}

// Round-trips a decklist through a URL param so an OBS Browser Source (which
// has its own isolated storage, separate from the tab you edit in) can load
// it directly via the overlay link.
export function encodeDeckParam(text) {
  try { return btoa(encodeURIComponent(text)) } catch { return '' }
}

export function decodeDeckParam(param) {
  try { return decodeURIComponent(atob(param)) } catch { return null }
}

export function inkFill(colors) {
  const hexes = colors.map(c => INK_HEX[c]).filter(Boolean)
  if (hexes.length === 0) return { background: '#9ca3af' }
  if (hexes.length === 1) return { background: hexes[0] }
  return { background: `linear-gradient(90deg, ${hexes[0]} 0%, ${hexes[0]} 48%, ${hexes[1]} 52%, ${hexes[1]} 100%)` }
}

export function textColorFor(colors) {
  const first = colors[0]
  return INK_TEXT_ON[first] || '#ffffff'
}

// Pasted decklist text → one entry per line, matched to a card by simplified
// name; `card` is undefined for a line no card matches. `cardIndex` is
// buildCardIndex(cards).
export function resolveDeckList(text, cardIndex) {
  return parseDeckList(text)
    .map(({ name, count }) => ({ key: name, name, count, card: cardIndex.get(toSimpleName(name)) }))
}

// The entries the Inspector, its overlay and the Stream Overlay render:
// resolveDeckList with the unmatched lines dropped.
export function matchDeckList(text, cardIndex) {
  return resolveDeckList(text, cardIndex).filter(e => e.card)
}

// Groups matched decklist entries into the 4 card-type buckets, sorted by
// cost then name within each.
export function buildBuckets(matchedEntries) {
  const map = { Character: [], Action: [], Item: [], Location: [] }
  for (const entry of matchedEntries) {
    const type = entry.card.type
    if (map[type]) map[type].push(entry)
  }
  for (const type of Object.keys(map)) {
    map[type].sort((a, b) => (a.card.cost ?? 0) - (b.card.cost ?? 0) || a.name.localeCompare(b.name))
  }
  return map
}

// A card's inks, canonical: LorcanaJSON gives dual-ink cards a `colors` array
// and every card a `color` string.
export function cardInks(card) {
  return resolveColors(card.colors?.length ? card.colors : [card.color])
}

export function countCopies(entries) {
  return entries.reduce((sum, e) => sum + e.count, 0)
}
