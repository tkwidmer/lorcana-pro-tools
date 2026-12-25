// Worlds Hub match helpers: a Worlds match belongs to the format its phase
// plays, and its players' inks are those of their decks for that format
// (pure). `byFormat` is { sealed, core, infinity }, each a Map of player id
// (string) to that player's deckSummary().
import { casterNotesPath } from './streamOverlay'
import { WORLDS_EVENT_ID, WORLDS_FORMATS, withDeckInks } from './worldsHub'

// The format (a WORLDS_FORMATS entry) a match's phase plays.
export const formatOfMatch = (match) => WORLDS_FORMATS.find((f) => f.phases.includes(match.phase_name))

// Player id => deck inks, from a format's decks: what withDeckInks() takes.
export const deckInksById = (decks) => new Map([...decks].map(([id, deck]) => [id, deck.inks]))

// Every match with each player's inks for the format its phase plays, in
// format order.
export function pairingMatches(matches, byFormat) {
  return WORLDS_FORMATS.flatMap((f) => withDeckInks(matches.filter((m) => f.phases.includes(m.phase_name)), deckInksById(byFormat[f.key])))
}

// Caster notes for a Worlds match, with both players' decks for the format
// that round plays. `recordOf(playerId)` is each side's current record.
export function worldsNotesPath(p1, p2, match, byFormat, recordOf) {
  const decks = byFormat[formatOfMatch(match).key]
  return casterNotesPath(p1, p2, recordOf, 'Disney Lorcana World Championship 2026', WORLDS_EVENT_ID,
    [p1, p2].map((r) => decks.get(String(r.player.id))?.id))
}
