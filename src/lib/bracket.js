// Bracket round names by how many matches the round holds, shared by the
// Tournament Lookup bracket and the Stream Overlay's break-screen bracket.
export function bracketRoundLabel(matchCount, roundNum, phaseName) {
  switch (matchCount) {
    case 1: return 'Final'
    case 2: return 'Semifinals'
    case 4: return 'Quarterfinals'
    case 8: return 'Round of 16'
    case 16: return 'Round of 32'
    case 32: return 'Round of 64'
    default: return `${phaseName ?? 'Bracket'} · Round ${roundNum}`
  }
}

// A top-cut round by the players in it: Top 16, Top 8, Top 4, Finals.
export function topCutLabel(players) {
  return players === 2 ? 'Finals' : `Top ${players}`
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

// Final standings: the top cut by how far each player got in the bracket (the
// winner first), ties by Swiss rank, then everyone else in Swiss order, each
// row's rank renumbered. Mid-bracket, a player who won their match ranks above
// those who lost in that round. Identical to Play Hub's
// final_place_in_standings on DLC London's Main Event 1 and CCQ.
export function withTopCut(rows, bracketMatches) {
  const reached = new Map()
  for (const m of bracketMatches) {
    for (const r of m.player_match_relationships) {
      const id = String(r.player.id)
      if (m.round_number > (reached.get(id)?.round ?? -1)) {
        reached.set(id, { round: m.round_number, won: m.winning_player != null && String(m.winning_player) === id })
      }
    }
  }
  const at = (e) => reached.get(String(e.player.id))
  const cut = rows.filter(at).sort((a, b) => at(b).round - at(a).round || at(b).won - at(a).won)
  return [...cut, ...rows.filter((e) => !at(e))].map((e, i) => ({ ...e, rank: i + 1 }))
}

// Seeds per quarterfinal, each pair of quarterfinals feeding one semifinal:
// how Play Hub paired three finished Top 8s.
export const QUARTERFINAL_HALVES = [[[1, 8], [4, 5]], [[2, 7], [3, 6]]]
