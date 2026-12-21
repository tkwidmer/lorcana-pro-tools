import { describe, it, expect } from 'vitest'
import { pairLastRounds, bestOfWinnerIds } from '../bestOf'

describe('Best Of winners', () => {
  // A and B (amber/emerald) stop after round 1; C and D (emerald/steel) play round 2; E has no pair.
  const standings = [
    { rph_player_id: 'A', inks: ['amber', 'emerald'] },
    { rph_player_id: 'B', inks: ['amber', 'emerald'] },
    { rph_player_id: 'C', inks: ['emerald', 'steel'] },
    { rph_player_id: 'D', inks: ['emerald', 'steel'] },
    { rph_player_id: 'E', inks: null },
  ]
  const matches = [
    { round_number: 1, player1_id: 'A', player2_id: 'C' },
    { round_number: 1, player1_id: 'B', player2_id: 'D' },
    { round_number: 1, player1_id: 'E', player2_id: null },
    { round_number: 2, player1_id: 'D', player2_id: 'C' },
  ]
  const row = (id: string, rank: number) => ({ rank, player: { id } })

  it('finds the last round each pair had a player in a match', () => {
    expect(pairLastRounds(standings, matches)).toEqual(new Map([['amber/emerald', 1], ['emerald/steel', 2]]))
  })

  it('reads each pair\'s winner from the standings of that round, not the final ones', () => {
    const roundStandings = new Map([
      [1, [row('B', 2), row('A', 1), row('C', 3), row('D', 4)]],
      // By the final round B has passed A on tiebreakers.
      [2, [row('D', 1), row('B', 2), row('A', 3), row('C', 4)]],
    ])
    expect(bestOfWinnerIds(standings, pairLastRounds(standings, matches), roundStandings).sort()).toEqual(['A', 'D'])
  })
})
