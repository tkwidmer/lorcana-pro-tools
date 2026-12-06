// The Disney Lorcana World Championship 2026 on Play Hub: one main event
// (standings, matches, every round of every format) plus one deck-submission
// event per other format. Each event's registrations carry a public deck_id
// per player, joined to the main event's results by RPH user id (a
// registration's user.id is a match or standings row's player.id).
import { resolveColors } from './inkColors'
import { matchResultForPlayer, projectCut } from './tournamentApi'
import { assignArchetype, countsFromPasted, fieldCardIds } from './deckDoctor'
import { toSimpleName } from './cardAnalysis'

export const WORLDS_EVENT_ID = '1294131'

// Which main-event phases play which format, in event order, from the
// published schedule (Fri: Super Sealed ×3 rounds, Core ×4; Sat: Infinity ×4,
// then the Core top 8). `swiss` is the format's Swiss phase. Matches carry
// their phase's `phase_name`. `queue` is the duels.ink queue whose named
// archetypes the format's decks are matched to (Sealed has none).
export const WORLDS_FORMATS = [
  { key: 'sealed', label: 'Super Sealed', eventId: '1298647', phases: ['Phase 1'], swiss: 'Phase 1' },
  { key: 'core', label: 'Core', eventId: '1294131', phases: ['Phase 2', 'Phase 4', 'Finals'], swiss: 'Phase 2', queue: 'core-bo1' },
  { key: 'infinity', label: 'Infinity', eventId: '1294133', phases: ['Phase 3'], swiss: 'Phase 3', queue: 'infinity-bo1' },
]

export const WORLDS_TOP_CUT = 8

// The Top 8 line from the live standings: projectCut() over the rounds still
// to play, as records (points = 3 a win + 1 a draw). `safe` is the lowest
// record sure to make it, `bubble` the record the line falls on, with about
// how many of its `players` get the `spots`. Null once Swiss is over.
export function cutLine(standings, swissRoundsRemaining, totalSwissRounds) {
  if (!swissRoundsRemaining) return null
  const { lockPoints, bubblePoints, bubbleSpots, bubblePlayers } = projectCut(standings, WORLDS_TOP_CUT, swissRoundsRemaining)
  const record = (p) => {
    const wins = Math.floor(p / 3)
    const draws = p % 3
    return `${wins}-${totalSwissRounds - wins - draws}${draws ? `-${draws}` : ''}`
  }
  return {
    safe: lockPoints === null ? null : record(lockPoints),
    bubble: bubbleSpots ? record(bubblePoints) : null,
    spots: bubbleSpots,
    players: bubblePlayers,
  }
}

// Players with an official player card at /worlds/cards/<RPH user id>.jpg
// (name and flag, shown in the drill-in) and a headshot cropped from it at
// /worlds/photos/<RPH user id>.jpg (standings rows), matched to the roster by name. Carlos Franco
// is "Junior F" (CarlGoBoom), David Solberg "Dave S" (Attackfortwo) and Luke
// Goodwin "Luke v" (vVonderland), Marfin Schlusche "Martin S", Zhen Ji
// "JIANIAN W" (CharlesWang) and Zhuzhao "Hao Z" (real G).
export const WORLDS_PHOTO_IDS = new Set([
  41871, 22772, 7157, 23822, 7566, 29320, 227959, 42681, 7337, 74838, 15193, 31078,
  20766, 37302, 41843, 603373, 30715, 42490, 8999, 38899, 20329, 41853, 29008, 11933, 6809, 265940,
  18546, 29739, 603406, 595851, 8730, 242285, 7644, 39634, 30812, 41528, 242283, 603407,
])

// A Play Hub deck → { id, inks, cards: [{ name, count }] }. The deck's
// `descriptor.values` are its inks (three or more in Sealed).
export function deckSummary(deck) {
  return {
    id: deck.id,
    inks: resolveColors(deck.descriptor.values),
    cards: deck.sections
      .filter((s) => s.section_type === 'main')
      .flatMap((s) => s.cards.map((c) => ({ name: c.card.display_name, count: c.quantity }))),
  }
}

