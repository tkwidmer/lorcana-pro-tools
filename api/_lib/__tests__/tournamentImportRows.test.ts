import { describe, it, expect } from 'vitest'
import { dayTwoPlayerIds, standingRowsOf, inkRowsOf, matchRowsOf } from '../tournamentImport'

const rel = (id: number | null, name: string | undefined, order: number, inks?: string) => ({
  player_order: order,
  player: id == null ? null : { id },
  user_event_status: { best_identifier: name, ...(inks && { deck_descriptor_label: { parts: [{ value: inks }] } }) },
})

describe('dayTwoPlayerIds', () => {
  const details = { tournament_phases: [{ round_type: 'SWISS', phase_name: 'Day One' }, { round_type: 'SWISS', phase_name: 'Day Two' }, { round_type: 'RANKED_SINGLE_ELIMINATION', phase_name: 'Top 8' }] }
  const matches = [
    { phase_name: 'Day One', player_match_relationships: [rel(1, 'Ann', 1), rel(2, 'Bo', 2), rel(3, 'Cy', 3)] },
    { phase_name: 'Day Two', player_match_relationships: [rel(1, 'Ann', 1), rel(2, 'Bo', 2)] },
    { phase_name: 'Day Two', player_match_relationships: [rel(2, 'Bo', 1), rel(null, undefined, 2)] },
    { phase_name: 'Top 8', player_match_relationships: [rel(4, 'Di', 1)] },
  ]
  it('is everyone with a match in the second Swiss phase, when that is fewer than started', () => {
    expect([...dayTwoPlayerIds(details, matches, 3)].sort()).toEqual(['1', '2'])
  })
  it('is empty when the second Swiss phase held everyone, or the start count is unknown', () => {
    expect(dayTwoPlayerIds(details, matches, 2).size).toBe(0)
    expect(dayTwoPlayerIds(details, matches, null).size).toBe(0)
  })
  it('is empty for an event with one Swiss phase, no phases or no Day 2 matches', () => {
    expect(dayTwoPlayerIds({ tournament_phases: [details.tournament_phases[0], details.tournament_phases[2]] }, matches, 100).size).toBe(0)
    expect(dayTwoPlayerIds({}, matches, 100).size).toBe(0)
    expect(dayTwoPlayerIds(null, matches, 100).size).toBe(0)
    expect(dayTwoPlayerIds(details, [matches[0], { phase_name: 'Day Two' }], 100).size).toBe(0)
  })
})

describe('standingRowsOf', () => {
  const structure = { hasElimination: true, topCutSize: 2 }
  it('takes the name and points from the event status first, then the fallbacks', () => {
    const rows = standingRowsOf([
      { rank: 1, record: '2-0-1', match_points: 99, player: { id: 2, best_identifier: 'Bo fallback' }, user_event_status: { best_identifier: 'Bo', total_match_points: 7 } },
      { rank: 2, record: '1-1-1', match_points: 4, player: { id: 1, best_identifier: 'Ann fallback' } },
      { player: { id: 4 } },
    ], structure, new Set(['2']))
    expect(rows).toEqual([
      { rphPlayerId: '2', playerName: 'Bo', rank: 1, matchPoints: 7, record: '2-0-1', madeTopCut: true, madeDayTwo: true },
      { rphPlayerId: '1', playerName: 'Ann fallback', rank: 2, matchPoints: 4, record: '1-1-1', madeTopCut: true, madeDayTwo: false },
      { rphPlayerId: '4', playerName: 'Unknown', rank: null, matchPoints: null, record: null, madeTopCut: false, madeDayTwo: false },
    ])
  })
  it('keeps zero match points from the event status', () => {
    const [row] = standingRowsOf([{ rank: 9, match_points: 3, player: { id: 1 }, user_event_status: { total_match_points: 0 } }], structure, new Set())
    expect(row.matchPoints).toBe(0)
  })
  it('marks a top cut only inside the cut of an event that has a bracket', () => {
    const entries = [1, 2, 3].map((rank) => ({ rank, player: { id: rank } }))
    expect(standingRowsOf(entries, structure, new Set()).map((r) => r.madeTopCut)).toEqual([true, true, false])
    expect(standingRowsOf(entries, { hasElimination: false, topCutSize: 2 }, new Set()).map((r) => r.madeTopCut)).toEqual([false, false, false])
    expect(standingRowsOf(entries, { hasElimination: true, topCutSize: null }, new Set()).map((r) => r.madeTopCut)).toEqual([false, false, false])
  })
})

describe('inkRowsOf', () => {
  it('gives a row to each standing whose matches carry an ink pair', () => {
    const standings = [{ player: { id: 1, best_identifier: 'Ann' } }, { player: { id: 2 }, user_event_status: { best_identifier: 'Bo' } }, { player: { id: 3 } }]
    const matches = [{ player_match_relationships: [rel(1, 'Ann', 1, 'steel,amber'), rel(2, 'Bo', 2)] }, { player_match_relationships: [rel(9, 'Not ranked', 1, 'ruby,emerald')] }]
    expect(inkRowsOf(standings, matches)).toEqual([{ playerId: '1', playerName: 'Ann', inks: ['amber', 'steel'] }])
    expect(inkRowsOf(standings, [])).toEqual([])
  })
})

describe('matchRowsOf', () => {
  it('orders the players by player_order and stringifies the ids', () => {
    expect(matchRowsOf([{ id: 501, round_number: 1, phase_name: 'Swiss', table_number: 4, winning_player: 1, games_won_by_winner: 2, games_won_by_loser: 0, player_match_relationships: [rel(2, 'Bo', 2), rel(1, 'Ann', 1)] }])).toEqual([
      { rphMatchId: '501', roundNumber: 1, phaseName: 'Swiss', tableNumber: 4, player1Id: '1', player1Name: 'Ann', player2Id: '2', player2Name: 'Bo', winnerId: '1', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 0 },
    ])
  })
  it('has no second player on a bye', () => {
    expect(matchRowsOf([{ id: 502, round_number: 1, match_is_bye: true, winning_player: 3, player_match_relationships: [rel(3, 'Cy', 1)] }])).toEqual([
      { rphMatchId: '502', roundNumber: 1, phaseName: null, tableNumber: null, player1Id: '3', player1Name: 'Cy', player2Id: null, player2Name: null, winnerId: '3', isBye: true, isDraw: false, gamesWonByWinner: null, gamesWonByLoser: null },
    ])
  })
  it('flags both kinds of draw, with no winner', () => {
    const players = [rel(1, 'Ann', 1), rel(2, 'Bo', 2)]
    const rows = matchRowsOf([
      { id: 1, round_number: 2, match_is_intentional_draw: true, player_match_relationships: players },
      { id: 2, round_number: 2, match_is_unintentional_draw: true, player_match_relationships: players },
      { id: 3, round_number: 2, player_match_relationships: players },
    ])
    expect(rows.map((r) => r.isDraw)).toEqual([true, true, false])
    expect(rows.map((r) => r.winnerId)).toEqual([null, null, null])
  })
  it('does not reorder the caller\'s relationships', () => {
    const players = [rel(2, 'Bo', 2), rel(1, 'Ann', 1)]
    matchRowsOf([{ id: 1, round_number: 1, player_match_relationships: players }])
    expect(players.map((p) => p.player!.id)).toEqual([2, 1])
  })
})
