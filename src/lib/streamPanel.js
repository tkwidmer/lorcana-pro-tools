// What only the Stream Overlay control panel derives from a table's row: the
// patch behind each show / hide toggle and hotkey, and the lines and options
// its cards read off the row and the linked event.

import { parseDeckList } from './parseDeckList'
import { matchDeckList } from './decklistShared'
import { SLOT_OFF, activeRoundLabel } from './streamOverlay'
import { metaSlices } from './streamMeta'

// Shows or hides one thing in the slot over the gameplay cam, hiding the
// others: a `*_shown` column flips, and `deck_shown` goes to `side` or back to
// 0 when that side's deck is the one showing.
export function slotTogglePatch(row, column, side) {
  const value = column === 'deck_shown' ? (row.deck_shown === side ? 0 : side) : !row[column]
  return { ...SLOT_OFF, [column]: value }
}

// The column patch for a toggle hotkey (hotkeyAction), or null when the row
// has nothing to show for it; also null for the keys that aren't a column
// write (scores, next game, featured cards off).
export function hotkeyPatch(action, row) {
  if (action.toggleMode) return { mode: row.mode === 'break' ? 'live' : 'break' }
  if (action.toggleDeck) return slotTogglePatch(row, 'deck_shown', action.toggleDeck)
  if (action.toggleCard) return row.player_card ? slotTogglePatch(row, 'card_shown') : null
  if (action.toggleMeta) return metaSlices(row.meta_text, row.meta_players) ? slotTogglePatch(row, 'meta_shown') : null
  if (action.toggleMatchups) return row.matchups ? slotTogglePatch(row, 'matchups_shown') : null
  if (action.toggleStandings) return row.standings ? slotTogglePatch(row, 'standings_shown') : null
  return null
}

// The Break screen card's choices: the `break_panel` value, its label, whether
// the row holds anything for it, and what it holds.
export function breakPanelOptions(row) {
  const meta = metaSlices(row.meta_text, row.meta_players)
  return [
    { value: '', label: 'Pairing', available: true, sub: '' },
    { value: 'standings', label: 'Standings', available: Boolean(row.standings), sub: row.standings ? `after ${row.standings.round} · ${row.standings.players} players` : 'none sent' },
    { value: 'bracket', label: 'Bracket', available: Boolean(row.bracket), sub: row.bracket ? `${row.bracket.phase} · ${row.bracket.rounds.length} rounds` : 'none sent' },
    { value: 'meta', label: 'Metagame', available: Boolean(meta), sub: meta ? `${meta.slices.length} ink pairs` : 'nothing typed' },
    { value: 'matchups', label: 'Matchups', available: Boolean(row.matchups), sub: row.matchups ? `through ${row.matchups.round} · ${row.matchups.pairs.length} ink pairs` : 'none sent' },
  ]
}

// The linked event as the Event card names it: event, active round (of the
// Swiss total), field size.
export function linkedEventLine(structure) {
  const round = structure.activeRoundId ? activeRoundLabel(structure) : 'Not started'
  const ofRounds = structure.activePhaseType === 'SWISS' ? ` of ${structure.totalSwissRounds}` : ''
  return `${structure.eventName} · ${round}${ofRounds} · ${structure.startingPlayerCount ?? '?'} players`
}

// A table's three links. Only the controller's carries the key.
export function tableLinks(origin, row) {
  return {
    overlay: `${origin}/stream-overlay/view?table=${row.id}`,
    control: `${origin}/stream-overlay/control?table=${row.id}&key=${row.controller_key}`,
    notes: `${origin}/stream-overlay/notes?table=${row.id}`,
  }
}

// How a pasted decklist matched the card database: whether any card did, and
// the line under the box.
export function decklistStatus(text, cardIndex) {
  const matched = matchDeckList(text, cardIndex)
  const unmatched = parseDeckList(text).length - matched.length
  const copies = matched.reduce((s, e) => s + e.count, 0)
  const line = text.trim()
    ? `${copies} cards matched${unmatched ? ` · ${unmatched} line${unmatched === 1 ? '' : 's'} not recognised` : ''}`
    : 'No decklist'
  return { hasCards: matched.length > 0, line }
}
