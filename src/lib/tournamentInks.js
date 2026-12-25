// Ink pairs at a Play Hub event. RPH puts each player's submitted deck's inks
// on every match they play, as user_event_status.deck_descriptor_label
// ({ parts: [{ value: 'amethyst,ruby' }] }); standings and registrations do
// not carry it. A player who submitted no deck has no label.
import { resolveColors, VALID_INKS } from './inkColors'
import { standingsAfterRound } from './tournamentApi'
import { predictedScore } from '../../api/_lib/glicko'

export function inksOfRelationship(rel) {
  const value = rel?.user_event_status?.deck_descriptor_label?.parts?.[0]?.value
  if (!value) return null
  const inks = resolveColors(value.split(','))
  return inks.length ? inks : null
}

// Map of player id (string) → sorted inks, from every match they played.
export function playerInks(matches) {
  const map = new Map()
  for (const match of matches ?? []) {
    for (const rel of match.player_match_relationships ?? []) {
      const inks = inksOfRelationship(rel)
      if (inks && rel.player?.id != null) map.set(String(rel.player.id), inks)
    }
  }
  return map
}

export const pairKey = (inks) => inks.join('/')

// One decided pairing between two players with known inks: each side's pair
// and its score (1 win, 0 loss, 0.5 draw). Byes, assigned losses and
// unreported matches are skipped.
function decidedPairings(matches, inksById) {
  const out = []
  for (const match of matches ?? []) {
    if (match.match_is_bye || match.match_is_loss) continue
    const [a, b] = match.player_match_relationships ?? []
    if (!a?.player || !b?.player) continue
    const aInks = inksById.get(String(a.player.id))
    const bInks = inksById.get(String(b.player.id))
    if (!aInks || !bInks) continue
    const isDraw = match.match_is_intentional_draw || match.match_is_unintentional_draw
    if (!isDraw && match.winning_player == null) continue
    const aScore = isDraw ? 0.5 : match.winning_player === a.player.id ? 1 : 0
    out.push({ a: pairKey(aInks), b: pairKey(bInks), aScore, aId: String(a.player.id), bId: String(b.player.id) })
  }
  return out
}

const emptyRecord = () => ({ wins: 0, losses: 0, draws: 0 })
function addScore(rec, score) {
  if (score === 1) rec.wins++
  else if (score === 0) rec.losses++
  else rec.draws++
}
// Draws count as half a win, like RPH's own game-win percentages.
export function winRate({ wins, losses, draws }) {
  const n = wins + losses + draws
  return n ? ((wins + draws / 2) / n) * 100 : null
}

// The field by ink pair, most played first: players on each pair, their share
// of players with a known pair, and the pair's record against other pairs
// (mirrors excluded, since they are always even).
export function inkPairMeta(matches) {
  const inksById = playerInks(matches)
  const rows = new Map()
  for (const inks of inksById.values()) {
    const key = pairKey(inks)
    if (!rows.has(key)) rows.set(key, { key, inks, players: 0, ...emptyRecord() })
    rows.get(key).players++
  }
  for (const { a, b, aScore } of decidedPairings(matches, inksById)) {
    if (a === b) continue
    addScore(rows.get(a), aScore)
    addScore(rows.get(b), 1 - aScore)
  }
  const known = inksById.size
  return [...rows.values()]
    .map((r) => ({ ...r, share: (r.players / known) * 100, winRate: winRate(r) }))
    .sort((x, y) => y.players - x.players || x.key.localeCompare(y.key))
}

