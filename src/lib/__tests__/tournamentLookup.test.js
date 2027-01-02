import { describe, it, expect } from 'vitest'
import { lookupRows, playerCutResult, pointsAsRecord, formatTime, formatAgo, fieldStrength } from '../tournamentLookup'

const rel = (id) => ({ player: { id }, user_event_status: { best_identifier: `P${id}` } })
const match = (winner, loser, round, over = {}) => ({
  status: 'COMPLETE', winning_player: winner, games_won_by_winner: 2, games_won_by_loser: 0, games_drawn: 0,
  player_match_relationships: [rel(winner), rel(loser)], round_number: round, phase_name: 'Swiss', ...over,
})
const open = (a, b, round) => match(a, b, round, { status: 'IN_PROGRESS', winning_player: null })
const bye = (id, round) => ({ match_is_bye: true, status: 'COMPLETE', player_match_relationships: [rel(id)], round_number: round, phase_name: 'Swiss' })
const row = (id, rank, points) => ({ id: `s${id}`, rank, player: { id }, user_event_status: { best_identifier: `P${id}` }, match_points: points, match_record: `${points / 3}-0-0` })
const structure = (over = {}) => ({ eliminationPhaseNames: ['Top 2'], currentRoundNumber: 1, isElimination: false, ...over })

// Round 1 as Play Hub published it: 1 and 3 won.
const published = [row(1, 1, 3), row(3, 2, 3), row(2, 3, 0), row(4, 4, 0)]
const round1 = [match(1, 2, 1), match(3, 4, 1)]

describe('lookupRows', () => {
  it('has nothing to show before the matches or the structure load', () => {
    expect(lookupRows({ allMatches: null, structure: structure(), allStandings: published, roster: null })).toEqual({ rows: null, liveRound: null })
    expect(lookupRows({ allMatches: round1, structure: null, allStandings: published, roster: null })).toEqual({ rows: null, liveRound: null })
  })

  it('gives Play Hub\'s published standings as they are when no newer round has a result', () => {
    const out = lookupRows({ allMatches: [...round1, open(1, 3, 2), open(2, 4, 2)], structure: structure(), allStandings: published, roster: null })
    expect(out.rows).toBe(published)
    expect(out.liveRound).toBeNull()
  })

  it('recalculates from the matches once the unpublished round has a result', () => {
    const out = lookupRows({ allMatches: [...round1, match(3, 1, 2), open(2, 4, 2)], structure: structure(), allStandings: published, roster: null })
    expect(out.rows.map((e) => [e.player.id, e.rank, e.match_points, e.match_record])).toEqual([
      [3, 1, 6, '2-0-0'], [1, 2, 3, '1-1-0'], [4, 3, 0, '0-1-0'], [2, 4, 0, '0-1-0'], // 4 lost to the leader: the better OMW
    ])
    expect(out.liveRound).toEqual({ round: 2, reported: 1, total: 2 })
  })

  it('does not go live on a bye alone', () => {
    const idle = lookupRows({ allMatches: [...round1, bye(1, 2), open(2, 4, 2)], structure: structure(), allStandings: published, roster: null })
    expect(idle).toEqual({ rows: published, liveRound: null })
  })

  // A bye is a result the standings already count, so a round with one can
  // reach "N of N": once every table has reported, nothing is left to wait for.
  it('counts the bye among the results in, so a finished round reads N of N', () => {
    const live = lookupRows({ allMatches: [...round1, bye(1, 2), match(2, 4, 2)], structure: structure(), allStandings: published, roster: null })
    expect(live.liveRound).toEqual({ round: 2, reported: 2, total: 2 })
    expect(live.rows.find((e) => e.player.id === 1).match_points).toBe(6) // the bye's 3 points are in the rows
    const partly = lookupRows({ allMatches: [...round1, bye(1, 2), match(2, 4, 2), open(3, 5, 2)], structure: structure(), allStandings: published, roster: null })
    expect(partly.liveRound).toEqual({ round: 2, reported: 2, total: 3 })
  })

  it('ranks the registered players in round 1, before Play Hub has any standings', () => {
    const roster = [1, 2, 3, 4].map((id) => ({ ...row(id, null, 0), match_record: '0-0-0' }))
    const waiting = lookupRows({ allMatches: [open(1, 2, 1)], structure: structure({ currentRoundNumber: null }), allStandings: null, roster })
    expect(waiting).toEqual({ rows: null, liveRound: null })
    const out = lookupRows({ allMatches: [match(2, 1, 1), open(3, 4, 1)], structure: structure({ currentRoundNumber: null }), allStandings: null, roster })
    expect(out.rows.map((e) => e.player.id)).toEqual([2, 1, 3, 4])
    expect(out.liveRound).toEqual({ round: 1, reported: 1, total: 2 })
  })

  it('puts the bracket in final order and stops recalculating once the event is in it', () => {
    const final = match(3, 1, 2, { phase_name: 'Top 2' })
    const out = lookupRows({ allMatches: [...round1, final], structure: structure({ isElimination: true }), allStandings: published, roster: null })
    expect(out.rows.map((e) => [e.player.id, e.rank])).toEqual([[3, 1], [1, 2], [2, 3], [4, 4]])
    expect(out.liveRound).toBeNull()
  })
})