// Matches with each player's deck inks for one format stamped on as the
// deck_descriptor_label RPH puts on matches at events that show descriptors
// (Worlds doesn't), so tournamentInks.js and the Metagame, Matchups and
// Conversion views read them unchanged. `inksById`: player id (string) → inks.
export function withDeckInks(matches, inksById) {
  return matches.map((m) => ({
    ...m,
    player_match_relationships: m.player_match_relationships.map((rel) => {
      const inks = inksById.get(String(rel.player?.id))
      return {
        ...rel,
        user_event_status: { ...rel.user_event_status, deck_descriptor_label: inks ? { parts: [{ value: inks.join(',') }] } : null },
      }
    }),
  }))
}

// The cards across `decks` (deckSummary()s), most-played first: how many
// decks run each and their total copies.
export function cardUsage(decks) {
  const rows = new Map()
  for (const deck of decks) {
    for (const { name, count } of deck.cards) {
      if (!rows.has(name)) rows.set(name, { name, decks: 0, copies: 0 })
      const row = rows.get(name)
      row.decks++
      row.copies += count
    }
  }
  return [...rows.values()].sort((a, b) => b.decks - a.decks || b.copies - a.copies || a.name.localeCompare(b.name))
}

// The field by ink combination from the decklists alone (before any match):
// [{ key, inks, players }], most played first.
export function deckField(decks) {
  const rows = new Map()
  for (const { inks } of decks) {
    const key = inks.join('/')
    if (!rows.has(key)) rows.set(key, { key, inks, players: 0 })
    rows.get(key).players++
  }
  return [...rows.values()].sort((a, b) => b.players - a.players || a.key.localeCompare(b.key))
}

// Each deck's duels.ink archetype name, or null below Deck Doctor's 50%
// overlap: Map<player id, name | null>. `stats` is the queue's
// /api/stats/meta response, `cards` LorcanaJSON's, `cardIndex` buildCardIndex's.
export function deckArchetypes(stats, decks, cards, cardIndex) {
  const known = fieldCardIds(stats)
  const out = new Map()
  for (const [id, deck] of decks) {
    const entries = deck.cards.map((c) => ({ card: cardIndex.get(toSimpleName(c.name)), count: c.count })).filter((e) => e.card)
    out.set(id, assignArchetype(stats, deck.inks, countsFromPasted(entries, cards, known))?.name ?? null)
  }
  return out
}

// The field by archetype: { key, name (null: no archetype), inks, players,
// share, wins, losses, draws }, most played first. Records count finished
// matches between two decks of different archetypes (mirrors left out).
const archetypeKeyOf = (decks, archetypes) => (id) => archetypes.get(id) ?? `other:${decks.get(id).inks.join('/')}`

export function archetypeField(decks, archetypes, matches) {
  const keyOf = archetypeKeyOf(decks, archetypes)
  const rows = new Map()
  for (const [id, deck] of decks) {
    const key = keyOf(id)
    if (!rows.has(key)) rows.set(key, { key, name: archetypes.get(id) ?? null, inks: deck.inks, players: 0, wins: 0, losses: 0, draws: 0 })
    rows.get(key).players++
  }
  for (const m of matches) {
    const [a, b] = m.player_match_relationships.map((r) => String(r.player?.id))
    if (!decks.has(a) || !decks.has(b) || keyOf(a) === keyOf(b)) continue
    const { result } = matchResultForPlayer(m, m.player_match_relationships[0].player.id)
    const [ra, rb] = [rows.get(keyOf(a)), rows.get(keyOf(b))]
    if (result === 'WIN') { ra.wins++; rb.losses++ }
    else if (result === 'LOSS') { ra.losses++; rb.wins++ }
    else if (result === 'DRAW') { ra.draws++; rb.draws++ }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, share: r.players / decks.size }))
    .sort((x, y) => y.players - x.players || (x.name === null) - (y.name === null) || x.key.localeCompare(y.key))
}

