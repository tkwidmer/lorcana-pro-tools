import { describe, it, expect, vi, beforeEach } from 'vitest'

// api/tournament-history.ts end to end over a mocked archive: what each
// endpoint reads, writes, purges and answers.

const db = vi.hoisted(() => ({
  admin: true,
  fns: {} as Record<string, any>,
}))

function mocked(names: string[]) {
  return Object.fromEntries(names.map((n) => [n, (...args: any[]) => db.fns[n](...args)]))
}

vi.mock('../requireAdmin.js', () => ({
  requireAdmin: async (_req: any, res: any) => (db.admin ? 'admin-1' : (res.status(403).json({ error: 'Admin access required' }), null)),
  requireSession: async () => 'user-1',
  requireUserWithTier: async () => ({ id: 'admin-1', isAdmin: db.admin }),
  isCronRequest: () => false,
}))
vi.mock('@vercel/functions', () => ({ dangerouslyDeleteByTag: (...a: any[]) => db.fns.purge(...a) }))
vi.mock('../tournamentHistorySupabase.js', () =>
  mocked(['getPlayerHistory', 'getHeadToHead', 'searchPlayers', 'listRecentImports', 'getAllImportedEventIds', 'getPairingBadges', 'listEvents', 'getWinners', 'getEventByRphId', 'getEventStandings', 'getEventMatches', 'getEventAllMatches', 'getEventPlayerMatches', 'getPlayerMatches', 'listDisqualifications', 'listEventsSince', 'listStandingsThrough', 'listStandingsLevelWith', 'listEventPlayers', 'getMajorParents'])
)
vi.mock('../tournamentHistoryWrites.js', () =>
  mocked(['upsertEvent', 'upsertStandings', 'upsertMatches', 'setBestOfWinners', 'setBestOfPrizing', 'setStandingDisqualified', 'setStandingInks'])
)
vi.mock('../tournamentHistoryRatings.js', () => mocked(['recomputeRatings', 'getTopRatings', 'searchRatings', 'getPlayerRating', 'listRatingHistories']))
vi.mock('../teamsSupabase.js', () =>
  mocked(['listTeams', 'getTeamBySlug', 'getTeamById', 'listMembers', 'listAllMembers', 'getMemberById', 'getStandingsForPlayers', 'upsertTeam', 'upsertMember', 'deleteMember', 'dissolveTeam', 'reinstateTeam', 'listTeamsManagedBy', 'listTeamsForPlayer', 'listTeamsWithManagerEmail', 'memberCounts', 'findProfileByEmail'])
)
vi.mock('../tournamentImport.js', async (original) => ({
  ...(await original<object>()),
  ...mocked(['fetchEventDetailsServer', 'fetchFinalStandings', 'fetchAllRoundMatchesServer']),
}))
vi.mock('../tournamentDiscovery.js', async (original) => ({
  ...(await original<object>()),
  ...mocked(['discoverCandidateEvents']),
}))

import handler from '../../tournament-history'

async function call(method: string, query: Record<string, string>, body?: unknown) {
  const out: { status?: number; json?: any; headers: Record<string, string> } = { headers: {} }
  const res: any = {
    status(code: number) { out.status = code; return res },
    json(payload: any) { out.json = payload; return res },
    setHeader(k: string, v: string) { out.headers[k] = v },
  }
  await handler({ method, query, body, headers: {} } as any, res)
  return out
}
const get = (endpoint: string, query: Record<string, string> = {}) => call('GET', { endpoint, ...query })
const post = (endpoint: string, body?: unknown) => call('POST', { endpoint }, body)

const PUBLIC_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600'
const TEAM_ID = '11111111-1111-4111-8111-111111111111'
const MEMBER_ID = '22222222-2222-4222-8222-222222222222'

const eventRow = {
  id: 'db-1', rph_event_id: '900', event_name: 'DLC Test', event_url: 'https://x/events/900', event_date: '2026-11-14',
  store_name: 'Hall', gameplay_format: 'Core Constructed', starting_player_count: 800, top_cut_size: 8, has_elimination: true,
  total_swiss_rounds: 9, event_tier: 'challenge', best_of_prizing: true,
  raw_event_details: { timezone: 'Europe/London', tournament_phases: [{ round_type: 'SWISS', phase_name: 'Swiss' }, { round_type: 'RANKED_SINGLE_ELIMINATION', phase_name: 'Top 8' }] },
}
const eventJson = {
  eventId: '900', eventName: 'DLC Test', eventUrl: 'https://x/events/900', eventDate: '2026-11-14', storeName: 'Hall',
  gameplayFormat: 'Core Constructed', startingPlayerCount: 800, topCutSize: 8, hasElimination: true, totalSwissRounds: 9,
  eventTier: 'challenge', bestOfPrizing: true,
}
const matchRow = {
  round_number: 10, phase_name: 'Top 8', table_number: 1, player1_id: '1', player1_name: 'Ann', player2_id: '2', player2_name: 'Bo',
  winner_id: '1', is_bye: 0, is_draw: null, games_won_by_winner: 2, games_won_by_loser: 1,
}
const matchJson = {
  eventId: '900', roundNumber: 10, phaseName: 'Top 8', tableNumber: 1, player1: { id: '1', name: 'Ann' }, player2: { id: '2', name: 'Bo' },
  winnerId: '1', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 1,
}
const byeRow = { round_number: 1, player1_id: '1', player2_id: null, is_bye: true, is_draw: false }
const byeJson = {
  eventId: '900', roundNumber: 1, phaseName: null, tableNumber: null, player1: { id: '1', name: null }, player2: null,
  winnerId: null, isBye: true, isDraw: false, gamesWonByWinner: null, gamesWonByLoser: null,
}
const team = { id: TEAM_ID, slug: 'ink-co', name: 'Ink Co', url: null, logo_url: null, disbanded_on: null, manager_user_id: 'mgr-1' }
const teamJson = { id: TEAM_ID, slug: 'ink-co', name: 'Ink Co', url: null, logoUrl: null, disbandedOn: null }
const member = { id: MEMBER_ID, team_id: TEAM_ID, rph_player_id: '1', player_name: 'Ann', joined_on: null, left_on: null }

