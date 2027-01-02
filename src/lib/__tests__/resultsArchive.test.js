import { describe, it, expect } from 'vitest'
import { inkPairMeta, inkPairMatrix, bestOfLeaders } from '../tournamentInks'
import {
  archiveInkData,
  MAJOR_MIN_PLAYERS, isMajor, matchOutcome, toBracketMatch, playerSummary, formatEventDate, ordinal, formatRating, ratingDelta,
} from '../resultsArchive'

const m = (over = {}) => ({
  eventId: 'e1', roundNumber: 1, phaseName: 'Phase 1', tableNumber: 4,
  player1: { id: 'A', name: 'Alice' }, player2: { id: 'B', name: 'Bob' },
  winnerId: 'A', isBye: false, isDraw: false, gamesWonByWinner: 2, gamesWonByLoser: 1,
  ...over,
})

describe('isMajor', () => {
  it('uses the 32-player floor inclusively', () => {
    expect(MAJOR_MIN_PLAYERS).toBe(32)
    expect(isMajor({ startingPlayerCount: 32 })).toBe(true)
    expect(isMajor({ startingPlayerCount: 31 })).toBe(false)
    expect(isMajor({ startingPlayerCount: null })).toBe(false)
  })
})

describe('matchOutcome', () => {
  it('reports a win from the winner side with the score as played', () => {
    expect(matchOutcome(m(), 'A')).toEqual({ result: 'win', opponent: { id: 'B', name: 'Bob' }, score: '2-1' })
  })
  it('flips the score for the loser', () => {
    expect(matchOutcome(m(), 'B')).toEqual({ result: 'loss', opponent: { id: 'A', name: 'Alice' }, score: '1-2' })
  })
  it('handles draws, byes and unreported results', () => {
    expect(matchOutcome(m({ isDraw: true, winnerId: null }), 'A').result).toBe('draw')
    expect(matchOutcome(m({ winnerId: null }), 'A').result).toBe('draw')
    expect(matchOutcome(m({ isBye: true, player2: null, winnerId: null }), 'A')).toEqual({ result: 'bye', opponent: null, score: null })
  })
  it('returns a null score when game counts are missing', () => {
    expect(matchOutcome(m({ gamesWonByWinner: null }), 'A').score).toBeNull()
  })
})

describe('toBracketMatch', () => {
  it('produces the RPH match shape EliminationBracket renders', () => {
    const out = toBracketMatch(m({ phaseName: 'Top 32', roundNumber: 2 }))
    expect(out).toMatchObject({
      round_number: 2, table_number: 4, phase_name: 'Top 32', status: 'COMPLETE',
      match_is_bye: false, match_is_intentional_draw: false, match_is_unintentional_draw: false, winning_player: 'A',
    })
    expect(out.player_match_relationships).toEqual([
      { player_order: 1, player: { id: 'A' }, user_event_status: { best_identifier: 'Alice' } },
      { player_order: 2, player: { id: 'B' }, user_event_status: { best_identifier: 'Bob' } },
    ])
  })
  it('emits one relationship for a bye', () => {
    const out = toBracketMatch(m({ isBye: true, player2: null, winnerId: null }))
    expect(out.match_is_bye).toBe(true)
    expect(out.player_match_relationships).toHaveLength(1)
  })
})