// Each pair's rating-adjusted win rate, over its matches against other pairs
// where both players have a rating from before the event (`ratings`, a Map of
// player id → { rating, rd }): 50 plus how far the pair ran ahead of what its
// players' ratings predicted. Pairs with no such match are absent.
export function ratingAdjustedPairs(matches, ratings) {
  const sums = new Map()
  const add = (key, score, expected) => {
    const s = sums.get(key) ?? { matches: 0, score: 0, expected: 0 }
    sums.set(key, { matches: s.matches + 1, score: s.score + score, expected: s.expected + expected })
  }
  for (const { a, b, aScore, aId, bId } of decidedPairings(matches, playerInks(matches))) {
    if (a === b || !ratings.has(aId) || !ratings.has(bId)) continue
    const expected = predictedScore(ratings.get(aId), ratings.get(bId))
    add(a, aScore, expected)
    add(b, 1 - aScore, 1 - expected)
  }
  return new Map([...sums].map(([key, s]) => {
    const actual = (s.score / s.matches) * 100
    const expected = (s.expected / s.matches) * 100
    return [key, { matches: s.matches, actual, expected, adjusted: 50 + actual - expected }]
  }))
}

const cap = (s) => s[0].toUpperCase() + s.slice(1)

// The field as "Emerald/Steel 8" lines, the Stream Overlay Metagame card's
// input (the same lines Field Breakdown and the carde.io bookmarklet give).
export function inkPairCountLines(matches) {
  return inkPairMeta(matches).map((r) => `${r.inks.map(cap).join('/')} ${r.players}`)
}

// Pair-vs-pair records: cells.get(`${row}|${col}`) is the row pair's record
// against the column pair. The diagonal counts mirror matches.
export function inkPairMatrix(matches) {
  const inksById = playerInks(matches)
  const cells = new Map()
  const cell = (row, col) => {
    const k = `${row}|${col}`
    if (!cells.has(k)) cells.set(k, emptyRecord())
    return cells.get(k)
  }
  for (const { a, b, aScore } of decidedPairings(matches, inksById)) {
    addScore(cell(a, b), aScore)
    if (a !== b) addScore(cell(b, a), 1 - aScore)
  }
  return cells
}

// The 15 two-ink pairs, each sorted like resolveColors() returns them.
export const INK_PAIRS = VALID_INKS.flatMap((a, i) => VALID_INKS.slice(i + 1).map((b) => [a, b]))

// "Best of" promo: the best-ranked player on each ink pair, read straight from
// the standings so RPH's tiebreakers decide ties, plus `tied`: the pair's
// other players on the leader's match points, in standings order. Pairs with
// a leader come first in standings order; pairs nobody is on follow with
// entry null.
export function bestOfLeaders(standings, inksById) {
  const byPair = new Map()
  for (const entry of [...(standings ?? [])].sort((a, b) => a.rank - b.rank)) {
    const inks = inksById.get(String(entry.player.id))
    if (inks?.length !== 2) continue
    const key = pairKey(inks)
    byPair.set(key, [...(byPair.get(key) ?? []), entry])
  }
  return INK_PAIRS
    .map((inks) => {
      const [entry = null, ...rest] = byPair.get(pairKey(inks)) ?? []
      return { key: pairKey(inks), inks, entry, tied: entry ? rest.filter((e) => e.match_points === entry.match_points) : [] }
    })
    .sort((x, y) => (x.entry?.rank ?? Infinity) - (y.entry?.rank ?? Infinity))
}

