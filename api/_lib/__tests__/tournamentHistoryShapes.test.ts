import { describe, it, expect, vi } from 'vitest'
import {
  ID_RE,
  extractEventId,
  parseCsv,
  eventShape,
  matchShape,
  standingShape,
  playerEventShape,
  playerHistoryEventShape,
  playerHistoryTotals,
  headToHeadMatchShape,
  metRecordOf,
  ratingRow,
  disqualifiedEventsByPlayer,
  teamShape,
  memberShape,
} from '../tournamentHistoryShapes'
import { fail } from '../tournamentHistoryHttp'
import { firstValue } from '../request'

describe('firstValue', () => {
  it('takes the first of a repeated header or query value', () => {
    expect(firstValue(['a', 'b'])).toBe('a')
    expect(firstValue('a')).toBe('a')
    expect(firstValue(undefined)).toBeUndefined()
    expect(firstValue([])).toBeUndefined()
  })
})

describe('fail', () => {
  it('logs the cause and answers with the fixed message only', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out: any = {}
    const res: any = { status(c: number) { out.status = c; return res }, json(p: any) { out.json = p; return res } }
    fail(res, 'events', new Error('relation does not exist'), 'Failed to load events')
    expect(out).toEqual({ status: 500, json: { error: 'Failed to load events' } })
    expect(log).toHaveBeenCalledWith('tournament-history events failed:', 'relation does not exist')
    fail(res, 'live-majors', 'plain', 'Upstream down', 502)
    expect(out).toEqual({ status: 502, json: { error: 'Upstream down' } })
    expect(log).toHaveBeenLastCalledWith('tournament-history live-majors failed:', 'plain')
    log.mockRestore()
  })
})

describe('ID_RE', () => {
  it('takes ids of letters, digits, _ and - up to 64 long, and nothing that could reach a filter', () => {
    for (const ok of ['8770', 'abc_DEF-1', 'a'.repeat(64)]) expect(ID_RE.test(ok), ok).toBe(true)
    for (const bad of ['', 'a'.repeat(65), '1,2', '1.eq.2', 'a b', '../x', '1)']) expect(ID_RE.test(bad), bad).toBe(false)
  })
})

describe('extractEventId', () => {
  it('takes a bare id as it is', () => {
    expect(extractEventId('900')).toBe('900')
    expect(extractEventId('abc-1')).toBe('abc-1')
  })
  it('reads the numeric id out of an event URL', () => {
    expect(extractEventId('https://tcg.ravensburgerplay.com/events/12345')).toBe('12345')
    expect(extractEventId('https://tcg.ravensburgerplay.com/events/12345/standings?x=1')).toBe('12345')
  })
  it('answers null when there is none', () => {
    expect(extractEventId('https://tcg.ravensburgerplay.com/stores/5')).toBeNull()
    expect(extractEventId('https://x/events/abc')).toBeNull()
    expect(extractEventId('')).toBeNull()
  })
})

describe('parseCsv', () => {
  it('splits, trims and drops empties', () => {
    expect(parseCsv(' 1, 2 ,,3 ')).toEqual(['1', '2', '3'])
    expect(parseCsv('1:2')).toEqual(['1:2'])
    expect(parseCsv('')).toEqual([])
    expect(parseCsv(undefined)).toEqual([])
    expect(parseCsv(' , ')).toEqual([])
  })
})

describe('eventShape', () => {
  it('renames the columns', () => {
    expect(eventShape({
      id: 'db', rph_event_id: '900', event_name: 'DLC', event_url: 'u', event_date: '2026-11-14', store_name: 'Hall', gameplay_format: 'Core',
      starting_player_count: 800, top_cut_size: 8, has_elimination: true, total_swiss_rounds: 9, event_tier: 'challenge', best_of_prizing: true, raw_event_details: {},
    })).toEqual({
      eventId: '900', eventName: 'DLC', eventUrl: 'u', eventDate: '2026-11-14', storeName: 'Hall', gameplayFormat: 'Core',
      startingPlayerCount: 800, topCutSize: 8, hasElimination: true, totalSwissRounds: 9, eventTier: 'challenge', bestOfPrizing: true,
    })
  })
  it('defaults what a sparse row lacks', () => {
    expect(eventShape({ rph_event_id: '1', event_name: 'Bare' })).toEqual({
      eventId: '1', eventName: 'Bare', eventUrl: null, eventDate: null, storeName: null, gameplayFormat: null,
      startingPlayerCount: null, topCutSize: null, hasElimination: false, totalSwissRounds: 0, eventTier: null, bestOfPrizing: false,
    })
  })
})