beforeEach(() => {
  db.admin = true
  db.fns = new Proxy({} as Record<string, any>, {
    get(target, name: string) {
      return (target[name] ??= vi.fn(async () => { throw new Error(`unexpected ${name}()`) }))
    },
  })
  db.fns.purge = vi.fn(async () => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('dispatch', () => {
  it('answers 400 to an unknown GET endpoint and 405 to the wrong method', async () => {
    expect(await get('nope')).toMatchObject({ status: 400, json: { error: 'Missing or invalid endpoint param' } })
    expect(await call('POST', { endpoint: 'events' })).toMatchObject({ status: 405, headers: { Allow: 'GET' } })
    for (const endpoint of ['import', 'recompute-ratings', 'ink-pairs', 'best-of-prizing', 'disqualify', 'team-save', 'team-member-save', 'team-member-delete', 'team-dissolve', 'team-reinstate']) {
      expect(await get(endpoint), endpoint).toMatchObject({ status: 405, headers: { Allow: 'POST' } })
    }
  })
})

describe('archive reads', () => {
  it('events: every event with its winner', async () => {
    db.fns.listEvents = vi.fn(async () => [eventRow, { id: 'db-2', rph_event_id: '901', event_name: 'Bare' }])
    db.fns.getWinners = vi.fn(async () => new Map([['db-1', { playerId: '1', playerName: 'Ann' }]]))
    const out = await get('events')
    expect(out.status).toBe(200)
    expect(out.headers['Cache-Control']).toBe(PUBLIC_CACHE)
    expect(out.json.events).toEqual([
      { ...eventJson, winner: { playerId: '1', playerName: 'Ann' } },
      { eventId: '901', eventName: 'Bare', eventUrl: null, eventDate: null, storeName: null, gameplayFormat: null, startingPlayerCount: null, topCutSize: null, hasElimination: false, totalSwissRounds: 0, eventTier: null, bestOfPrizing: false, winner: null },
    ])
  })

  it('event: validates the id, 404s an unknown one, and shapes standings, bracket and teams', async () => {
    expect(await get('event', { eventId: 'a b' })).toMatchObject({ status: 400, json: { error: 'Invalid eventId' } })
    db.fns.getEventByRphId = vi.fn(async () => null)
    expect(await get('event', { eventId: '900' })).toMatchObject({ status: 404, json: { error: 'Event not found' } })

    db.fns.getEventByRphId = vi.fn(async () => eventRow)
    db.fns.getEventStandings = vi.fn(async () => [
      { rph_player_id: '1', player_name: 'Ann', rank: 1, match_points: 27, record: '9-0-0', made_top_cut: true, made_day_two: null, inks: ['amber', 'steel'], disqualified: null },
    ])
    db.fns.getEventMatches = vi.fn(async () => [matchRow])
    db.fns.listTeams = vi.fn(async () => [team])
    db.fns.listAllMembers = vi.fn(async () => [member])
    const out = await get('event', { eventId: '900' })
    expect(db.fns.getEventMatches).toHaveBeenCalledWith('db-1', 'Top 8')
    expect(out.headers).toEqual({ 'Cache-Control': PUBLIC_CACHE, 'Vercel-Cache-Tag': 'event-900,teams' })
    expect(out.json).toEqual({
      event: { ...eventJson, tiedLine: 32 },
      teams: [{ slug: 'ink-co', name: 'Ink Co', logoUrl: null, bestRank: 1, bestPlayer: { playerId: '1', playerName: 'Ann' }, wins: 9, losses: 0, draws: 0, members: [{ playerId: '1', playerName: 'Ann', rank: 1, record: '9-0-0', madeTopCut: true }] }],
      standings: [{ playerId: '1', playerName: 'Ann', rank: 1, matchPoints: 27, record: '9-0-0', madeTopCut: true, madeDayTwo: false, inks: ['amber', 'steel'], disqualified: false }],
      bracket: [matchJson],
    })
  })

  it('event: reads no bracket for an event without an elimination phase', async () => {
    db.fns.getEventByRphId = vi.fn(async () => ({ ...eventRow, raw_event_details: {} }))
    db.fns.getEventStandings = vi.fn(async () => [])
    db.fns.listTeams = vi.fn(async () => [])
    db.fns.listAllMembers = vi.fn(async () => [])
    const out = await get('event', { eventId: '900' })
    expect(out.json).toMatchObject({ bracket: [], standings: [], teams: [] })
    expect(db.fns.getEventMatches).not.toHaveBeenCalled()
  })

  it('event-matches and event-player: the same match shape, byes included', async () => {
    db.fns.getEventByRphId = vi.fn(async () => eventRow)
    db.fns.getEventAllMatches = vi.fn(async () => [matchRow, byeRow])
    const all = await get('event-matches', { eventId: '900' })
    expect(all.headers['Vercel-Cache-Tag']).toBe('event-900')
    expect(all.json).toEqual({ matches: [matchJson, byeJson] })

    db.fns.getEventPlayerMatches = vi.fn(async () => [matchRow])
    expect(await get('event-player', { eventId: '900' })).toMatchObject({ status: 400, json: { error: 'Invalid playerId' } })
    expect(await get('event-player', { eventId: '900', playerId: '1,x' })).toMatchObject({ status: 400 })
    const one = await get('event-player', { eventId: '900', playerId: '1' })
    expect(db.fns.getEventPlayerMatches).toHaveBeenCalledWith('db-1', '1')
    expect(one.json).toEqual({ matches: [matchJson] })
  })

  const history = [
    { player_name: 'Ann W', rank: 3, match_points: 24, record: '8-1-0', made_top_cut: 1, made_day_two: true, inks: ['amber', 'steel'], won_best_of: true, disqualified: null,
      event: { rph_event_id: '900', event_name: 'DLC Test', event_date: '2026-11-14', store_name: 'Hall', top_cut_size: 8, starting_player_count: 800, gameplay_format: 'Core Constructed', event_tier: 'challenge', event_url: 'u', best_of_prizing: true } },
    { player_name: 'Ann', rank: 40, match_points: 9, record: '3-3-0', made_top_cut: false, made_day_two: false, inks: null, won_best_of: true, disqualified: true,
      event: { rph_event_id: '899', event_name: 'Side Sealed', event_date: '2026-11-13', store_name: 'Hall', top_cut_size: null, starting_player_count: 300, gameplay_format: null, event_tier: 'side_events', event_url: 'u', best_of_prizing: false } },
    { player_name: 'Ann W', rank: 9, match_points: 15, record: '5-2-0', made_top_cut: false, made_day_two: false, inks: null, won_best_of: false, disqualified: false, event: null },
  ]

  it('player: 404s an unknown player, else events, matches, names, rating and teams', async () => {
    expect(await get('player', { playerId: 'no way' })).toMatchObject({ status: 400, json: { error: 'Invalid playerId' } })
    db.fns.getPlayerMatches = vi.fn(async () => [{ ...matchRow, event: { rph_event_id: '900' } }, { ...matchRow }])
    db.fns.getPlayerRating = vi.fn(async () => ({ rating: 1700 }))
    db.fns.listTeamsForPlayer = vi.fn(async () => [
      { joined_on: '2026-01-01', left_on: null, team: { slug: 'ink-co', name: 'Ink Co', disbanded_on: null } },
      { joined_on: null, left_on: null, team: null },
    ])
    db.fns.getPlayerHistory = vi.fn(async () => [])
    expect(await get('player', { playerId: '1' })).toMatchObject({ status: 404, json: { error: 'Player not found' } })

    db.fns.getPlayerHistory = vi.fn(async () => history)
    const out = await get('player', { playerId: '1' })
    expect(out.headers).toEqual({ 'Cache-Control': PUBLIC_CACHE, 'Vercel-Cache-Tag': 'teams,player' })
    expect(out.json).toEqual({
      playerId: '1',
      playerName: 'Ann W',
      otherNames: ['Ann'],
      events: [
        { eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14', storeName: 'Hall', gameplayFormat: 'Core Constructed', eventTier: 'challenge', rank: 3, matchPoints: 24, record: '8-1-0', madeTopCut: true, inks: ['amber', 'steel'], wonBestOf: true, disqualified: false, topCutSize: 8, startingPlayerCount: 800 },
        { eventId: '899', eventName: 'Side Sealed', eventDate: '2026-11-13', storeName: 'Hall', gameplayFormat: null, eventTier: 'side_events', rank: 40, matchPoints: 9, record: '3-3-0', madeTopCut: false, inks: null, wonBestOf: false, disqualified: true, topCutSize: null, startingPlayerCount: 300 },
        { eventId: null, eventName: null, eventDate: null, storeName: null, gameplayFormat: null, eventTier: null, rank: 9, matchPoints: 15, record: '5-2-0', madeTopCut: false, inks: null, wonBestOf: false, disqualified: false, topCutSize: null, startingPlayerCount: null },
      ],
      matches: [matchJson, { ...matchJson, eventId: null }],
      rating: { rating: 1700 },
      teams: [{ slug: 'ink-co', name: 'Ink Co', joinedOn: '2026-01-01', leftOn: null, disbandedOn: null }],
    })
  })

  it('player-history: every finish, with only majors counted', async () => {
    expect(await get('player-history')).toMatchObject({ status: 400, json: { error: 'Missing playerId' } })
    db.fns.getPlayerHistory = vi.fn(async () => history)
    db.fns.getMajorParents = vi.fn(async () => [{ store_name: 'Hall', event_date: '2026-11-14', event_tier: 'challenge' }])
    db.fns.getPlayerRating = vi.fn(async () => null)
    const out = await get('player-history', { playerId: '1' })
    expect(out.headers['Cache-Control']).toBe(PUBLIC_CACHE)
    expect(out.json).toEqual({
      playerId: '1',
      playerName: 'Ann W',
      events: [
        { eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14', storeName: 'Hall', eventTier: 'challenge', rank: 3, matchPoints: 24, record: '8-1-0', madeTopCut: 1, madeDayTwo: true, topCutSize: 8, startingPlayerCount: 800, sideEvent: false, major: true },
        { eventId: '899', eventName: 'Side Sealed', eventDate: '2026-11-13', storeName: 'Hall', eventTier: 'side_events', rank: 40, matchPoints: 9, record: '3-3-0', madeTopCut: false, madeDayTwo: false, topCutSize: null, startingPlayerCount: 300, sideEvent: true, major: false },
        { eventId: null, eventName: null, eventDate: null, storeName: null, eventTier: null, rank: 9, matchPoints: 15, record: '5-2-0', madeTopCut: false, madeDayTwo: false, topCutSize: null, startingPlayerCount: null, sideEvent: false, major: false },
      ],
      topCutCount: 1,
      dayTwoCount: 1,
      majorsPlayed: 1,
      eventsPlayed: 3,
      rating: null,
    })
    db.fns.getPlayerHistory = vi.fn(async () => [])
    expect((await get('player-history', { playerId: '1' })).json).toMatchObject({ playerName: null, events: [], eventsPlayed: 0 })
  })

  it('head-to-head: the meetings and their record', async () => {
    expect(await get('head-to-head', { playerA: '1' })).toMatchObject({ status: 400, json: { error: 'playerA and playerB are required' } })
    const row = (winner_id: string | null, is_draw = false) => ({ round_number: 2, phase_name: 'Swiss', winner_id, is_draw, is_bye: false, games_won_by_winner: 2, games_won_by_loser: 0, event: { rph_event_id: '900', event_name: 'DLC Test', event_date: '2026-11-14' } })
    db.fns.getHeadToHead = vi.fn(async () => [row('1'), row('2'), row('1'), row(null), row('1', true), { ...row('9'), event: null }])
    const out = await get('head-to-head', { playerA: '1', playerB: '2' })
    expect(out.json).toMatchObject({ playerAId: '1', playerBId: '2', metRecord: { playerAWins: 2, playerBWins: 1, draws: 2 } })
    expect(out.json.matches[0]).toEqual({ eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14', roundNumber: 2, phaseName: 'Swiss', winnerId: '1', isDraw: false, isBye: false, gamesWonByWinner: 2, gamesWonByLoser: 0 })
    expect(out.json.matches[5]).toMatchObject({ eventId: null, eventName: null, eventDate: null })
  })

  it('search-players: answers a short query without reading', async () => {
    expect(await get('search-players', { q: ' ab ' })).toMatchObject({ status: 200, json: { players: [] } })
    expect(await get('search-players')).toMatchObject({ status: 200, json: { players: [] } })
    expect(db.fns.searchPlayers).not.toHaveBeenCalled()
  })

  it('search-players: the matching players', async () => {
    db.fns.searchPlayers = vi.fn(async () => [{ player_id: '1', player_name: 'Ann' }])
    expect(await get('search-players', { q: 'ann' })).toMatchObject({ status: 200, json: { players: [{ player_id: '1', player_name: 'Ann' }] } })
  })

  const rating = { player_id: '1', player_name: 'Ann', rating: '1712.5', rd: '60', matches: 30, wins: 20, losses: 9, draws: 1, last_event_date: '2026-11-14', updated_at: 'now', history: [{ rating: 1700 }, { rating: 1712.5 }] }

  it('ratings: the ranked leaderboard, or a name search', async () => {
    db.fns.getTopRatings = vi.fn(async () => [rating, { ...rating, player_id: '2', history: [{ rating: 1712.5 }] }])
    const board = await get('ratings')
    expect(db.fns.getTopRatings).toHaveBeenCalledWith(1000)
    expect(board.headers['Cache-Control']).toBe(PUBLIC_CACHE)
    expect(board.json).toEqual({
      updatedAt: 'now',
      players: [
        { rank: 1, playerId: '1', playerName: 'Ann', rating: 1712.5, rd: 60, matches: 30, wins: 20, losses: 9, draws: 1, lastEventDate: '2026-11-14', delta: 12.5 },
        { rank: 2, playerId: '2', playerName: 'Ann', rating: 1712.5, rd: 60, matches: 30, wins: 20, losses: 9, draws: 1, lastEventDate: '2026-11-14', delta: null },
      ],
    })
    db.fns.getTopRatings = vi.fn(async () => [])
    expect((await get('ratings')).json).toEqual({ updatedAt: null, players: [] })

    expect(await get('ratings', { q: 'an' })).toMatchObject({ status: 200, json: { players: [] } })
    db.fns.searchRatings = vi.fn(async () => [rating])
    const found = await get('ratings', { q: ' ann ' })
    expect(db.fns.searchRatings).toHaveBeenCalledWith('ann')
    expect(found.headers['Cache-Control']).toBe('public, s-maxage=60, stale-while-revalidate=300')
    expect(found.json.players).toEqual([{ playerId: '1', playerName: 'Ann', rating: 1712.5, rd: 60, matches: 30, wins: 20, losses: 9, draws: 1, lastEventDate: '2026-11-14', delta: 12.5 }])
  })

  it('ratings-before: each player going into the date, without those new to the archive', async () => {
    db.fns.listRatingHistories = vi.fn(async () => [
      { player_id: '1', history: [{ rphEventId: '1', eventDate: '2026-12-01', rating: 1600, rd: 350 }, { rphEventId: '2', eventDate: '2026-12-18', rating: 1700, rd: 80 }] },
      { player_id: '2', history: [{ rphEventId: '2', eventDate: '2026-12-18', rating: 1550, rd: 90 }] },
    ])
    const out = await get('ratings-before', { playerIds: '1,2,3', date: '2026-12-18' })
    expect(db.fns.listRatingHistories).toHaveBeenCalledWith(['1', '2', '3'])
    expect(out).toMatchObject({ status: 200, headers: { 'Cache-Control': PUBLIC_CACHE } })
    expect(out.json).toEqual({ ratings: { 1: { rating: 1600, rd: 350 } } })
  })

  it('disqualified-players: the list and each player id to their events', async () => {
    const list = [
      { playerId: '1', playerName: 'Ann', eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14' },
      { playerId: '1', playerName: 'Ann', eventId: '880', eventName: 'CCQ', eventDate: '2026-10-01' },
    ]
    db.fns.listDisqualifications = vi.fn(async () => list)
    const out = await get('disqualified-players')
    expect(out.headers['Vercel-Cache-Tag']).toBe('player')
    expect(out.json).toEqual({ players: { '1': ['900', '880'] }, list })
  })

  it('answers 500 with a fixed message when a read throws', async () => {
    const cases: Array<[string, Record<string, string>, string]> = [
      ['events', {}, 'Failed to load events'],
      ['event', { eventId: '900' }, 'Failed to load event'],
      ['event-matches', { eventId: '900' }, 'Failed to load event matches'],
      ['event-player', { eventId: '900', playerId: '1' }, 'Failed to load player matches'],
      ['player', { playerId: '1' }, 'Failed to load player'],
      ['player-history', { playerId: '1' }, 'Failed to load player history'],
      ['head-to-head', { playerA: '1', playerB: '2' }, 'Failed to load head-to-head history'],
      ['ratings', {}, 'Failed to load ratings'],
      ['ratings-before', { playerIds: '1', date: '2026-12-18' }, 'Failed to load ratings'],
      ['disqualified-players', {}, 'Failed to load disqualified players'],
      ['qualifications', {}, 'Failed to load qualifications'],
      ['recent-imports', {}, 'Failed to load recent imports'],
      ['pairing-badges', { playerIds: '1' }, 'Failed to load pairing badges'],
      ['teams', {}, 'Failed to load teams'],
      ['team', { slug: 'ink-co' }, 'Failed to load team'],
      ['my-teams', {}, 'Failed to load your teams'],
      ['admin-teams', {}, 'Failed to load teams'],
      ['admin-profile-search', { q: 'someone' }, 'Failed to search users'],
    ]
    for (const [endpoint, query, error] of cases) {
      expect(await get(endpoint, query), endpoint).toMatchObject({ status: 500, json: { error } })
    }
    expect(await get('suggested-imports')).toMatchObject({ status: 502, json: { error: 'Failed to discover suggested events from Ravensburger Play Hub' } })
    expect(await get('live-majors')).toMatchObject({ status: 502, json: { error: 'Failed to discover live events from Ravensburger Play Hub' } })
  })
})

describe('admin reads', () => {
  it('recent-imports: the last 20 imports', async () => {
    db.fns.listRecentImports = vi.fn(async () => [{ rph_event_id: '900', event_name: 'DLC Test', event_date: '2026-11-14', store_name: 'Hall', imported_at: 'a', updated_at: 'b' }])
    const out = await get('recent-imports')
    expect(db.fns.listRecentImports).toHaveBeenCalledWith(20)
    expect(out.json).toEqual({ events: [{ eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14', storeName: 'Hall', importedAt: 'a', updatedAt: 'b' }] })
  })

  it('suggested-imports: finished events not yet in the archive, newest first', async () => {
    const done = { display_status: 'complete', tournament_phases: [{ rounds: [{ status: 'COMPLETE', standings_status: 'GENERATED' }] }] }
    db.fns.discoverCandidateEvents = vi.fn(async () => [
      { ...done, id: 1, name: 'Old', label: 'CCQ', start_datetime: '2026-10-01T10:00:00Z', starting_player_count: 120, store: { id: 5, name: 'Shop' } },
      { ...done, id: 2, name: 'New', label: 'DLC', start_datetime: '2026-11-01T10:00:00Z', starting_player_count: 900, store: null },
      { ...done, id: 3, name: 'Imported', label: 'DLC', start_datetime: '2026-11-02T10:00:00Z', starting_player_count: 900, store: null },
      { id: 4, name: 'Live', label: 'DLC', display_status: 'inProgress', start_datetime: '2026-11-03T10:00:00Z', starting_player_count: 900, store: null },
    ])
    db.fns.getAllImportedEventIds = vi.fn(async () => new Set(['3']))
    const out = await get('suggested-imports')
    expect(out.headers['Cache-Control']).toBe('s-maxage=300, stale-while-revalidate=900')
    expect(out.json).toEqual({
      suggestions: [
        { eventId: '2', eventName: 'New', label: 'DLC', eventUrl: 'https://tcg.ravensburgerplay.com/events/2', storeName: null, startDatetime: '2026-11-01T10:00:00Z', startingPlayerCount: 900 },
        { eventId: '1', eventName: 'Old', label: 'CCQ', eventUrl: 'https://tcg.ravensburgerplay.com/events/1', storeName: 'Shop', startDatetime: '2026-10-01T10:00:00Z', startingPlayerCount: 120 },
      ],
    })
  })

  it('admin-teams and admin-profile-search', async () => {
    db.fns.listTeamsWithManagerEmail = vi.fn(async () => [{ ...team, manager_email: 'm@example.com' }, { ...team, id: 'other', manager_user_id: null, manager_email: null }])
    db.fns.memberCounts = vi.fn(async () => new Map([[TEAM_ID, { current: 3, former: 1 }]]))
    expect((await get('admin-teams')).json).toEqual({
      teams: [
        { ...teamJson, managerUserId: 'mgr-1', managerEmail: 'm@example.com', current: 3, former: 1 },
        { ...teamJson, id: 'other', managerUserId: null, managerEmail: null, current: 0, former: 0 },
      ],
    })
    expect((await get('admin-profile-search', { q: 'ab' })).json).toEqual({ profiles: [] })
    db.fns.findProfileByEmail = vi.fn(async () => [{ user_id: 'u', email: 'abc@example.com' }])
    expect((await get('admin-profile-search', { q: ' abc ' })).json).toEqual({ profiles: [{ user_id: 'u', email: 'abc@example.com' }] })
    expect(db.fns.findProfileByEmail).toHaveBeenCalledWith('abc')
  })
})

describe('admin marks on an archived event', () => {
  beforeEach(() => {
    db.fns.getEventByRphId = vi.fn(async () => eventRow)
  })

  it('best-of-prizing: validates, saves and purges the event and player caches', async () => {
    expect(await post('best-of-prizing', { eventId: 'a b', on: true })).toMatchObject({ status: 400, json: { error: 'Invalid eventId' } })
    expect(await post('best-of-prizing', { eventId: '900', on: 'yes' })).toMatchObject({ status: 400, json: { error: 'on must be a boolean' } })
    db.fns.setBestOfPrizing = vi.fn(async () => {})
    expect(await post('best-of-prizing', { eventId: '900', on: false })).toMatchObject({ status: 200, json: { bestOfPrizing: false } })
    expect(db.fns.setBestOfPrizing).toHaveBeenCalledWith('db-1', false)
    expect(db.fns.purge).toHaveBeenCalledWith(['event-900', 'player'])
    db.fns.getEventByRphId = vi.fn(async () => null)
    expect(await post('best-of-prizing', { eventId: '900', on: false })).toMatchObject({ status: 404, json: { error: 'Event not found' } })
  })

  it('disqualify: validates, 404s a player not in the event, saves and purges', async () => {
    expect(await post('disqualify', { eventId: '900', playerId: 5, on: true })).toMatchObject({ status: 400, json: { error: 'Invalid playerId' } })
    expect(await post('disqualify', { eventId: '900', playerId: '5' })).toMatchObject({ status: 400, json: { error: 'on must be a boolean' } })
    db.fns.setStandingDisqualified = vi.fn(async () => false)
    expect(await post('disqualify', { eventId: '900', playerId: '5', on: true })).toMatchObject({ status: 404, json: { error: 'Player not in this event' } })
    expect(db.fns.purge).not.toHaveBeenCalled()
    db.fns.setStandingDisqualified = vi.fn(async () => true)
    expect(await post('disqualify', { eventId: '900', playerId: '5', on: true })).toMatchObject({ status: 200, json: { disqualified: true } })
    expect(db.fns.setStandingDisqualified).toHaveBeenCalledWith('db-1', '5', true)
    expect(db.fns.purge).toHaveBeenCalledWith(['event-900', 'player'])
  })

  it('ink-pairs: matches decks to standings, saves the pairs, refreshes Best Of and purges', async () => {
    expect(await post('ink-pairs', { eventId: '900', decks: [] })).toMatchObject({ status: 400, json: { error: 'decks must be a non-empty array' } })
    const standings = [
      { rph_player_id: '1', player_name: 'Ann', inks: ['amber', 'steel'] },
      { rph_player_id: '2', player_name: 'Bo', inks: null },
    ]
    db.fns.getEventStandings = vi.fn(async () => standings)
    db.fns.getEventAllMatches = vi.fn(async () => [{ round_number: 3, player1_id: '1', player2_id: '2' }])
    db.fns.setStandingInks = vi.fn(async () => {})
    db.fns.setBestOfWinners = vi.fn(async () => {})
    db.fns.fetchFinalStandings = vi.fn(async () => [{ rank: 2, player: { id: 1 } }])
    const event = { ...eventRow, raw_event_details: { tournament_phases: [{ rounds: [{ round_number: 3, id: 77 }] }] } }
    db.fns.getEventByRphId = vi.fn(async () => event)
    const out = await post('ink-pairs', { eventId: '900', decks: [{ author: 'Nobody', inks: ['Ruby', 'Emerald'] }] })
    expect(out.status).toBe(200)
    expect(db.fns.setStandingInks).toHaveBeenCalledWith('db-1', out.json.updates)
    expect(db.fns.fetchFinalStandings).toHaveBeenCalledWith('77')
    expect(db.fns.setBestOfWinners).toHaveBeenCalledWith('db-1', ['1'])
    expect(db.fns.purge).toHaveBeenCalledWith(['event-900', 'player'])
  })

  it('refuses a non-admin before validating', async () => {
    db.admin = false
    for (const endpoint of ['import', 'ink-pairs', 'best-of-prizing', 'disqualify']) {
      expect(await post(endpoint, {}), endpoint).toMatchObject({ status: 403 })
    }
    expect(db.fns.getEventByRphId).not.toHaveBeenCalled()
  })
})

describe('import', () => {
  const rel = (id: number, name: string, order: number, inks?: string) => ({
    player_order: order,
    player: { id },
    user_event_status: { best_identifier: name, ...(inks && { deck_descriptor_label: { parts: [{ value: inks }] } }) },
  })
  const details = {
    name: 'DLC Test',
    start_datetime: '2026-11-14T09:00:00+00:00',
    timezone: 'Europe/London',
    store: { name: 'Hall' },
    gameplay_format: { name: 'Core Constructed' },
    starting_player_count: 4,
    event_configuration_template: 'a1b77361-c19e-4942-8741-f6b96bb24a80',
    tournament_phases: [
      { round_type: 'SWISS', phase_name: 'Day One', number_of_rounds: 1, rounds: [{ id: 11, round_number: 1, status: 'COMPLETE', standings_status: 'GENERATED' }] },
      { round_type: 'SWISS', phase_name: 'Day Two', number_of_rounds: 1, rounds: [{ id: 12, round_number: 2, status: 'COMPLETE', standings_status: 'GENERATED' }] },
      { round_type: 'RANKED_SINGLE_ELIMINATION', phase_name: 'Top 2', rank_required_to_enter_phase: 2, rounds: [{ id: 13, round_number: 3, status: 'COMPLETE', standings_status: 'GENERATED' }] },
    ],
  }
  const matches = [
    { id: 501, round_number: 1, phase_name: 'Day One', table_number: 1, winning_player: 1, games_won_by_winner: 2, games_won_by_loser: 0, player_match_relationships: [rel(2, 'Bo', 2), rel(1, 'Ann', 1, 'steel,amber')] },
    { id: 502, round_number: 1, phase_name: 'Day One', match_is_bye: true, winning_player: 3, player_match_relationships: [rel(3, 'Cy', 1)] },
    { id: 503, round_number: 2, phase_name: 'Day Two', table_number: 1, match_is_intentional_draw: true, player_match_relationships: [rel(1, 'Ann', 1), rel(2, 'Bo', 2)] },
    { id: 504, round_number: 3, phase_name: 'Top 2', table_number: 1, winning_player: 2, games_won_by_winner: 2, games_won_by_loser: 1, player_match_relationships: [rel(1, 'Ann', 1), rel(2, 'Bo', 2)] },
  ]
  const standings = [
    { rank: 1, record: '2-0-1', player: { id: 2, best_identifier: 'Bo fallback' }, user_event_status: { best_identifier: 'Bo', total_match_points: 7 }, match_points: 99 },
    { rank: 2, record: '1-1-1', player: { id: 1, best_identifier: 'Ann fallback' }, match_points: 4 },
    { rank: 3, record: '1-0-0', player: { id: 3 } },
    { player: { id: 4 } },
  ]

  beforeEach(() => {
    db.fns.fetchEventDetailsServer = vi.fn(async () => details)
    db.fns.fetchFinalStandings = vi.fn(async () => standings)
    db.fns.fetchAllRoundMatchesServer = vi.fn(async () => matches)
    db.fns.upsertEvent = vi.fn(async () => 'db-1')
    db.fns.upsertStandings = vi.fn(async (_id: string, rows: any[]) => rows.length)
    db.fns.upsertMatches = vi.fn(async (_id: string, rows: any[]) => rows.length)
    db.fns.setStandingInks = vi.fn(async () => {})
    db.fns.setBestOfWinners = vi.fn(async () => {})
    db.fns.getEventStandings = vi.fn(async () => [])
    db.fns.getEventAllMatches = vi.fn(async () => [])
  })

  it('refuses a missing or malformed event reference', async () => {
    expect(await post('import', {})).toMatchObject({ status: 400, json: { error: 'eventUrl (or eventId) is required' } })
    expect(await post('import', { eventUrl: 42 })).toMatchObject({ status: 400 })
    expect(await post('import', { eventUrl: 'https://example.com/nothing here' })).toMatchObject({ status: 400, json: { error: 'Invalid event URL. Format: https://tcg.ravensburgerplay.com/events/12345' } })
    expect(db.fns.fetchEventDetailsServer).not.toHaveBeenCalled()
  })

  it('answers 502 when Play Hub cannot be read and 400 for an event with no standings yet', async () => {
    db.fns.fetchEventDetailsServer = vi.fn(async () => { throw new Error('down') })
    expect(await post('import', { eventId: '900' })).toMatchObject({ status: 502, json: { error: 'Failed to fetch event from Ravensburger Play Hub' } })
    db.fns.fetchEventDetailsServer = vi.fn(async () => ({ name: 'Empty', tournament_phases: [] }))
    expect(await post('import', { eventId: '900' })).toMatchObject({ status: 400, json: { error: 'This event has no completed round with generated standings yet' } })
    expect(db.fns.upsertEvent).not.toHaveBeenCalled()
  })

  it('stores the event, its standings, ink pairs and matches', async () => {
    const out = await post('import', { eventUrl: 'https://tcg.ravensburgerplay.com/events/900?tab=x' })
    expect(out).toMatchObject({
      status: 200,
      json: { ok: true, eventId: '900', eventName: 'DLC Test', eventTier: 'challenge', standingsImported: 4, matchesImported: 4, inksImported: 1, roundsImported: 3 },
    })
    expect(db.fns.fetchFinalStandings).toHaveBeenCalledWith(13)
    expect(db.fns.upsertEvent).toHaveBeenCalledWith({
      rphEventId: '900', eventName: 'DLC Test', eventUrl: 'https://tcg.ravensburgerplay.com/events/900?tab=x', storeName: 'Hall',
      gameplayFormat: 'Core Constructed', topCutSize: 2, totalSwissRounds: 2, hasElimination: true, startingPlayerCount: 4,
      eventDate: '2026-11-14', rawEventDetails: details, importedBy: 'admin-1',
      eventConfigurationTemplate: 'a1b77361-c19e-4942-8741-f6b96bb24a80', eventTier: 'challenge',
    })
    expect(db.fns.upsertStandings).toHaveBeenCalledWith('db-1', [
      { rphPlayerId: '2', playerName: 'Bo', rank: 1, matchPoints: 7, record: '2-0-1', madeTopCut: true, madeDayTwo: true },
      { rphPlayerId: '1', playerName: 'Ann fallback', rank: 2, matchPoints: 4, record: '1-1-1', madeTopCut: true, madeDayTwo: true },
      { rphPlayerId: '3', playerName: 'Unknown', rank: 3, matchPoints: null, record: '1-0-0', madeTopCut: false, madeDayTwo: false },
      { rphPlayerId: '4', playerName: 'Unknown', rank: null, matchPoints: null, record: null, madeTopCut: false, madeDayTwo: false },
    ])
    expect(db.fns.setStandingInks).toHaveBeenCalledWith('db-1', [{ playerId: '1', playerName: 'Ann fallback', inks: ['amber', 'steel'] }])
    expect(db.fns.upsertMatches).toHaveBeenCalledWith('db-1', [
      { rphMatchId: '501', roundNumber: 1, phaseName: 'Day One', tableNumber: 1, player1Id: '1', player1Name: 'Ann', player2Id: '2', player2Name: 'Bo', winnerId: '1', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 0 },
      { rphMatchId: '502', roundNumber: 1, phaseName: 'Day One', tableNumber: null, player1Id: '3', player1Name: 'Cy', player2Id: null, player2Name: null, winnerId: '3', isBye: true, isDraw: false, gamesWonByWinner: null, gamesWonByLoser: null },
      { rphMatchId: '503', roundNumber: 2, phaseName: 'Day Two', tableNumber: 1, player1Id: '1', player1Name: 'Ann', player2Id: '2', player2Name: 'Bo', winnerId: null, isBye: false, isDraw: true, gamesWonByWinner: null, gamesWonByLoser: null },
      { rphMatchId: '504', roundNumber: 3, phaseName: 'Top 2', tableNumber: 1, player1Id: '1', player1Name: 'Ann', player2Id: '2', player2Name: 'Bo', winnerId: '2', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 1 },
    ])
    expect(db.fns.setBestOfWinners).toHaveBeenCalledWith('db-1', [])
  })

  it('builds the event URL from a bare id and does not count a second Swiss phase everyone played as a cut', async () => {
    db.fns.fetchEventDetailsServer = vi.fn(async () => ({ ...details, starting_player_count: 2 }))
    await post('import', { eventId: '900' })
    expect(db.fns.upsertEvent.mock.calls[0][0]).toMatchObject({ eventUrl: 'https://tcg.ravensburgerplay.com/events/900', rphEventId: '900' })
    expect(db.fns.upsertStandings.mock.calls[0][1].map((r: any) => r.madeDayTwo)).toEqual([false, false, false, false])
  })

  it('answers 500 when storing fails', async () => {
    db.fns.upsertEvent = vi.fn(async () => { throw new Error('db down') })
    expect(await post('import', { eventId: '900' })).toMatchObject({ status: 500, json: { error: 'Failed to store imported tournament data' } })
  })
})

describe('Team Tracker', () => {
  const standing = { rph_player_id: '1', player_name: 'Ann', rank: 4, record: '7-2-0', made_top_cut: true, made_day_two: true, inks: null, event: { id: 'db-1', rph_event_id: '900', event_name: 'DLC Test', event_date: '2026-11-14', store_name: 'Hall', starting_player_count: 800, top_cut_size: 8, event_tier: 'challenge', event_url: 'u' } }

  it('teams: each team with its current roster and last event', async () => {
    db.fns.listTeams = vi.fn(async () => [team, { ...team, id: 'empty', slug: 'empty', name: 'Empty' }])
    db.fns.listAllMembers = vi.fn(async () => [member, { ...member, id: 'm2', rph_player_id: '2', player_name: 'Bo', left_on: '2026-01-01' }])
    db.fns.getStandingsForPlayers = vi.fn(async () => [standing])
    const out = await get('teams')
    expect(db.fns.getStandingsForPlayers).toHaveBeenCalledWith(['1', '2'])
    expect(out.headers).toEqual({ 'Cache-Control': PUBLIC_CACHE, 'Vercel-Cache-Tag': 'teams' })
    expect(out.json).toEqual({
      teams: [
        { ...teamJson, memberCount: 1, formerCount: 1, members: [{ playerId: '1', playerName: 'Ann' }], lastEvent: { eventId: '900', eventName: 'DLC Test', eventDate: '2026-11-14', bestRank: 4 } },
        { ...teamJson, id: 'empty', slug: 'empty', name: 'Empty', memberCount: 0, formerCount: 0, members: [], lastEvent: null },
      ],
    })
  })

  it('team: validates the slug, 404s an unknown one, else roster and events', async () => {
    expect(await get('team', { slug: 'Not A Slug' })).toMatchObject({ status: 400, json: { error: 'Invalid slug' } })
    db.fns.getTeamBySlug = vi.fn(async () => null)
    expect(await get('team', { slug: 'ink-co' })).toMatchObject({ status: 404, json: { error: 'Team not found' } })
    db.fns.getTeamBySlug = vi.fn(async () => team)
    db.fns.listMembers = vi.fn(async () => [member])
    db.fns.getStandingsForPlayers = vi.fn(async () => [standing])
    const out = await get('team', { slug: 'ink-co' })
    expect(out.json.team).toEqual(teamJson)
    expect(out.json.members).toEqual([{ id: MEMBER_ID, playerId: '1', playerName: 'Ann', joinedOn: null, leftOn: null }])
    expect(out.json.events).toHaveLength(1)
  })

  it('live-majors: in-progress and upcoming events', async () => {
    db.fns.discoverCandidateEvents = vi.fn(async () => [
      { id: 7, name: 'DLC Live', label: 'DLC', display_status: 'inProgress', start_datetime: '2026-01-01T10:00:00Z', starting_player_count: 10, registered_user_count: 900, store: { id: 1, name: 'Hall' } },
      { id: 8, name: 'Done', label: 'DLC', display_status: 'complete', start_datetime: '2026-01-01T10:00:00Z', starting_player_count: 10, store: null },
    ])
    const out = await get('live-majors')
    expect(out.headers['Cache-Control']).toBe(PUBLIC_CACHE)
    expect(out.json).toEqual({ events: [{ eventId: '7', name: 'DLC Live', label: 'DLC', storeName: 'Hall', startDatetime: '2026-01-01T10:00:00Z', displayStatus: 'inProgress', playerCount: 900 }] })
  })

  describe('team-save', () => {
    it('validates the fields before any session lookup', async () => {
      expect(await post('team-save', { name: '' })).toMatchObject({ status: 400, json: { error: 'Name must be 1–80 characters' } })
      expect(await post('team-save', { name: 'x'.repeat(81) })).toMatchObject({ status: 400 })
      expect(await post('team-save', { name: 'Ink Co', url: 'ftp://x' })).toMatchObject({ status: 400, json: { error: 'Link must start with http' } })
      expect(await post('team-save', { name: 'Ink Co', logoUrl: 'https://elsewhere.example/logo.png' })).toMatchObject({ status: 400, json: { error: 'Logo must be an uploaded file' } })
      expect(await post('team-save', { name: 'Ink Co', managerUserId: 'nope' })).toMatchObject({ status: 400, json: { error: 'Invalid manager' } })
    })
    it('creates a team for an admin only, and purges the teams cache', async () => {
      db.fns.upsertTeam = vi.fn(async (row: any) => ({ ...team, ...row, id: TEAM_ID }))
      expect(await post('team-save', { name: ' Ink Co ', slug: 'Bad Slug' })).toMatchObject({ status: 400, json: { error: 'Slug must be 2–48 lowercase letters, digits and hyphens' } })
      const out = await post('team-save', { name: ' Ink Co ', slug: 'ink-co', url: '' })
      expect(db.fns.upsertTeam).toHaveBeenCalledWith({ name: 'Ink Co', url: null, logo_url: null, slug: 'ink-co', manager_user_id: null })
      expect(out).toMatchObject({ status: 200, json: { team: teamJson } })
      expect(db.fns.purge).toHaveBeenCalledWith('teams')
      db.admin = false
      expect(await post('team-save', { name: 'Ink Co', slug: 'ink-co' })).toMatchObject({ status: 403 })
    })
    it('updates a team for its manager, who cannot change the slug or manager', async () => {
      db.admin = false
      db.fns.getTeamById = vi.fn(async () => ({ ...team, manager_user_id: 'admin-1' }))
      db.fns.upsertTeam = vi.fn(async (row: any) => ({ ...team, ...row }))
      expect(await post('team-save', { id: 'not-a-uuid', name: 'Ink Co' })).toMatchObject({ status: 400, json: { error: 'Invalid team id' } })
      expect(await post('team-save', { id: TEAM_ID, name: 'Ink Co', slug: 'new-slug' })).toMatchObject({ status: 403, json: { error: 'Only an admin can change the slug or manager' } })
      expect(await post('team-save', { id: TEAM_ID, name: 'Ink Company', url: 'https://ink.example' })).toMatchObject({ status: 200 })
      expect(db.fns.upsertTeam).toHaveBeenCalledWith({ id: TEAM_ID, name: 'Ink Company', url: 'https://ink.example', logo_url: null })
      db.fns.getTeamById = vi.fn(async () => team)
      expect(await post('team-save', { id: TEAM_ID, name: 'Ink Co' })).toMatchObject({ status: 403, json: { error: "Only this team's manager or an admin can do that" } })
      db.fns.getTeamById = vi.fn(async () => null)
      expect(await post('team-save', { id: TEAM_ID, name: 'Ink Co' })).toMatchObject({ status: 404, json: { error: 'Team not found' } })
    })
    it('answers 409 to a taken slug and to a disbanded team', async () => {
      db.fns.upsertTeam = vi.fn(async () => { throw Object.assign(new Error('dup'), { code: '23505' }) })
      expect(await post('team-save', { name: 'Ink Co', slug: 'ink-co' })).toMatchObject({ status: 409, json: { error: 'That slug is taken' } })
      db.fns.getTeamById = vi.fn(async () => ({ ...team, disbanded_on: '2026-01-01' }))
      expect(await post('team-save', { id: TEAM_ID, name: 'Ink Co' })).toMatchObject({ status: 409, json: { error: 'Team is disbanded' } })
    })
  })

  it('team-member-save: validates, checks the member belongs to the team, saves and purges', async () => {
    const base = { teamId: TEAM_ID, playerId: '1', playerName: ' Ann ' }
    expect(await post('team-member-save', { ...base, playerId: 'a b' })).toMatchObject({ status: 400, json: { error: 'Invalid playerId' } })
    expect(await post('team-member-save', { ...base, playerName: ' ' })).toMatchObject({ status: 400, json: { error: 'playerName required' } })
    expect(await post('team-member-save', { ...base, joinedOn: '14/11/2026' })).toMatchObject({ status: 400, json: { error: 'joinedOn must be yyyy-mm-dd' } })
    expect(await post('team-member-save', { ...base, leftOn: 20260101 })).toMatchObject({ status: 400, json: { error: 'leftOn must be yyyy-mm-dd' } })
    expect(await post('team-member-save', { ...base, joinedOn: '2026-02-01', leftOn: '2026-01-01' })).toMatchObject({ status: 400, json: { error: 'leftOn is before joinedOn' } })
    expect(await post('team-member-save', { ...base, id: 'nope' })).toMatchObject({ status: 400, json: { error: 'Invalid id' } })

    db.fns.getTeamById = vi.fn(async () => team)
    db.fns.getMemberById = vi.fn(async () => ({ ...member, team_id: 'another-team' }))
    expect(await post('team-member-save', { ...base, id: MEMBER_ID })).toMatchObject({ status: 404, json: { error: 'Member not found' } })

    db.fns.upsertMember = vi.fn(async (row: any) => ({ ...member, ...row }))
    const out = await post('team-member-save', { ...base, joinedOn: '', leftOn: '2026-01-01' })
    expect(db.fns.upsertMember).toHaveBeenCalledWith({ team_id: TEAM_ID, rph_player_id: '1', player_name: 'Ann', joined_on: null, left_on: '2026-01-01' })
    expect(out).toMatchObject({ status: 200, json: { member: { id: MEMBER_ID, playerId: '1', playerName: 'Ann', joinedOn: null, leftOn: '2026-01-01' } } })
    expect(db.fns.purge).toHaveBeenCalledWith('teams')

    db.fns.upsertMember = vi.fn(async () => { throw Object.assign(new Error('dup'), { code: '23505' }) })
    expect(await post('team-member-save', base)).toMatchObject({ status: 409, json: { error: 'Already on this team' } })
  })

  it('team-member-delete, team-dissolve and team-reinstate', async () => {
    expect(await post('team-member-delete', { id: 'nope' })).toMatchObject({ status: 400, json: { error: 'Invalid id' } })
    db.fns.getMemberById = vi.fn(async () => null)
    expect(await post('team-member-delete', { id: MEMBER_ID })).toMatchObject({ status: 404, json: { error: 'Member not found' } })
    db.fns.getMemberById = vi.fn(async () => member)
    db.fns.getTeamById = vi.fn(async () => team)
    db.fns.deleteMember = vi.fn(async () => {})
    expect(await post('team-member-delete', { id: MEMBER_ID })).toMatchObject({ status: 200, json: { ok: true } })
    expect(db.fns.deleteMember).toHaveBeenCalledWith(MEMBER_ID)

    db.fns.dissolveTeam = vi.fn(async () => '2026-12-24')
    expect(await post('team-dissolve', { id: TEAM_ID })).toMatchObject({ status: 200, json: { disbandedOn: '2026-12-24' } })
    db.fns.dissolveTeam = vi.fn(async () => { throw Object.assign(new Error('raced'), { code: 'P0003' }) })
    expect(await post('team-dissolve', { id: TEAM_ID })).toMatchObject({ status: 409, json: { error: 'Team is disbanded' } })
    expect(await post('team-dissolve')).toMatchObject({ status: 400, json: { error: 'Invalid team id' } })

    expect(await post('team-reinstate', { id: TEAM_ID })).toMatchObject({ status: 409, json: { error: 'Team is not disbanded' } })
    db.fns.getTeamById = vi.fn(async () => ({ ...team, disbanded_on: '2026-01-01' }))
    db.fns.reinstateTeam = vi.fn(async () => 3)
    expect(await post('team-reinstate', { id: TEAM_ID })).toMatchObject({ status: 200, json: { reopened: 3 } })
    db.admin = false
    expect(await post('team-reinstate', { id: TEAM_ID })).toMatchObject({ status: 403 })
    expect(db.fns.purge).toHaveBeenCalledTimes(3)
  })
})
