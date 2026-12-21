// Best Of winners at an archived event. A two-ink pair's promo is settled when
// the pair goes out: it goes to the pair's best-ranked player in Play Hub's
// standings of the last round any of its players was in a match (a drop, a
// cut, a bracket loss). Later rounds move tiebreakers, not the promo.

type Standing = { rph_player_id: string; inks: string[] | null }
type Match = { round_number: number; player1_id: string; player2_id: string | null }

const pairsByPlayer = (standings: Standing[]) =>
  new Map(standings.filter((s) => s.inks?.length === 2).map((s) => [s.rph_player_id, s.inks!.join('/')]))

// Each two-ink pair's last round with one of its players in a match.
export function pairLastRounds(standings: Standing[], matches: Match[]): Map<string, number> {
  const pairOf = pairsByPlayer(standings)
  const last = new Map<string, number>()
  for (const m of matches) {
    for (const id of [m.player1_id, m.player2_id]) {
      const pair = id == null ? undefined : pairOf.get(id)
      if (pair) last.set(pair, Math.max(last.get(pair) ?? 0, m.round_number))
    }
  }
  return last
}

// The winner's player id per pair. `roundStandings` holds Play Hub's standings
// rows (`rank`, `player.id`) for every round in `lastRounds`. A pair none of
// whose players is in that round's standings (Play Hub leaves a canceled
// registration out) has no winner.
export function bestOfWinnerIds(standings: Standing[], lastRounds: Map<string, number>, roundStandings: Map<number, any[]>): string[] {
  const pairOf = pairsByPlayer(standings)
  return [...lastRounds].flatMap(([pair, round]) => {
    const rows = [...roundStandings.get(round)!].sort((a, b) => a.rank - b.rank)
    const winner = rows.find((e) => pairOf.get(String(e.player.id)) === pair)
    return winner ? [String(winner.player.id)] : []
  })
}