describe('matchShape', () => {
  const row = { round_number: 3, phase_name: 'Swiss', table_number: 12, player1_id: '1', player1_name: 'Ann', player2_id: '2', player2_name: 'Bo', winner_id: '2', is_bye: false, is_draw: false, games_won_by_winner: 2, games_won_by_loser: 1 }
  it('nests the two players under the given event id', () => {
    expect(matchShape(row, '900')).toEqual({
      eventId: '900', roundNumber: 3, phaseName: 'Swiss', tableNumber: 12, player1: { id: '1', name: 'Ann' }, player2: { id: '2', name: 'Bo' },
      winnerId: '2', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 1,
    })
  })
  it('has no second player on a bye, and nulls what is missing', () => {
    expect(matchShape({ round_number: 1, player1_id: '1', player2_id: null, is_bye: true }, null)).toEqual({
      eventId: null, roundNumber: 1, phaseName: null, tableNumber: null, player1: { id: '1', name: null }, player2: null,
      winnerId: null, isBye: true, isDraw: false, gamesWonByWinner: null, gamesWonByLoser: null,
    })
  })
  it('keeps a zero game count', () => {
    expect(matchShape({ ...row, games_won_by_loser: 0 }, '900').gamesWonByLoser).toBe(0)
  })
})

describe('standingShape', () => {
  it('makes the flags booleans and passes the rest through', () => {
    expect(standingShape({ rph_player_id: '1', player_name: 'Ann', rank: 1, match_points: 27, record: '9-0-0', made_top_cut: 1, made_day_two: null, inks: ['amber', 'steel'], disqualified: undefined, id: 'x' })).toEqual({
      playerId: '1', playerName: 'Ann', rank: 1, matchPoints: 27, record: '9-0-0', madeTopCut: true, madeDayTwo: false, inks: ['amber', 'steel'], disqualified: false,
    })
    expect(standingShape({ rph_player_id: '2', player_name: 'Bo', rank: null, match_points: null, record: null, inks: null, disqualified: true })).toMatchObject({ rank: null, inks: null, disqualified: true })
  })
})

const finish = (over: object = {}, event: object | null = {}) => ({
  player_name: 'Ann', rank: 3, match_points: 24, record: '8-1-0', made_top_cut: true, made_day_two: true, inks: ['amber', 'steel'], won_best_of: true, disqualified: false,
  event: event && { rph_event_id: '900', event_name: 'DLC', event_date: '2026-11-14', store_name: 'Hall', top_cut_size: 8, starting_player_count: 800, gameplay_format: 'Core', event_tier: 'challenge', best_of_prizing: true, ...event },
  ...over,
})

describe('playerEventShape', () => {
  it('shapes a finish with its event', () => {
    expect(playerEventShape(finish())).toEqual({
      eventId: '900', eventName: 'DLC', eventDate: '2026-11-14', storeName: 'Hall', gameplayFormat: 'Core', eventTier: 'challenge', rank: 3, matchPoints: 24,
      record: '8-1-0', madeTopCut: true, inks: ['amber', 'steel'], wonBestOf: true, disqualified: false, topCutSize: 8, startingPlayerCount: 800,
    })
  })
  it('counts a Best Of only where the event has Best Of prizing on', () => {
    expect(playerEventShape(finish({}, { best_of_prizing: false })).wonBestOf).toBe(false)
    expect(playerEventShape(finish({ won_best_of: false })).wonBestOf).toBe(false)
    expect(playerEventShape(finish({ won_best_of: null }, { best_of_prizing: null })).wonBestOf).toBe(false)
  })
  it('survives a finish whose event is gone', () => {
    expect(playerEventShape(finish({ inks: undefined, disqualified: null }, null))).toMatchObject({
      eventId: null, eventName: null, eventDate: null, storeName: null, gameplayFormat: null, eventTier: null, inks: null, wonBestOf: false, disqualified: false, topCutSize: null, startingPlayerCount: null,
    })
  })
})

describe('playerHistoryEventShape and playerHistoryTotals', () => {
  const parents = [{ store_name: 'Hall', event_date: '2026-11-14', event_tier: 'challenge' }]
  const dlc = playerHistoryEventShape(finish(), parents)
  const side = playerHistoryEventShape(finish({ made_top_cut: true, made_day_two: false }, { rph_event_id: '899', event_tier: 'side_events', event_date: '2026-11-13', starting_player_count: 300 }), parents)
  const ccq = playerHistoryEventShape(finish({ made_top_cut: false, made_day_two: false }, { rph_event_id: '700', event_tier: null, store_name: 'Shop', starting_player_count: 120 }), parents)
  const local = playerHistoryEventShape(finish({ made_top_cut: true }, { rph_event_id: '600', event_tier: null, store_name: 'Shop', starting_player_count: 40 }), parents)

  it('tags side events and majors', () => {
    expect(dlc).toEqual({
      eventId: '900', eventName: 'DLC', eventDate: '2026-11-14', storeName: 'Hall', eventTier: 'challenge', rank: 3, matchPoints: 24, record: '8-1-0',
      madeTopCut: true, madeDayTwo: true, topCutSize: 8, startingPlayerCount: 800, sideEvent: false, major: true,
    })
    expect(side).toMatchObject({ sideEvent: true, major: false })
    expect(ccq).toMatchObject({ sideEvent: false, major: true })
    expect(local).toMatchObject({ sideEvent: false, major: false })
  })
  it('treats a finish whose event is gone as neither', () => {
    expect(playerHistoryEventShape(finish({}, null), parents)).toMatchObject({ eventId: null, sideEvent: false, major: false })
  })
  it('counts top cuts and Day 2s over majors only, and every event played', () => {
    expect(playerHistoryTotals([dlc, side, ccq, local])).toEqual({ topCutCount: 1, dayTwoCount: 1, majorsPlayed: 2, eventsPlayed: 4 })
    expect(playerHistoryTotals([])).toEqual({ topCutCount: 0, dayTwoCount: 0, majorsPlayed: 0, eventsPlayed: 0 })
  })
})