// Archetype-vs-archetype records, keyed like archetypeField()'s rows:
// cells.get(`${row}|${col}`) is { wins, losses, draws } for the row's decks
// against the column's, over finished matches. The diagonal counts mirrors once.
export function archetypeMatrix(decks, archetypes, matches) {
  const keyOf = archetypeKeyOf(decks, archetypes)
  const cells = new Map()
  const add = (row, col, field) => {
    const k = `${row}|${col}`
    if (!cells.has(k)) cells.set(k, { wins: 0, losses: 0, draws: 0 })
    cells.get(k)[field]++
  }
  const FIELD = { WIN: 'wins', LOSS: 'losses', DRAW: 'draws' }
  const FLIP = { wins: 'losses', losses: 'wins', draws: 'draws' }
  for (const m of matches) {
    const [a, b] = m.player_match_relationships.map((r) => String(r.player?.id))
    if (!decks.has(a) || !decks.has(b)) continue
    const field = FIELD[matchResultForPlayer(m, m.player_match_relationships[0].player.id).result]
    if (!field) continue
    add(keyOf(a), keyOf(b), field)
    if (keyOf(a) !== keyOf(b)) add(keyOf(b), keyOf(a), FLIP[field])
  }
  return cells
}

// True once some round of `matches` has every match decided (a winner, a
// draw, a bye or an assigned loss): before that a win rate is a handful of
// early reports.
export function hasFinishedRound(matches) {
  const open = new Set(matches
    .filter((m) => matchResultForPlayer(m, m.player_match_relationships[0]?.player?.id).result === 'IN PROGRESS')
    .map((m) => m.round_number))
  return matches.some((m) => !open.has(m.round_number))
}

// A player's record in each format's Swiss rounds: { sealed: { wins, losses,
// draws }, ... }, a format with no finished match left out. A bye counts as a
// win (it scores as one); unfinished matches are skipped.
export function swissRecords(matches, playerId) {
  const out = {}
  for (const f of WORLDS_FORMATS) {
    const rec = { wins: 0, losses: 0, draws: 0 }
    for (const m of matches) {
      if (m.phase_name !== f.swiss || !m.player_match_relationships.some((r) => r.player?.id === playerId)) continue
      const { result } = matchResultForPlayer(m, playerId)
      if (result === 'WIN' || result === 'BYE') rec.wins++
      else if (result === 'LOSS') rec.losses++
      else if (result === 'DRAW') rec.draws++
    }
    if (rec.wins + rec.losses + rec.draws) out[f.key] = rec
  }
  return out
}

// The numbers above a deck: total cards, inkable copies, average cost, copies
// by kind (songs apart from other actions) and the cost curve (≤1, 2…8, 9+).
// `entries` are { count, card } with `card` a LorcanaJSON card, null when the
// name didn't match one (counted in `cards` only).
export const CURVE_LABELS = ['≤1', '2', '3', '4', '5', '6', '7', '8', '9+']
export function deckStats(entries) {
  const kinds = { Characters: 0, Actions: 0, Songs: 0, Items: 0, Locations: 0 }
  const curve = CURVE_LABELS.map(() => 0)
  let cards = 0, inkable = 0, costSum = 0, matched = 0
  for (const { count, card } of entries) {
    cards += count
    if (!card) continue
    matched += count
    costSum += card.cost * count
    if (card.inkwell) inkable += count
    const kind = card.type === 'Action' ? (card.subtypes?.includes('Song') ? 'Songs' : 'Actions') : `${card.type}s`
    kinds[kind] += count
    curve[Math.min(Math.max(card.cost, 1), 9) - 1] += count
  }
  return { cards, inkable, avgCost: matched ? costSum / matched : null, kinds, curve }
}

// The event's champion, once the Final is in: the one match of the last
// elimination round, reported. { winnerId, loserId, score } or null.
export function finalResult(matches, eliminationPhaseNames) {
  const bracket = matches.filter((m) => eliminationPhaseNames.includes(m.phase_name))
  const lastRound = Math.max(...bracket.map((m) => m.round_number))
  const final = bracket.filter((m) => m.round_number === lastRound)
  if (final.length !== 1 || final[0].status !== 'COMPLETE' || final[0].winning_player == null) return null
  const [m] = final
  return {
    winnerId: String(m.winning_player),
    loserId: String(m.player_match_relationships.find((r) => r.player.id !== m.winning_player).player.id),
    score: `${m.games_won_by_winner}–${m.games_won_by_loser}`,
  }
}