// The Best Of rows. A pair's promo is settled when the pair goes out, so its
// leader is read from the standings as the last round any of its players was
// in a match ended (a drop, a cut, a bracket loss): later rounds still move
// those players' tiebreakers, not the promo. A pair playing in the latest
// round reads `standings` as given. Each row carries that `round`; the pairs
// that lasted longest come first, then by rank.
// ponytail: a settled pair's standings are rebuilt from the matches, not read from Play Hub's standings of that round; same leader on all 30 pairs of DLC Tampa's main events, a rank can be one off. Fetch the round's standings if a leader ever differs.
export function bestOfRows({ standings, inksById, matches, eliminationPhaseNames }) {
  const lastRound = new Map()
  for (const m of matches) {
    for (const rel of m.player_match_relationships) {
      const inks = inksById.get(String(rel.player.id))
      if (inks?.length === 2) lastRound.set(pairKey(inks), Math.max(lastRound.get(pairKey(inks)) ?? 0, m.round_number))
    }
  }
  const latest = Math.max(...matches.map((m) => m.round_number))
  const leaders = new Map()
  const leaderAfter = (round, key) => {
    if (!leaders.has(round)) {
      leaders.set(round, bestOfLeaders(round === latest ? standings : standingsAfterRound(standings, matches, eliminationPhaseNames, round), inksById))
    }
    return leaders.get(round).find((r) => r.key === key)
  }
  return INK_PAIRS
    .map((inks) => {
      const key = pairKey(inks)
      const round = lastRound.get(key)
      return round ? { ...leaderAfter(round, key), round } : { key, inks, entry: null, tied: [], round: null }
    })
    .sort((x, y) => (y.round ?? 0) - (x.round ?? 0) || (x.entry?.rank ?? Infinity) - (y.entry?.rank ?? Infinity))
}

// Each pair's best standings rank (Metagame's "Best rank"). Empty before any
// standings exist.
export function bestRankByPair(standings, inksById) {
  return new Map(bestOfLeaders(standings, inksById).filter((r) => r.entry).map((r) => [r.key, r.entry.rank]))
}

// The players who made a cut, from the standings that decide it: rank within
// a rank cutoff (with `ties`, anyone on the last place's match points too),
// or match points at or over a points cutoff.
export function cutQualifiers(standings, { type, value, ties }) {
  const line = ties ? standings.find((e) => e.rank === value)?.match_points : null
  const made = line != null ? (e) => e.match_points >= line : type === 'rank' ? (e) => e.rank != null && e.rank <= value : (e) => e.match_points >= value
  return new Set(standings.filter(made).map((e) => String(e.player.id)))
}

// The field's conversion through each cut, by ink pair. `stages` is
// [{ label, ids }], each a Set of player ids that made that cut, in order.
// Per pair and stage: `count` (its players who made it), `conversion` (count
// over the pair's count at the previous stage, Day 1's players first) and
// `lift` (that over the whole field's conversion; 1.25 = 25% better).
// Pairs nobody played are left out; rows sort by the last stage's lift, ties
// by each earlier stage's in turn.
export function conversionFunnel(matches, stages) {
  const inksById = playerInks(matches)
  const rows = new Map()
  for (const [id, inks] of inksById) {
    const key = pairKey(inks)
    if (!rows.has(key)) rows.set(key, { key, inks, players: 0, counts: stages.map(() => 0) })
    const row = rows.get(key)
    row.players++
    stages.forEach((stage, i) => { if (stage.ids.has(id)) row.counts[i]++ })
  }
  const field = { players: inksById.size, counts: stages.map((_, i) => [...rows.values()].reduce((n, r) => n + r.counts[i], 0)) }
  const rates = (r) => r.counts.map((count, i) => {
    const from = i === 0 ? r.players : r.counts[i - 1]
    return from ? count / from : null
  })
  const fieldRates = rates(field)
  const out = [...rows.values()].map((r) => ({
    ...r,
    stages: rates(r).map((rate, i) => ({
      count: r.counts[i],
      conversion: rate == null ? null : rate * 100,
      lift: rate == null || !fieldRates[i] ? null : rate / fieldRates[i],
    })),
  }))
  // Last stage's lift first; a tie falls back to the stage before, then players.
  const byLift = (x, y) => {
    for (let i = stages.length - 1; i >= 0; i--) {
      const d = (y.stages[i].lift ?? -1) - (x.stages[i].lift ?? -1)
      if (d) return d
    }
    return y.players - x.players
  }
  return {
    field: { players: field.players, stages: field.counts.map((count, i) => ({ count, conversion: fieldRates[i] == null ? null : fieldRates[i] * 100 })) },
    rows: out.sort(byLift),
  }
}

