// Tournament Lookup's derivations: the rows its Standings tab shows, how the
// cut fell for a player, and the page's small formatters (pure).
import { withTopCut } from './bracket'
import { cutResult } from './cutAnalysis'
import { isPlayedResult, latestRound, liveStandings, matchPlayerIds, roundProgress, splitByPhase } from './tournamentStandings'

// Standings as the round's results come in: Play Hub's published standings
// (or, in round 1, the registrations) recalculated from every reported Swiss
// match while a round it hasn't published is under way, then the top cut by
// how far each player got. Play Hub's own standings whenever nothing newer
// exists. `liveRound` is { round, reported, total } while recalculating,
// which starts with the round's first played result (not a bye).
export function lookupRows({ allMatches, structure, allStandings, roster }) {
  if (!allMatches || !structure) return { rows: null, liveRound: null }
  const { swiss, bracket } = splitByPhase(allMatches, structure.eliminationPhaseNames)
  const round = latestRound(swiss)
  const live = round > (structure.currentRoundNumber ?? 0) && !structure.isElimination
    && swiss.some((m) => m.round_number === round && isPlayedResult(m))
  const base = allStandings ?? (live ? roster : null)
  if (!base) return { rows: null, liveRound: null }
  const ranked = live ? liveStandings(base, swiss) : base
  return { rows: bracket.length ? withTopCut(ranked, bracket) : ranked, liveRound: live ? roundProgress(swiss, round) : null }
}

// How the cut fell for one player once the bracket is paired: cutResult()
// over the final Swiss order (Play Hub's bracket-round standings add bracket
// wins to the points) and the players in the bracket.
export function playerCutResult(playerId, published, matches, eliminationPhaseNames) {
  const { swiss, bracket } = splitByPhase(matches, eliminationPhaseNames)
  return cutResult(playerId, liveStandings(published, swiss), matchPlayerIds(bracket))
}

// "12 pts" as a W-L record over the whole Swiss, when it is one (no draws).
export function pointsAsRecord(points, totalRounds) {
  if (points === null || points % 3 !== 0 || points / 3 > totalRounds) return `${points} pts`
  return `${points / 3}-${totalRounds - points / 3} (${points} pts)`
}

// A round clock: "1:02:03", or "12:05" under an hour.
export function formatTime(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

// How long ago `at` (ms) was: "just now", "42s ago", "3m ago".
export function formatAgo(at, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - at) / 1000))
  return seconds < 5 ? 'just now' : seconds < 60 ? `${seconds}s ago` : `${Math.floor(seconds / 60)}m ago`
}

// How strong a field is, from the archive: the players with a rating going
// into the event and their average (null when none has one), and how many
// have played a championship or a Worlds before this event. `ratings` is the
// Map of fetchRatingsBefore, `playedByPlayer` useQualifications' (each
// championship as { eventId }), `worldsIds` a Set of player ids.
export function fieldStrength(playerIds, ratings, playedByPlayer, worldsIds, eventId) {
  const ids = playerIds.map(String)
  const rated = ids.map((id) => ratings.get(id)).filter(Boolean)
  const before = (id) => playedByPlayer.get(id)?.some((c) => String(c.eventId) !== String(eventId))
  return {
    players: ids.length,
    rated: rated.length,
    averageRating: rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : null,
    championships: ids.filter(before).length,
    worlds: ids.filter((id) => worldsIds.has(id)).length,
  }
}
