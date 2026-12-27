// Standings math over Play Hub's rows and matches: one player's side of a
// match, standings rebuilt from the reported Swiss matches, tiebreakers (pure).
import { withTopCut } from './bracket'

// Tiebreaker column heads; formatTiebreakers() gives the full names.
export const TIEBREAKER_ABBR = { opponent_match_win_percentage: 'OMW', game_win_percentage: 'GW', opponent_game_win_percentage: 'OGW' }

// One player's side of a match: result (WIN, LOSS, DRAW, BYE, IN PROGRESS),
// the score from their side and the opponent's name.
export function matchResultForPlayer(match, playerId) {
  if (match.match_is_bye) return { result: 'BYE', score: '', opponent: 'BYE' }
  if (match.match_is_intentional_draw || match.match_is_unintentional_draw) {
    const opp = match.player_match_relationships.find((r) => r.player.id !== playerId)
    return { result: 'DRAW', score: '—', opponent: opp?.user_event_status.best_identifier ?? '—' }
  }
  const opp = match.player_match_relationships.find((r) => r.player.id !== playerId)
  const oppName = opp?.user_event_status.best_identifier ?? '—'
  // An assigned loss (no-show, late entry) is one player, COMPLETE, with no winner.
  if (match.match_is_loss) return { result: 'LOSS', score: '—', opponent: oppName }
  // A round can be reported to the app before every match in it has a
  // winner — an unfinished match has no winning_player yet, which must not
  // be read as a loss.
  if (match.status !== 'COMPLETE' || match.winning_player == null) {
    return { result: 'IN PROGRESS', score: '—', opponent: oppName }
  }
  const won = match.winning_player === playerId
  const w = match.games_won_by_winner
  const l = match.games_won_by_loser
  const score = won ? `${w}-${l}` : `${l}-${w}`
  return { result: won ? 'WIN' : 'LOSS', score, opponent: oppName }
}

// Standings rebuilt from the Swiss matches reported so far, in Play Hub's
// standings-row shape, so a round in progress shows before Play Hub publishes
// it. Play Hub's rules, matched to 8 decimals on every OMW, GW, OGW and rank
// of Worlds 2026 rounds 8 to 10: match win % = points / (3 x matches) and
// game win % = game points / (3 x games), each floored at 0.33 (not 1/3); OMW
// and OGW average the player's unique opponents (a rematch counts once); rank
// by points, then OMW, GW, OGW. `published` is the latest standings (players,
// drops); `matches` every Swiss match, unreported ones skipped.
// A bye is a 2-0 win (verified on Worlds round 10). Percentages are rounded
// to Play Hub's 8 decimals before ranking, so float noise (0.48299999999999993
// vs 0.483) cannot break an exact tie that the next tiebreaker decides.
// ponytail: a draw's games split evenly is unverified (Worlds has had none).
const TIEBREAK_FLOOR = 0.33
const round8 = (x) => Math.round(x * 1e8) / 1e8
const matchWinPct = (s) => Math.max(TIEBREAK_FLOOR, s.points / (3 * (s.w + s.l + s.d) || 1))
const gameWinPct = (s) => Math.max(TIEBREAK_FLOOR, s.games ? s.gamePoints / (3 * s.games) : 0)

// Each player's record from the reported Swiss matches, keyed by player id:
// the input of tiebreakers(). `ids` seeds a blank record for players with no
// result yet. Every player in a match gets a record, listed or not: Play Hub
// leaves a canceled registration out of its standings but counts that
// player's results in their opponents' tiebreakers.
export function swissStats(ids, matches) {
  const blank = () => ({ points: 0, w: 0, l: 0, d: 0, gamePoints: 0, games: 0, opponents: new Set() })
  const stats = new Map(ids.map((id) => [id, blank()]))
  for (const m of matches) {
    const won = m.games_won_by_winner ?? 0
    const lost = m.games_won_by_loser ?? 0
    const drawn = m.games_drawn ?? 0
    for (const r of m.player_match_relationships) {
      const { result } = matchResultForPlayer(m, r.player.id)
      if (result === 'IN PROGRESS') continue
      if (!stats.has(r.player.id)) stats.set(r.player.id, blank())
      const s = stats.get(r.player.id)
      const opp = m.player_match_relationships.find((o) => o.player.id !== r.player.id)
      if (opp && result !== 'BYE') s.opponents.add(opp.player.id)
      if (result === 'BYE') { s.points += 3; s.w += 1; s.gamePoints += 6; s.games += 2 }
      else if (result === 'DRAW') { s.points += 1; s.d += 1; s.gamePoints += 1.5 * (won + lost) + drawn; s.games += won + lost + drawn }
      else if (result === 'WIN') { s.points += 3; s.w += 1; s.gamePoints += 3 * won + drawn; s.games += won + lost + drawn }
      else if (m.match_is_loss) { s.l += 1; s.games += 2 }
      else { s.l += 1; s.gamePoints += 3 * lost + drawn; s.games += won + lost + drawn }
    }
  }
  return stats
}

// One player's Play Hub tiebreakers from swissStats() records, in ranking
// order after match points: OMW, GW, OGW, each rounded to 8 decimals.
export function tiebreakers(stats, id) {
  const s = stats.get(id)
  const avg = (f) => {
    let sum = 0
    for (const opp of s.opponents) sum += f(stats.get(opp))
    return s.opponents.size ? sum / s.opponents.size : 0
  }
  return { omw: round8(avg(matchWinPct)), gw: round8(gameWinPct(s)), ogw: round8(avg(gameWinPct)) }
}