describe('playerSummary', () => {
  const events = [
    { eventId: 'e1', eventName: 'DLC Richmond', rank: 12, madeTopCut: true, startingPlayerCount: 2052 },
    { eventId: 'e2', eventName: 'DLC Ghent', rank: 12, madeTopCut: true, startingPlayerCount: 2030, wonBestOf: true },
    { eventId: 'e3', eventName: 'CCQ Trial', rank: 40, madeTopCut: false, startingPlayerCount: 60 },
  ]
  const matches = [
    m({ eventId: 'e1', winnerId: 'A' }),
    m({ eventId: 'e1', winnerId: 'B', roundNumber: 2 }),
    m({ eventId: 'e2', player2: { id: 'C', name: 'Cara' }, winnerId: 'A' }),
    m({ eventId: 'e2', isDraw: true, winnerId: null, roundNumber: 2 }),
    m({ eventId: 'e3', isBye: true, player2: null, winnerId: null }),
  ]
  it('counts events, cuts, record (excluding byes) and best finish (ties → larger event)', () => {
    const s = playerSummary({ events, matches, playerId: 'A' })
    expect(s.eventsPlayed).toBe(3)
    expect(s.topCuts).toBe(2)
    expect(s.bestOfs).toBe(1)
    expect(s.record).toEqual({ wins: 2, losses: 1, draws: 1 })
    expect(s.bestFinish).toEqual({ rank: 12, eventId: 'e1', eventName: 'DLC Richmond', startingPlayerCount: 2052 })
  })
  it('counts DLCs and championships by tier, leaving out CCQs on the championship template', () => {
    const s = playerSummary({
      events: [
        { eventId: 'd1', eventTier: 'challenge', eventName: 'DLC Ghent 1' },
        { eventId: 'd2', eventTier: 'challenge', eventName: 'DLC Ghent 2' },
        { eventId: 'c1', eventTier: 'challenge_championship', eventName: 'European Championship' },
        { eventId: 'q1', eventTier: 'challenge_championship', eventName: 'DLC London: Challenge Championship Qualifier' },
        { eventId: 'l1', eventTier: 'lcq', eventName: 'European Championship Last Chance Qualifier #1' },
      ],
      matches: [],
      playerId: 'A',
    })
    expect(s.dlcs).toBe(2)
    expect(s.championships).toBe(1)
  })
  it('ranks rivals by meetings then wins, capped at 10, byes excluded', () => {
    const s = playerSummary({ events, matches, playerId: 'A' })
    expect(s.rivals.map((r) => r.playerId)).toEqual(['B', 'C'])
    expect(s.rivals[0]).toEqual({ playerId: 'B', playerName: 'Bob', meetings: 3, wins: 1, losses: 1, draws: 1 })
    const many = Array.from({ length: 12 }, (_, i) => m({ player2: { id: `P${i}`, name: `P${i}` } }))
    expect(playerSummary({ events: [], matches: many, playerId: 'A' }).rivals).toHaveLength(10)
  })
  it('is safe on empty inputs', () => {
    expect(playerSummary({ events: [], matches: [], playerId: 'A' })).toEqual({
      eventsPlayed: 0, topCuts: 0, bestOfs: 0, dlcs: 0, championships: 0, bestFinish: null, record: { wins: 0, losses: 0, draws: 0 }, rivals: [], inkPairs: [],
    })
  })
  it('rolls events with a known ink pair up by pair, with cuts, Best Ofs and the record from those events', () => {
    const inked = [
      { ...events[0], inks: ['amber', 'emerald'] },
      { ...events[1], inks: ['emerald', 'steel'] },
      { ...events[2], inks: ['amber', 'emerald'] },
      { eventId: 'e4', rank: 3, madeTopCut: false, inks: null },
    ]
    const { inkPairs } = playerSummary({ events: inked, matches, playerId: 'A' })
    expect(inkPairs).toEqual([
      { inks: ['amber', 'emerald'], events: 2, topCuts: 1, bestOfs: 0, wins: 1, losses: 1, draws: 0 },
      { inks: ['emerald', 'steel'], events: 1, topCuts: 1, bestOfs: 1, wins: 1, losses: 0, draws: 1 },
    ])
  })
})

describe('formatEventDate', () => {
  it('renders a date-only string as that calendar day in any timezone', () => {
    const expected = new Date(2026, 0, 10).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    expect(formatEventDate('2026-01-10')).toBe(expected)
  })
  it('renders a dash for null', () => {
    expect(formatEventDate(null)).toBe('—')
  })
})

describe('ordinal', () => {
  it('handles the teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th'])
  })
})

describe('ratings', () => {
  it('formats a rating with its deviation, both rounded', () => {
    expect(formatRating({ rating: 1712.4, rd: 59.6 })).toBe('1,712 ± 60')
    expect(formatRating({ rating: 987.5, rd: 120 })).toBe('988 ± 120')
  })

  it('signs the change since the previous event', () => {
    expect(ratingDelta(12.3)).toBe('+12')
    expect(ratingDelta(-7.6)).toBe('−8')
    expect(ratingDelta(0.2)).toBe('0')
    expect(ratingDelta(null)).toBe('—')
  })
})