describe('headToHeadMatchShape and metRecordOf', () => {
  it('shapes a meeting, with or without its event', () => {
    const row = { round_number: 2, phase_name: 'Swiss', winner_id: '1', is_draw: false, is_bye: false, games_won_by_winner: 2, games_won_by_loser: 0 }
    expect(headToHeadMatchShape({ ...row, event: { rph_event_id: '900', event_name: 'DLC', event_date: '2026-11-14' } })).toEqual({
      eventId: '900', eventName: 'DLC', eventDate: '2026-11-14', roundNumber: 2, phaseName: 'Swiss', winnerId: '1', isDraw: false, isBye: false, gamesWonByWinner: 2, gamesWonByLoser: 0,
    })
    expect(headToHeadMatchShape({ ...row, event: null })).toMatchObject({ eventId: null, eventName: null, eventDate: null })
  })
  it('counts wins for each player and draws', () => {
    const m = (winnerId: string | null, isDraw = false) => ({ winnerId, isDraw })
    expect(metRecordOf([m('1'), m('1'), m('2'), m(null, true)], '1', '2')).toEqual({ playerAWins: 2, playerBWins: 1, draws: 1 })
    expect(metRecordOf([m('1'), m('2')], '2', '1')).toEqual({ playerAWins: 1, playerBWins: 1, draws: 0 })
  })
  it('counts a match with no winner as a draw, a flagged draw even with a winner, and a stranger as nobody', () => {
    const m = (winnerId: string | null, isDraw = false) => ({ winnerId, isDraw })
    expect(metRecordOf([m(null), m('1', true), m('9')], '1', '2')).toEqual({ playerAWins: 0, playerBWins: 0, draws: 2 })
    expect(metRecordOf([], '1', '2')).toEqual({ playerAWins: 0, playerBWins: 0, draws: 0 })
  })
})

describe('ratingRow', () => {
  const row = { player_id: '1', player_name: 'Ann', rating: '1712.5', rd: '60.25', matches: 30, wins: 20, losses: 9, draws: 1, last_event_date: '2026-11-14', updated_at: 'now', history: [{ rating: 1500 }, { rating: 1700 }, { rating: 1712.5 }] }
  it('numbers the rating and gives the change from the previous rated event', () => {
    expect(ratingRow(row)).toEqual({ playerId: '1', playerName: 'Ann', rating: 1712.5, rd: 60.25, matches: 30, wins: 20, losses: 9, draws: 1, lastEventDate: '2026-11-14', delta: 12.5 })
  })
  it('has no change after a single rated event', () => {
    expect(ratingRow({ ...row, history: [{ rating: 1712.5 }] }).delta).toBeNull()
    expect(ratingRow({ ...row, history: [] }).delta).toBeNull()
  })
  it('gives a negative change for a drop', () => {
    expect(ratingRow({ ...row, rating: 1650, history: [{ rating: 1700 }, { rating: 1650 }] }).delta).toBe(-50)
  })
})

describe('disqualifiedEventsByPlayer', () => {
  it('groups event ids by player, in list order', () => {
    expect(disqualifiedEventsByPlayer([
      { playerId: '1', eventId: '900' },
      { playerId: '2', eventId: '900' },
      { playerId: '1', eventId: '880' },
    ])).toEqual({ '1': ['900', '880'], '2': ['900'] })
    expect(disqualifiedEventsByPlayer([])).toEqual({})
  })
})

describe('teamShape and memberShape', () => {
  it('shapes a team without its manager', () => {
    expect(teamShape({ id: 't', slug: 'ink-co', name: 'Ink Co', url: 'https://ink.example', logo_url: 'https://x/logo.png', disbanded_on: '2026-01-01', manager_user_id: 'secret', created_at: 'c' })).toEqual({
      id: 't', slug: 'ink-co', name: 'Ink Co', url: 'https://ink.example', logoUrl: 'https://x/logo.png', disbandedOn: '2026-01-01',
    })
    expect(teamShape({ id: 't', slug: 'ink-co', name: 'Ink Co' })).toEqual({ id: 't', slug: 'ink-co', name: 'Ink Co', url: null, logoUrl: null, disbandedOn: null })
  })
  it('shapes a member', () => {
    expect(memberShape({ id: 'm', team_id: 't', rph_player_id: '1', player_name: 'Ann', joined_on: null, left_on: '2026-01-01' })).toEqual({ id: 'm', playerId: '1', playerName: 'Ann', joinedOn: null, leftOn: '2026-01-01' })
  })
})
