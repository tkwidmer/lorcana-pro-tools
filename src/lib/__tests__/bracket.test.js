import { describe, it, expect } from 'vitest'
import { bracketRoundLabel, finalResult, withTopCut } from '../bracket'

describe('bracketRoundLabel', () => {
  it('names a round by how many matches it holds', () => {
    expect(bracketRoundLabel(1, 3)).toBe('Final')
    expect(bracketRoundLabel(2, 2)).toBe('Semifinals')
    expect(bracketRoundLabel(4, 1)).toBe('Quarterfinals')
    expect(bracketRoundLabel(8, 1)).toBe('Round of 16')
    expect(bracketRoundLabel(32, 1)).toBe('Round of 64')
  })
  it('falls back to the phase name and round number for an odd match count', () => {
    expect(bracketRoundLabel(3, 2, 'Top Cut')).toBe('Top Cut · Round 2')
    expect(bracketRoundLabel(0, 1)).toBe('Bracket · Round 1')
  })
})

describe('finalResult', () => {
  const match = (phase, round, status, winner, ids) => ({
    phase_name: phase, round_number: round, status, winning_player: winner,
    games_won_by_winner: 2, games_won_by_loser: 0,
    player_match_relationships: ids.map((id) => ({ player: { id } })),
  })
  const semis = [match('Phase 4', 13, 'COMPLETE', 1, [1, 2]), match('Phase 4', 13, 'COMPLETE', 3, [3, 4])]

  it('names the winner and runner-up of the one match in the last round', () => {
    expect(finalResult([...semis, match('Finals', 14, 'COMPLETE', 3, [1, 3])], ['Phase 4', 'Finals']))
      .toEqual({ winnerId: '3', loserId: '1', score: '2–0' })
  })

  it('is null before the Final is reported, and before the bracket exists', () => {
    expect(finalResult(semis, ['Phase 4', 'Finals'])).toBeNull()
    expect(finalResult([...semis, match('Finals', 14, 'IN_PROGRESS', null, [1, 3])], ['Phase 4', 'Finals'])).toBeNull()
    expect(finalResult([match('Phase 2', 5, 'COMPLETE', 1, [1, 2])], ['Phase 4', 'Finals'])).toBeNull()
  })
})

describe('withTopCut', () => {
  const row = (id) => ({ rank: id, player: { id } })
  const match = (round, winner, ids) => ({ round_number: round, winning_player: winner, player_match_relationships: ids.map((id) => ({ player: { id } })) })
  const swiss = [1, 2, 3, 4, 5, 6].map(row)

  it('ranks the top cut by how far each player got, then by Swiss rank, then everyone else', () => {
    const bracket = [match(7, 1, [1, 4]), match(7, 3, [2, 3]), match(8, 3, [1, 3])]
    expect(withTopCut(swiss, bracket).map((e) => [e.rank, e.player.id])).toEqual([[1, 3], [2, 1], [3, 2], [4, 4], [5, 5], [6, 6]])
  })

  it('mid-bracket, puts a round\'s winners above its losers', () => {
    const bracket = [match(7, 4, [1, 4]), match(7, null, [2, 3])]
    expect(withTopCut(swiss, bracket).map((e) => e.player.id)).toEqual([4, 1, 2, 3, 5, 6])
  })

  it('leaves Swiss standings alone before the bracket', () => {
    expect(withTopCut(swiss, [])).toEqual(swiss)
  })
})
