// What the Stream Overlay panel sends to the row from a linked Play Hub event:
// the standings, bracket, ink-pair matchups and round results snapshots, and
// how the view's result ticker reads the last of them. The view has no session,
// so each travels on the `stream_tables` row.

import { bracketRoundLabel } from './bracket'
import { inkPairMeta, inkPairMatrix } from './tournamentInks'
import { roundLabel, activeRoundLabel } from './streamOverlay'

// How much of the standings the break screen shows; the caster notes show
// the whole snapshot.
export const STANDINGS_ROWS = 16

// The linked event's ink pairs against each other, for the break screen or
// over the cam: the MATCHUP_PAIRS most played pairs (inkPairMeta, so the
// whole field's players and record against other pairs, mirrors left out)
// and `cells[row][col]`, the row pair's record against the column pair
// (inkPairMatrix, the diagonal counting mirrors), null where they never met.
// Null when no match carries both players' inks.
export const MATCHUP_PAIRS = 8
export function buildMatchupsSnapshot(matches, structure) {
  const pairs = inkPairMeta(matches).slice(0, MATCHUP_PAIRS)
  if (pairs.length === 0) return null
  const matrix = inkPairMatrix(matches)
  return {
    round: activeRoundLabel(structure),
    pairs: pairs.map(p => ({ inks: p.inks, players: p.players, wins: p.wins, losses: p.losses, draws: p.draws })),
    cells: pairs.map(a => pairs.map(b => matrix.get(`${a.key}|${b.key}`) ?? null)),
  }
}

// The standings as the notes and the break screen show them, from the
// round's standings and the event structure: every ranked player.
export function buildStandingsSnapshot(allStandings, structure) {
  const round = roundLabel(structure)
  const rows = [...allStandings]
    .filter(e => e.rank != null)
    .sort((a, b) => a.rank - b.rank)
    .map(e => ({ rank: e.rank, name: e.user_event_status?.best_identifier ?? e.player?.best_identifier ?? '', record: e.record ?? '', points: e.match_points ?? null }))
  return { round, players: allStandings.length, rows }
}

// One RPH match as a snapshot row: both names (p2 null on a bye), the
// winner as a side index, and the game score once reported.
function matchSummary(m) {
  const [p1, p2] = [...(m.player_match_relationships ?? [])].sort((a, b) => a.player_order - b.player_order)
  const name = p => p?.user_event_status?.best_identifier ?? p?.player?.best_identifier ?? null
  const winner = m.winning_player == null ? null : m.winning_player === p1?.player?.id ? 0 : m.winning_player === p2?.player?.id ? 1 : null
  return {
    p1: name(p1), p2: m.match_is_bye ? null : name(p2),
    winner, bye: Boolean(m.match_is_bye),
    score: m.games_won_by_winner != null ? `${m.games_won_by_winner}-${m.games_won_by_loser ?? 0}` : null,
  }
}

// The active round's results as the caster notes list them, from the
// round's matches: every table in order, each with its pairing, whether
// it's finished, and the result so far. The panel's RPH poll rewrites it
// whenever it changes.
export function buildResultsSnapshot(matches, structure) {
  const rows = [...matches]
    .sort((a, b) => (a.table_number ?? 0) - (b.table_number ?? 0))
    .map(m => {
      const done = m.status === 'COMPLETE'
      // Play Hub's updated_at moves when the match is reported.
      return { table: m.table_number ?? null, done, reportedAt: done ? m.updated_at : null, ...matchSummary(m) }
    })
  return { round: activeRoundLabel(structure), matches: rows }
}

// The round's most recently reported result for the view's ticker, or null.
// Byes aren't results anyone reported.
export function latestResult(results) {
  const reported = (results?.matches ?? []).filter(m => m.done && !m.bye && m.reportedAt)
  return reported.reduce((a, b) => (Date.parse(b.reportedAt) > Date.parse(a.reportedAt) ? b : a), reported[0] ?? null)
}

// One result as the ticker reads it: two names around a verb the view
// styles apart from them, then the game score.
export function resultLine(m) {
  if (m.winner === null) return { first: m.p1, verb: 'drew with', second: m.p2, score: null }
  const [first, second] = m.winner === 0 ? [m.p1, m.p2] : [m.p2, m.p1]
  return { first, verb: 'beat', second, score: m.score }
}

// The top cut as the break screen shows it, from the event's matches: the elimination phase's rounds in order, each match's two names,
// the winner as a side index, and the game score. Table order is bracket
// order, as in EliminationBracket.
export function buildBracketSnapshot(allMatches, phaseNames) {
  const inPhase = (allMatches ?? []).filter(m => phaseNames.includes(m.phase_name))
  const roundNumbers = [...new Set(inPhase.map(m => m.round_number))].sort((a, b) => a - b)
  const rounds = roundNumbers.map(roundNum => {
    const matches = inPhase
      .filter(m => m.round_number === roundNum)
      .sort((a, b) => (a.table_number ?? 0) - (b.table_number ?? 0))
      .map(matchSummary)
    return { label: bracketRoundLabel(matches.length, roundNum, phaseNames[0]), matches }
  })
  return { phase: phaseNames[0], rounds }
}