describe('playerCutResult', () => {
  const matches = [...round1, match(3, 1, 2, { phase_name: 'Top 2' })]
  it('reads the cut from the Swiss matches and who is in the bracket', () => {
    expect(playerCutResult(1, published, matches, ['Top 2'])).toMatchObject({ made: true, seed: 1, points: 3, cutSize: 2, cutPoints: 3 })
    expect(playerCutResult(2, published, matches, ['Top 2'])).toMatchObject({ made: false, points: 0, cutPoints: 3 })
  })
  it('does not count a bracket win toward the Swiss points', () => {
    expect(playerCutResult(3, published, matches, ['Top 2']).points).toBe(3)
  })
  it('is null without a bracket', () => {
    expect(playerCutResult(1, published, round1, ['Top 2'])).toBeNull()
  })
})

describe('pointsAsRecord', () => {
  it('writes whole wins as a record over the Swiss rounds', () => {
    expect(pointsAsRecord(18, 8)).toBe('6-2 (18 pts)')
    expect(pointsAsRecord(0, 8)).toBe('0-8 (0 pts)')
    expect(pointsAsRecord(24, 8)).toBe('8-0 (24 pts)')
  })
  it('leaves points with a draw in them, or more than the rounds allow, as points', () => {
    expect(pointsAsRecord(19, 8)).toBe('19 pts')
    expect(pointsAsRecord(27, 8)).toBe('27 pts')
    expect(pointsAsRecord(null, 8)).toBe('null pts')
  })
})

describe('formatTime', () => {
  it('shows minutes and seconds under an hour', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(3599)).toBe('59:59')
  })
  it('adds the hours from one hour up', () => {
    expect(formatTime(3600)).toBe('1:00:00')
    expect(formatTime(3725)).toBe('1:02:05')
  })
})

describe('formatAgo', () => {
  const now = 1_000_000
  it('goes from just now to seconds to whole minutes', () => {
    expect(formatAgo(now - 4_999, now)).toBe('just now')
    expect(formatAgo(now - 5_000, now)).toBe('5s ago')
    expect(formatAgo(now - 59_999, now)).toBe('59s ago')
    expect(formatAgo(now - 60_000, now)).toBe('1m ago')
    expect(formatAgo(now - 185_000, now)).toBe('3m ago')
  })
  it('never goes negative for a time ahead of the clock', () => {
    expect(formatAgo(now + 5_000, now)).toBe('just now')
  })
})

describe('fieldStrength', () => {
  const ratings = new Map([['1', { rating: 1700, rd: 60 }], ['2', { rating: 1500, rd: 200 }]])
  const played = new Map([['1', [{ eventId: '900' }]], ['3', [{ eventId: '900' }, { eventId: '901' }]]])

  it('averages the rated players and counts championship and Worlds players', () => {
    expect(fieldStrength([1, 2, 3, 4], ratings, played, new Set(['3']))).toEqual({
      players: 4, rated: 2, averageRating: 1600, championships: 2, worlds: 1,
    })
  })

  it('leaves out the championship being looked at', () => {
    expect(fieldStrength([1, 3], ratings, played, new Set(), '900').championships).toBe(1)
  })

  it('has no average when nobody is rated', () => {
    expect(fieldStrength([4], ratings, played, new Set())).toMatchObject({ rated: 0, averageRating: null })
  })
})