export function liveStandings(published, matches) {
  const stats = swissStats(published.map((e) => e.player.id), matches)
  return published
    .map((e) => {
      const s = stats.get(e.player.id)
      const record = `${s.w}-${s.l}-${s.d}`
      const { omw, gw, ogw } = tiebreakers(stats, e.player.id)
      return {
        ...e,
        match_points: s.points,
        match_record: record,
        record,
        opponent_match_win_percentage: omw,
        game_win_percentage: gw,
        opponent_game_win_percentage: ogw,
      }
    })
    .sort((a, b) => b.match_points - a.match_points
      || b.opponent_match_win_percentage - a.opponent_match_win_percentage
      || b.game_win_percentage - a.game_win_percentage
      || b.opponent_game_win_percentage - a.opponent_game_win_percentage)
    .map((e, i) => ({ ...e, rank: i + 1 }))
}

// The Swiss matches and the bracket's, apart (each match carries `phase_name`).
export function splitByPhase(matches, eliminationPhaseNames) {
  const isBracket = (m) => eliminationPhaseNames.includes(m.phase_name)
  return { swiss: matches.filter((m) => !isBracket(m)), bracket: matches.filter(isBracket) }
}

// Whether a match has its result in (a bye always has).
export const isReported = (m) => matchResultForPlayer(m, m.player_match_relationships[0].player.id).result !== 'IN PROGRESS'

// A result two players played: a bye or an assigned loss is in the moment the
// round is paired, so neither makes a round live.
export const isPlayedResult = (m) => m.player_match_relationships.length > 1 && isReported(m)

export const latestRound = (matches) => Math.max(0, ...matches.map((m) => m.round_number))

// How much of `round` is in: { round, reported, total } over its matches. A
// bye counts on both sides, as in the standings, so a finished round is N of N.
export function roundProgress(matches, round) {
  const inRound = matches.filter((m) => m.round_number === round)
  return { round, reported: inRound.filter(isReported).length, total: inRound.length }
}

// The ids (strings) of every player in `matches`: the top cut, from the bracket's.
export function matchPlayerIds(matches) {
  return new Set(matches.flatMap((m) => m.player_match_relationships.map((r) => String(r.player?.id))))
}

// The standings as `round` ended: liveStandings() over the Swiss matches
// through it, then the top cut as far as the bracket had got.
export function standingsAfterRound(published, matches, eliminationPhaseNames, round) {
  const { swiss, bracket } = splitByPhase(matches.filter((m) => m.round_number <= round), eliminationPhaseNames)
  return withTopCut(liveStandings(published, swiss), bracket)
}

// Normalizes /registrations/ entries (available pre-tournament, before any
// round has generated standings) into the same entry shape standings rows
// use, so the standings tables, team rows and liveStandings() read them as-is.
export function registrationsToRosterEntries(regs) {
  return regs
    .map((r) => ({
      id: r.id,
      player: { id: r.user.id, best_identifier: r.user.best_identifier },
      user_event_status: { best_identifier: r.best_identifier, registration_status: r.registration_status },
      rank: null,
      match_record: `${r.matches_won ?? 0}-${r.matches_lost ?? 0}-${r.matches_drawn ?? 0}`,
      match_points: r.total_match_points ?? 0,
    }))
    .sort((a, b) => a.user_event_status.best_identifier.localeCompare(b.user_event_status.best_identifier))
}

const TIEBREAKER_LABELS = {
  opponent_match_win_percentage: 'Opp. Match Win %',
  game_win_percentage: 'Game Win %',
  opponent_game_win_percentage: 'Opp. Game Win %',
}

export function formatTiebreakers(entry, tiebreakerOrder = []) {
  const order =
    tiebreakerOrder.length > 0
      ? tiebreakerOrder
      : ['opponent_match_win_percentage', 'game_win_percentage', 'opponent_game_win_percentage']

  const values = {
    opponent_match_win_percentage: (entry.opponent_match_win_percentage * 100).toFixed(2),
    game_win_percentage: (entry.game_win_percentage * 100).toFixed(2),
    opponent_game_win_percentage: (entry.opponent_game_win_percentage * 100).toFixed(2),
  }

  return {
    rank: entry.rank,
    record: entry.match_record,
    matchPoints: entry.match_points,
    ordered: order.map((key) => ({ key, label: TIEBREAKER_LABELS[key] ?? key, value: values[key] })),
  }
}

// Whether a standings row's display or Play Hub name contains `term` (lowercase).
export const matchesPlayerName = (entry, term) =>
  [entry.user_event_status.best_identifier, entry.player.best_identifier].some((n) => n?.toLowerCase().includes(term))

// (player id) => that player's match record in `rows`, '' when absent: what
// casterNotesPath() takes.
export const recordLookup = (rows) => (id) => rows?.find((e) => String(e.player.id) === String(id))?.match_record ?? ''

// Player id (string) => Play Hub deck id, for the registrations that carry one
// (there once the event publishes its decklists).
export const deckIdsByPlayer = (regs) => new Map(regs.filter((r) => r.deck_id).map((r) => [String(r.user.id), r.deck_id]))
