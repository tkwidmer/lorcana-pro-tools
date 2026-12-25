import { describe, it, expect } from 'vitest'
import {
  TIEBREAKER_ABBR, matchResultForPlayer, swissStats, tiebreakers, splitByPhase, standingsAfterRound, isReported, isPlayedResult, latestRound,
  roundProgress, matchPlayerIds, matchesPlayerName, recordLookup, deckIdsByPlayer, formatTiebreakers,
} from '../tournamentStandings'
import * as api from '../tournamentApi'

const rel = (id) => ({ player: { id }, user_event_status: { best_identifier: `P${id}` } })
const match = (winner, loser, over = {}) => ({
  status: 'COMPLETE', winning_player: winner, games_won_by_winner: 2, games_won_by_loser: 0, games_drawn: 0,
  player_match_relationships: [rel(winner), rel(loser)], round_number: 1, phase_name: 'Swiss', ...over,
})
const bye = (id, over = {}) => ({ match_is_bye: true, status: 'COMPLETE', player_match_relationships: [rel(id)], round_number: 1, phase_name: 'Swiss', ...over })
const open = (a, b, over = {}) => match(a, b, { status: 'IN_PROGRESS', winning_player: null, ...over })
const row = (id, over = {}) => ({ player: { id, best_identifier: `Real ${id}` }, user_event_status: { best_identifier: `P${id}` }, ...over })

describe('matchResultForPlayer', () => {
  it('reads a win and a loss from each side, score first for the asking player', () => {
    const m = match(1, 2, { games_won_by_loser: 1 })
    expect(matchResultForPlayer(m, 1)).toEqual({ result: 'WIN', score: '2-1', opponent: 'P2' })
    expect(matchResultForPlayer(m, 2)).toEqual({ result: 'LOSS', score: '1-2', opponent: 'P1' })
  })
  it('reads a bye, a draw and an assigned loss', () => {
    expect(matchResultForPlayer(bye(1), 1)).toEqual({ result: 'BYE', score: '', opponent: 'BYE' })
    expect(matchResultForPlayer(match(1, 2, { match_is_intentional_draw: true }), 2)).toEqual({ result: 'DRAW', score: '—', opponent: 'P1' })
    expect(matchResultForPlayer(match(1, 2, { match_is_unintentional_draw: true }), 1).result).toBe('DRAW')
    expect(matchResultForPlayer({ match_is_loss: true, status: 'COMPLETE', player_match_relationships: [rel(1)] }, 1))
      .toEqual({ result: 'LOSS', score: '—', opponent: '—' })
  })
  it('does not read a match without a winner as a loss', () => {
    expect(matchResultForPlayer(open(1, 2), 2)).toEqual({ result: 'IN PROGRESS', score: '—', opponent: 'P1' })
    expect(matchResultForPlayer(match(1, 2, { winning_player: null }), 1).result).toBe('IN PROGRESS')
  })
})

describe('swissStats and tiebreakers', () => {
  it('scores a bye as a 2-0 win with no opponent', () => {
    const s = swissStats([1], [bye(1)]).get(1)
    expect(s).toMatchObject({ points: 3, w: 1, l: 0, d: 0, gamePoints: 6, games: 2 })
    expect(s.opponents.size).toBe(0)
  })
  it('scores a draw as one point with the games split', () => {
    const stats = swissStats([1, 2], [match(1, 2, { match_is_intentional_draw: true, games_won_by_winner: 1, games_won_by_loser: 1 })])
    expect(stats.get(1)).toMatchObject({ points: 1, d: 1, gamePoints: 3, games: 2 })
    expect(stats.get(2)).toMatchObject({ points: 1, d: 1, gamePoints: 3, games: 2 })
  })
  it('counts an assigned loss as two lost games and skips an unreported match', () => {
    const stats = swissStats([1, 2, 3], [{ match_is_loss: true, status: 'COMPLETE', player_match_relationships: [rel(1)] }, open(2, 3)])
    expect(stats.get(1)).toMatchObject({ points: 0, l: 1, gamePoints: 0, games: 2 })
    expect(stats.get(2)).toMatchObject({ points: 0, w: 0, l: 0, games: 0 })
  })
  it('keeps a record for a player the ids left out', () => {
    expect(swissStats([1], [match(9, 1)]).get(9)).toMatchObject({ points: 3, w: 1 })
  })
  it('averages unique opponents and floors each percentage at 0.33', () => {
    // 1 beat 2 (0-1, floored) and lost to 3 (1-0).
    const stats = swissStats([1, 2, 3], [match(1, 2), match(3, 1, { games_won_by_loser: 1 })])
    expect(tiebreakers(stats, 1)).toEqual({ omw: 0.665, gw: 0.6, ogw: 0.49833333 })
    expect(tiebreakers(stats, 2)).toEqual({ omw: 0.5, gw: 0.33, ogw: 0.6 })
  })
  it('gives zero opponent percentages to a player with no opponent', () => {
    expect(tiebreakers(swissStats([1], [bye(1)]), 1)).toEqual({ omw: 0, gw: 1, ogw: 0 })
  })
})

describe('splitByPhase', () => {
  it('parts the bracket matches from the Swiss ones by phase name', () => {
    const matches = [match(1, 2), match(1, 2, { phase_name: 'Top 8' }), match(3, 4, { phase_name: 'Finals' }), match(3, 4, { phase_name: 'Day 2' })]
    const { swiss, bracket } = splitByPhase(matches, ['Top 8', 'Finals'])
    expect(swiss.map((m) => m.phase_name)).toEqual(['Swiss', 'Day 2'])
    expect(bracket.map((m) => m.phase_name)).toEqual(['Top 8', 'Finals'])
  })
  it('calls everything Swiss in an event with no bracket', () => {
    expect(splitByPhase([match(1, 2)], [])).toEqual({ swiss: [match(1, 2)], bracket: [] })
  })
})