describe('archiveInkData', () => {
  const p = (id) => ({ id, name: `P${id}` })
  const m = (a, b, winnerId, extra = {}) => ({ roundNumber: 1, player1: p(a), player2: b ? p(b) : null, winnerId, isBye: !b, isDraw: false, ...extra })
  const data = archiveInkData({
    event: { eventName: 'DLC Test', gameplayFormat: 'Core Constructed', startingPlayerCount: 4, topCutSize: 8 },
    standings: [
      { playerId: '1', playerName: 'P1', rank: 1, matchPoints: 6, record: '2-0', inks: ['amber', 'steel'], madeDayTwo: true },
      { playerId: '2', playerName: 'P2', rank: 2, matchPoints: 3, record: '1-1', inks: ['emerald', 'ruby'] },
      { playerId: '3', playerName: 'P3', rank: 3, matchPoints: 3, record: '1-1', inks: ['amber', 'steel'] },
      { playerId: '4', playerName: 'P4', rank: null, matchPoints: 0, record: '0-2', inks: null },
    ],
    matches: [m('1', '2', '1'), m('3', '4', '3'), m('1', '3', '1'), m('2', null, '2'), m('2', '3', null, { isDraw: true })],
  })

  it('puts each standing pair back on the matches for the ink-pair tabs', () => {
    const meta = inkPairMeta(data.allMatches)
    expect(meta.map((r) => [r.key, r.players, r.wins, r.losses, r.draws])).toEqual([
      ['amber/steel', 2, 1, 0, 1],
      ['emerald/ruby', 1, 0, 1, 1],
    ])
    expect(inkPairMatrix(data.allMatches).get('amber/steel|amber/steel')).toEqual({ wins: 1, losses: 0, draws: 0 })
  })

  it('gives Best Of ranked standings in the RPH shape', () => {
    expect(data.standings).toHaveLength(3)
    const leaders = bestOfLeaders(data.standings, data.inksById).filter((r) => r.entry)
    expect(leaders.map((r) => [r.key, r.entry.user_event_status.best_identifier, r.entry.match_record])).toEqual([
      ['amber/steel', 'P1', '2-0'],
      ['emerald/ruby', 'P2', '1-1'],
    ])
    expect(data.structure).toMatchObject({ eventName: 'DLC Test', cuts: [] })
  })

  it('keeps only the cuts someone made, as Conversion stages', () => {
    expect(data.stages.map((s) => [s.label, [...s.ids]])).toEqual([['Day 2', ['1']]])
  })

  it('adds an optional Top 32 before a smaller top cut: strict, or with anyone on 32nd place\'s points at a tied event', () => {
    const standings = Array.from({ length: 34 }, (_, i) => ({
      playerId: String(i + 1), playerName: `P${i + 1}`, rank: i + 1, matchPoints: i < 33 ? 40 - i : 0, record: '', inks: null,
      madeTopCut: i < 8, madeDayTwo: true,
    }))
    standings[32].matchPoints = standings[31].matchPoints // 33rd tied with 32nd
    const sizes = (event) => archiveInkData({ event, standings, matches: [] }).stages.map((s) => [s.label, s.ids.size, Boolean(s.optional)])
    expect(sizes({ eventName: 'X', topCutSize: 8, tiedLine: 32 })).toEqual([['Day 2', 34, false], ['Top 32', 33, true], ['Top 8', 8, false]])
    expect(sizes({ eventName: 'A CCQ', topCutSize: 8, tiedLine: null })).toEqual([['Day 2', 34, false], ['Top 32', 32, true], ['Top 8', 8, false]])
  })
})

describe('qualificationGroups', () => {
  const q = (playerId, event, region, rank, worlds = false, playerName = `P${playerId}`) => ({
    playerId, playerName, eventId: event, event, region, year: 2027, rank, worlds,
  })

  it('groups invites by what they are for, Worlds first, one row per player', async () => {
    const { qualificationGroups, qualificationsByPlayer } = await import('../resultsArchive')
    const list = [
      q('1', 'London ME1', 'Europe', 1, true, 'Old name'),
      q('2', 'London ME1', 'Europe', 30),
      q('1', 'London ME2', 'Europe', 4, false, 'New name'),
      q('3', 'Bangkok', 'Asia', 16),
    ]
    const groups = qualificationGroups(list)
    expect(groups.map((g) => [g.key, g.code, g.players.length])).toEqual([
      ['worlds-2027', 'Worlds', 1], ['Europe-2027', 'EU', 2], ['Asia-2027', 'ASIA', 1],
    ])
    expect(groups[1].players[0]).toEqual({
      playerId: '1', playerName: 'New name',
      earned: [{ event: 'London ME1', eventId: 'London ME1', rank: 1 }, { event: 'London ME2', eventId: 'London ME2', rank: 4 }],
    })
    expect(qualificationsByPlayer(list).get('1')).toHaveLength(2)
    expect(() => qualificationGroups([q('1', 'x', 'Atlantis', 1)])).toThrow('Unknown championship region')
  })

  it('lists an invite earned off Play Hub by name, a Worlds-only one under Worlds alone', async () => {
    const { qualificationGroups, qualificationsByPlayer } = await import('../resultsArchive')
    const off = [
      { ...q(null, 'DLC Kobe', null, 1, true, 'Midori'), eventId: null },
      { ...q(null, 'DLC Nanjing', 'China', 1, true, 'Douham'), eventId: null },
    ]
    expect(qualificationGroups(off).map((g) => [g.key, g.players.map((p) => p.playerName)])).toEqual([
      ['worlds-2027', ['Midori', 'Douham']], ['China-2027', ['Douham']],
    ])
    expect(qualificationsByPlayer(off).size).toBe(0)
  })

  it('merges the championships a player played and is invited to into one badge per region', async () => {
    const { championshipBadges } = await import('../resultsArchive')
    const played = [{ eventId: '924487', region: 'Europe', year: 2026 }, { eventId: '886104', region: 'North America', year: 2026 }]
    const invites = [
      { region: 'Europe', year: 2027 }, { region: 'Europe', year: 2027 }, // two events, one invite
      { region: 'Europe', year: 2026 }, // invited and played: played
      { region: null, year: 2027, worlds: true }, // Worlds only
      { region: 'Asia', year: 2027 },
    ]
    expect(championshipBadges(played, invites)).toEqual([
      { region: 'Europe', years: [{ year: 2026, played: true }, { year: 2027, played: false }] },
      { region: 'North America', years: [{ year: 2026, played: true }] },
      { region: 'Asia', years: [{ year: 2027, played: false }] },
    ])
    // At the European Championship itself everyone played it: no badge for it.
    expect(championshipBadges(played, [], '924487').map((b) => b.region)).toEqual(['North America'])
  })
})
