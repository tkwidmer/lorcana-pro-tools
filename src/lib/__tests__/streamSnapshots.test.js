import { describe, it, expect } from 'vitest'
import { buildMatchupsSnapshot, buildStandingsSnapshot, buildBracketSnapshot, buildResultsSnapshot, latestResult, resultLine } from '../streamSnapshots'

describe('streamSnapshots', () => {
  it('snapshots ink pair vs ink pair records, most played pairs first, null where pairs never met', () => {
    const rel = (id, inks) => ({ player: { id }, user_event_status: { deck_descriptor_label: { parts: [{ value: inks }] } } })
    const m = (a, b, winner, draw = false) => ({ player_match_relationships: [a, b], winning_player: winner, match_is_intentional_draw: false, match_is_unintentional_draw: draw })
    const es1 = rel(1, 'emerald,steel'), es2 = rel(2, 'steel,emerald'), as = rel(3, 'amber,sapphire'), ra = rel(4, 'ruby,amethyst')
    const snap = buildMatchupsSnapshot([m(es1, as, 1), m(es2, as, null, true), m(es1, es2, 2), m(es1, ra, null)], { activePhaseType: 'SWISS', activeRoundNumber: 3 })
    expect(snap.round).toBe('Round 3')
    expect(snap.pairs.map(p => p.inks.join('/'))).toEqual(['emerald/steel', 'amber/sapphire', 'amethyst/ruby'])
    expect(snap.pairs[0]).toMatchObject({ players: 2, wins: 1, losses: 0, draws: 1 })
    expect(snap.cells[0][1]).toEqual({ wins: 1, losses: 0, draws: 1 })
    expect(snap.cells[1][0]).toEqual({ wins: 0, losses: 1, draws: 1 })
    expect(snap.cells[0][0]).toEqual({ wins: 0, losses: 1, draws: 0 }) // a mirror counts once
    expect(snap.cells[0][2]).toBeNull()
    expect(buildMatchupsSnapshot([], { activePhaseType: 'SWISS', activeRoundNumber: 1 })).toBeNull()
  })

  it('snapshots the top of the standings with the round', () => {
    const entry = (rank, name, record, pts) => ({ rank, record, match_points: pts, player: { id: name, best_identifier: name }, user_event_status: { best_identifier: name } })
    const standings = [entry(3, 'Cy', '2-1-0', 6), entry(1, 'Ann', '3-0-0', 9), entry(2, 'Bo', '2-0-1', 7), { rank: null, player: { id: 'x' }, user_event_status: { best_identifier: 'Dropped' } }]
    const snap = buildStandingsSnapshot(standings, { isElimination: false, currentRoundNumber: 3 })
    expect(snap.round).toBe('Round 3')
    expect(snap.players).toBe(4)
    expect(snap.rows.map(r => [r.rank, r.name, r.record, r.points])).toEqual([[1, 'Ann', '3-0-0', 9], [2, 'Bo', '2-0-1', 7], [3, 'Cy', '2-1-0', 6]])
    expect(buildStandingsSnapshot([], { isElimination: true, currentRoundPlayers: 8, currentRoundNumber: 9 }).round).toBe('Top 8')
  })

  it('snapshots the top-cut bracket in table order with winners and scores', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const m = (round, table, a, b, winner, extra = {}) => ({ phase_name: 'Top 4', round_number: round, table_number: table, player_match_relationships: [rel(2, b), rel(1, a)], winning_player: winner, games_won_by_winner: winner ? 2 : null, games_won_by_loser: winner ? 1 : null, ...extra })
    const matches = [
      m(10, 2, 'Cy', 'Di', 'Di'), m(10, 1, 'Ann', 'Bo', 'Ann'),
      m(11, 1, 'Ann', 'Di', null),
      { phase_name: 'Day 1 Swiss', round_number: 1, table_number: 1, player_match_relationships: [rel(1, 'Ann'), rel(2, 'Bo')], winning_player: 'Bo' },
    ]
    const snap = buildBracketSnapshot(matches, ['Top 4'])
    expect(snap.rounds.map(r => r.label)).toEqual(['Semifinals', 'Final'])
    expect(snap.rounds[0].matches.map(x => [x.p1, x.p2, x.winner, x.score])).toEqual([['Ann', 'Bo', 0, '2-1'], ['Cy', 'Di', 1, '2-1']])
    expect(snap.rounds[1].matches[0]).toEqual({ p1: 'Ann', p2: 'Di', winner: null, score: null, bye: false })
  })

  it('snapshots the active round\'s results in table order', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const matches = [
      { table_number: 2, status: 'IN_PROGRESS', player_match_relationships: [rel(1, 'Cy'), rel(2, 'Di')], winning_player: null },
      { table_number: 1, status: 'COMPLETE', player_match_relationships: [rel(2, 'Bo'), rel(1, 'Ann')], winning_player: 'Bo', games_won_by_winner: 2, games_won_by_loser: 0 },
      { table_number: 3, status: 'COMPLETE', match_is_bye: true, player_match_relationships: [rel(1, 'Ed')], winning_player: 'Ed' },
    ]
    const snap = buildResultsSnapshot(matches, { activePhaseType: 'SWISS', activeRoundNumber: 4 })
    expect(snap.round).toBe('Round 4')
    expect(snap.matches.map(m => [m.table, m.p1, m.p2, m.winner, m.score, m.done, m.bye])).toEqual([
      [1, 'Ann', 'Bo', 1, '2-0', true, false],
      [2, 'Cy', 'Di', null, null, false, false],
      [3, 'Ed', null, 0, null, true, true],
    ])
  })

  it('picks the most recently reported result for the ticker, skipping byes and open matches', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const matches = [
      { table_number: 1, status: 'COMPLETE', updated_at: '2026-08-26T19:11:10+00:00', player_match_relationships: [rel(1, 'Ann'), rel(2, 'Bo')], winning_player: 'Bo', games_won_by_winner: 2, games_won_by_loser: 1 },
      { table_number: 2, status: 'COMPLETE', updated_at: '2026-08-26T19:29:47+00:00', player_match_relationships: [rel(1, 'Cy'), rel(2, 'Di')], winning_player: 'Cy', games_won_by_winner: 2, games_won_by_loser: 0 },
      { table_number: 3, status: 'IN_PROGRESS', updated_at: '2026-08-26T19:40:00+00:00', player_match_relationships: [rel(1, 'Ed'), rel(2, 'Fy')], winning_player: null },
      { table_number: 4, status: 'COMPLETE', updated_at: '2026-08-26T19:45:00+00:00', match_is_bye: true, player_match_relationships: [rel(1, 'Gu')], winning_player: 'Gu' },
    ]
    const snap = buildResultsSnapshot(matches, { activePhaseType: 'SWISS', activeRoundNumber: 2 })
    expect(snap.matches[0].reportedAt).toBe('2026-08-26T19:11:10+00:00')
    expect(snap.matches[2].reportedAt).toBeNull()
    const latest = latestResult(snap)
    expect(latest.table).toBe(2)
    expect(resultLine(latest)).toEqual({ first: 'Cy', verb: 'beat', second: 'Di', score: '2-0' })
    expect(resultLine(snap.matches[0])).toEqual({ first: 'Bo', verb: 'beat', second: 'Ann', score: '2-1' })
    expect(resultLine({ p1: 'Ed', p2: 'Fy', winner: null, score: null })).toEqual({ first: 'Ed', verb: 'drew with', second: 'Fy', score: null })
    expect(latestResult(null)).toBeNull()
    expect(latestResult({ round: 'Round 1', matches: [snap.matches[2]] })).toBeNull()
  })
})