describe('standingsAfterRound', () => {
  const published = [1, 2, 3, 4].map((id) => row(id))
  const matches = [
    match(1, 2), match(3, 4),
    match(4, 1, { round_number: 2 }), match(3, 2, { round_number: 2 }),
    match(4, 3, { round_number: 3, phase_name: 'Top 2' }),
  ]
  it('ignores every match after the round', () => {
    expect(standingsAfterRound(published, matches, ['Top 2'], 1).map((e) => [e.player.id, e.match_record])).toEqual([
      [1, '1-0-0'], [3, '1-0-0'], [2, '0-1-0'], [4, '0-1-0'],
    ])
  })
  it('puts the bracket winner first once the bracket round is in', () => {
    expect(standingsAfterRound(published, matches, ['Top 2'], 2).map((e) => e.player.id)[0]).toBe(3)
    const final = standingsAfterRound(published, matches, ['Top 2'], 3)
    expect(final.map((e) => e.player.id).slice(0, 2)).toEqual([4, 3])
    expect(final.map((e) => e.rank)).toEqual([1, 2, 3, 4])
  })
})

describe('round progress', () => {
  const matches = [match(1, 2), match(3, 4, { round_number: 2 }), open(5, 6, { round_number: 2 }), bye(7, { round_number: 2 })]
  it('knows a reported match from an open one, and counts a bye as in', () => {
    expect(matches.map(isReported)).toEqual([true, true, false, true])
  })
  it('finds the latest round, 0 with no matches', () => {
    expect(latestRound(matches)).toBe(2)
    expect(latestRound([])).toBe(0)
  })
  it('counts the round\'s matches and how many are in', () => {
    expect(roundProgress(matches, 2)).toEqual({ round: 2, reported: 2, total: 3 })
    expect(roundProgress(matches, 1)).toEqual({ round: 1, reported: 1, total: 1 })
    expect(roundProgress(matches, 3)).toEqual({ round: 3, reported: 0, total: 0 })
  })
  it('knows a played result from a bye, an assigned loss and an open match', () => {
    const assigned = { match_is_loss: true, status: 'COMPLETE', player_match_relationships: [rel(8)], round_number: 2 }
    expect([...matches, assigned].map(isPlayedResult)).toEqual([true, true, false, false, false])
  })
  it('reaches N of N on a round with a bye once every table is in', () => {
    expect(roundProgress([match(1, 2), bye(3)], 1)).toEqual({ round: 1, reported: 2, total: 2 })
  })
})

describe('matchPlayerIds', () => {
  it('collects every player once, as strings', () => {
    expect([...matchPlayerIds([match(1, 2), match(2, 3), bye(4)])]).toEqual(['1', '2', '3', '4'])
    expect(matchPlayerIds([]).size).toBe(0)
  })
})

describe('matchesPlayerName', () => {
  const entry = row(7, { user_event_status: { best_identifier: '[Inkshop] Teagan' } })
  it('matches the display name or the Play Hub name, case aside', () => {
    expect(matchesPlayerName(entry, 'teag')).toBe(true)
    expect(matchesPlayerName(entry, 'real 7')).toBe(true)
    expect(matchesPlayerName(entry, 'zed')).toBe(false)
    expect(matchesPlayerName(entry, '')).toBe(true)
  })
  it('expects the term already lowercased', () => {
    expect(matchesPlayerName(entry, 'Teag')).toBe(false)
  })
  it('survives a missing name', () => {
    expect(matchesPlayerName({ player: { id: 1 }, user_event_status: { best_identifier: 'Amy' } }, 'am')).toBe(true)
    expect(matchesPlayerName({ player: { id: 1 }, user_event_status: {} }, 'am')).toBe(false)
  })
})

describe('recordLookup', () => {
  const rows = [row(1, { match_record: '3-0-0' }), row('2', { match_record: '1-2-0' })]
  it('finds a record by id, number or string', () => {
    const recordOf = recordLookup(rows)
    expect(recordOf('1')).toBe('3-0-0')
    expect(recordOf(2)).toBe('1-2-0')
  })
  it('is empty for an unknown player or before any rows', () => {
    expect(recordLookup(rows)(9)).toBe('')
    expect(recordLookup(null)(1)).toBe('')
  })
})

describe('deckIdsByPlayer', () => {
  it('maps the registrations that carry a deck id, by player id string', () => {
    const regs = [{ user: { id: 1 }, deck_id: 'a' }, { user: { id: 2 }, deck_id: null }, { user: { id: 3 }, deck_id: 77 }]
    expect([...deckIdsByPlayer(regs)]).toEqual([['1', 'a'], ['3', 77]])
    expect(deckIdsByPlayer([]).size).toBe(0)
  })
})

describe('tiebreaker labels', () => {
  it('abbreviates the three Play Hub tiebreakers formatTiebreakers() lists', () => {
    expect(formatTiebreakers({}, []).ordered.map((t) => TIEBREAKER_ABBR[t.key])).toEqual(['OMW', 'GW', 'OGW'])
  })
})

describe('tournamentApi', () => {
  it('still exports the standings helpers its other importers read', () => {
    for (const name of ['matchResultForPlayer', 'swissStats', 'tiebreakers', 'liveStandings', 'standingsAfterRound', 'registrationsToRosterEntries', 'formatTiebreakers']) {
      expect(typeof api[name]).toBe('function')
    }
  })
})
