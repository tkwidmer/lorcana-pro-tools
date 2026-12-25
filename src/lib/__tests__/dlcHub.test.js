import { describe, it, expect } from 'vitest'
import { dlcStatus, eventProgress, hubStandings } from '../dlcHub'

describe('dlcStatus', () => {
  const dlc = { start: '2026-11-13', end: '2026-11-15' }
  it('is live from the first day through the last, local time', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 13, 0, 1))).toBe('live')
    expect(dlcStatus(dlc, new Date(2026, 10, 15, 23, 59))).toBe('live')
  })
  it('is upcoming before the first day', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 12, 23, 59))).toBe('upcoming')
  })
  it('is finished for a week after the last day, then over', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 16, 0, 1))).toBe('finished')
    expect(dlcStatus(dlc, new Date(2026, 10, 22, 23, 59))).toBe('finished')
    expect(dlcStatus(dlc, new Date(2026, 10, 23, 0, 1))).toBe('over')
  })
})

describe('eventProgress', () => {
  const swiss = { activePhaseType: 'SWISS', activeRoundNumber: 3, totalSwissRounds: 8 }
  it('names the Swiss round, the top cut, and an event with no round started', () => {
    expect(eventProgress(swiss, null)).toBe('Round 3 of 8 Swiss')
    expect(eventProgress({ ...swiss, activePhaseType: 'RANKED_SINGLE_ELIMINATION', activeRoundNumber: 9 }, null)).toBe('Top cut')
    expect(eventProgress({ activePhaseType: null, activeRoundNumber: null, totalSwissRounds: 8 }, null)).toBe('Not started yet')
  })
  it('reads final results from a champion or from Play Hub closing the event', () => {
    expect(eventProgress(swiss, { winnerId: '1' })).toBe('Final results')
    expect(eventProgress({ ...swiss, finished: true }, null)).toBe('Final results')
  })
})

describe('hubStandings', () => {
  const rel = (id) => ({ player: { id }, user_event_status: { best_identifier: `P${id}` } })
  const match = (winner, loser, round, over = {}) => ({
    status: 'COMPLETE', winning_player: winner, games_won_by_winner: 2, games_won_by_loser: 0, games_drawn: 0,
    player_match_relationships: [rel(winner), rel(loser)], round_number: round, phase_name: 'Swiss', ...over,
  })
  const open = (a, b, round) => match(a, b, round, { status: 'IN_PROGRESS', winning_player: null })
  const bye = (id, round) => ({ match_is_bye: true, status: 'COMPLETE', player_match_relationships: [rel(id)], round_number: round, phase_name: 'Swiss' })
  const row = (id) => ({ rank: null, player: { id }, user_event_status: { best_identifier: `P${id}` }, match_points: 0, match_record: '0-0-0' })
  const roster = [1, 2, 3, 4, 5].map(row)
  const structure = (over = {}) => ({ eliminationPhaseNames: ['Top 2'], currentRoundNumber: null, ...over })
  const ranks = (rows) => rows.map((e) => [e.player.id, e.rank, e.match_record])

  it('has no rows before round 1 has a played result: a bye alone does not start the standings', () => {
    expect(hubStandings({ standings: null, roster, matches: [], structure: structure() })).toEqual({ rows: [], liveRound: null })
    expect(hubStandings({ standings: null, roster, matches: [open(1, 2, 1), open(3, 4, 1), bye(5, 1)], structure: structure() })).toEqual({ rows: [], liveRound: null })
  })

  it('ranks the registrations from round 1\'s first played result, the bye counted in', () => {
    const out = hubStandings({ standings: null, roster, matches: [match(2, 1, 1), open(3, 4, 1), bye(5, 1)], structure: structure() })
    expect(ranks(out.rows).slice(0, 2).map(([id, , record]) => [id, record]).sort()).toEqual([[2, '1-0-0'], [5, '1-0-0']])
    expect(out.rows.map((e) => e.rank)).toEqual([1, 2, 3, 4, 5])
    expect(out.liveRound).toEqual({ round: 1, reported: 2, total: 3 })
  })

  const round1 = [match(1, 2, 1), match(3, 4, 1), bye(5, 1)]
  it('rebuilds over the published standings, with no live round while nothing newer is paired', () => {
    const out = hubStandings({ standings: roster, roster: null, matches: round1, structure: structure({ currentRoundNumber: 1 }) })
    expect(out.rows.map((e) => e.match_points).sort()).toEqual([0, 0, 3, 3, 3])
    expect(out.liveRound).toBeNull()
  })

  it('says how much of a newer round is in, from the moment it is paired', () => {
    const paired = hubStandings({ standings: roster, roster: null, matches: [...round1, open(1, 3, 2), open(5, 2, 2), bye(4, 2)], structure: structure({ currentRoundNumber: 1 }) })
    expect(paired.liveRound).toEqual({ round: 2, reported: 1, total: 3 })
    const done = hubStandings({ standings: roster, roster: null, matches: [...round1, match(1, 3, 2), match(5, 2, 2), bye(4, 2)], structure: structure({ currentRoundNumber: 1 }) })
    expect(done.liveRound).toEqual({ round: 2, reported: 3, total: 3 })
    expect(done.rows.find((e) => e.player.id === 1)).toMatchObject({ rank: 1, match_record: '2-0-0', match_points: 6 })
  })

  it('puts the top cut first by how far each player got, and leaves the bracket out of the Swiss record', () => {
    const final = match(3, 1, 2, { phase_name: 'Top 2' })
    const out = hubStandings({ standings: roster, roster: null, matches: [...round1, final], structure: structure({ currentRoundNumber: 2 }) })
    expect(ranks(out.rows).slice(0, 2)).toEqual([[3, 1, '1-0-0'], [1, 2, '1-0-0']])
    expect(out.liveRound).toBeNull()
  })
})
