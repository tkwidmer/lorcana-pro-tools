import { describe, it, expect } from 'vitest'
import {
  DATE_PRESETS, isAfkGame, colorKey, deckKey, filterGames, buildDeckStats, summarizeRecord, mmrRange, decklistText,
} from '../analyticsOverview'
import { deckFingerprint } from '../deckFingerprint'

const DAY = 86400000
const NOW = 1_800_000_000_000

describe('isAfkGame', () => {
  it('is true for afk and timeout endings only', () => {
    expect(isAfkGame({ victoryReason: 'afk' })).toBe(true)
    expect(isAfkGame({ victoryReason: 'timeout' })).toBe(true)
    expect(isAfkGame({ victoryReason: 'lore' })).toBe(false)
    expect(isAfkGame({})).toBe(false)
  })
})

describe('colorKey', () => {
  it('joins the inks in alphabetical order without touching the input', () => {
    const inks = ['steel', 'amber']
    expect(colorKey(inks)).toBe('amber/steel')
    expect(inks).toEqual(['steel', 'amber'])
  })

  it('is null for no inks', () => {
    expect(colorKey([])).toBeNull()
    expect(colorKey(undefined)).toBeNull()
  })
})

describe('deckKey', () => {
  const list = [{ cardId: '1-1', count: 4 }]
  it('prefers the duels.ink deck id', () => {
    expect(deckKey({ deck_id: 'd1', yourDecklist: list })).toBe('d1')
  })
  it('falls back to the decklist fingerprint, then null', () => {
    expect(deckKey({ yourDecklist: list })).toBe(deckFingerprint(list))
    expect(deckKey({})).toBeNull()
  })
})

describe('filterGames', () => {
  const game = (id, over = {}) => ({
    id, playedAt: NOW - DAY, queue_name: 'Core BO1', userId: 'u1',
    myInkCombo: ['amber', 'steel'], oppInkCombo: ['ruby', 'sapphire'], ...over,
  })
  const games = [
    game('recent'),
    game('old', { playedAt: NOW - 10 * DAY }),
    game('saved-only', { playedAt: undefined, savedAt: NOW - 2 * DAY }),
    game('afk', { victoryReason: 'afk' }),
    game('timeout', { victoryReason: 'timeout', playedAt: NOW - 20 * DAY }),
    game('bo3', { queue_name: 'Infinity BO3', userId: 'u2', myInkCombo: ['steel', 'amber'], oppInkCombo: ['emerald', 'amethyst'] }),
    game('sealed', { queue_name: null, myInkCombo: ['amber', 'ruby', 'steel'], oppInkCombo: [] }),
  ]
  const ids = result => result.games.map(g => g.id)

  it('keeps every game and offers every option with no filters', () => {
    const result = filterGames(games, undefined, NOW)
    expect(result.games).toEqual(games)
    expect(result.afkCount).toBe(2)
    expect(result.queues).toEqual(['Core BO1', 'Infinity BO3'])
    expect(result.myColorOptions).toEqual(['amber/steel'])
    expect(result.oppColorOptions).toEqual(['amethyst/emerald', 'ruby/sapphire'])
  })

  it('cuts by period on playedAt, falling back to savedAt', () => {
    expect(ids(filterGames(games, { date: '3d' }, NOW))).toEqual(['recent', 'saved-only', 'afk', 'bo3', 'sealed'])
    expect(ids(filterGames(games, { date: '14d' }, NOW))).not.toContain('timeout')
    expect(ids(filterGames(games, { date: 'month' }, NOW))).toHaveLength(7)
  })

  it('includes a game played exactly at the cutoff', () => {
    expect(ids(filterGames([game('edge', { playedAt: NOW - 3 * DAY })], { date: '3d' }, NOW))).toEqual(['edge'])
  })

  it('counts AFK games inside the period whether or not they are excluded', () => {
    const result = filterGames(games, { date: '3d', excludeAfk: true }, NOW)
    expect(result.afkCount).toBe(1)
    expect(ids(result)).not.toContain('afk')
  })

  it('narrows the queue and color options to the chosen player', () => {
    const result = filterGames(games, { player: 'u2' }, NOW)
    expect(ids(result)).toEqual(['bo3'])
    expect(result.queues).toEqual(['Infinity BO3'])
    expect(result.oppColorOptions).toEqual(['amethyst/emerald'])
  })

  it('does not narrow the options by queue or color', () => {
    const result = filterGames(games, { queue: 'Infinity BO3', oppColors: 'amethyst/emerald' }, NOW)
    expect(ids(result)).toEqual(['bo3'])
    expect(result.queues).toEqual(['Core BO1', 'Infinity BO3'])
    expect(result.oppColorOptions).toEqual(['amethyst/emerald', 'ruby/sapphire'])
  })

  it('matches colors in any order and can select a three-ink deck by key', () => {
    expect(ids(filterGames(games, { myColors: 'amber/steel' }, NOW))).toEqual(['recent', 'old', 'saved-only', 'afk', 'timeout', 'bo3'])
    expect(ids(filterGames(games, { myColors: 'amber/steel', oppColors: 'ruby/sapphire' }, NOW))).not.toContain('bo3')
  })

  it('ignores an unknown period key', () => {
    expect(filterGames(games, { date: 'nope' }, NOW).games).toHaveLength(0)
  })

  it('lists five periods, shortest first', () => {
    expect(DATE_PRESETS.map(p => p.days)).toEqual([3, 7, 14, 21, 30])
  })
})

describe('buildDeckStats', () => {
  const listA = [{ cardId: '1-1', count: 4 }]
  const games = [
    { deck_id: 'd1', myPlayerNum: 1, winner: 1, p1FinalLore: 20, p2FinalLore: 5, myInkCombo: ['amber', 'steel'], yourDecklist: listA },
    { deck_id: 'd1', myPlayerNum: 2, winner: '1', p1FinalLore: 20, p2FinalLore: 8, deckName: 'ignored later name' },
    { deck_id: 'd2', myPlayerNum: 2, winner: '2', p2FinalLore: 20 },
    { deck_id: 'd2', myPlayerNum: 2, winner: 2 },
    { deck_id: 'd2', myPlayerNum: 2, winner: 1, p2FinalLore: 0 },
    { yourDecklist: listA, winner: 1 },
    { winner: 1, myPlayerNum: 1 },
  ]

  it('groups by deck, most games first, with the first game naming the deck', () => {
    const stats = buildDeckStats(games, { d1: 'Steelsong', d2: 'Ruby Rush' })
    expect(stats.map(s => s.fp)).toEqual(['d2', 'd1', deckFingerprint(listA)])
    expect(stats[1]).toEqual({
      fp: 'd1', colors: ['amber', 'steel'], name: 'Steelsong',
      wins: 1, losses: 1, loreTotal: 28, loreGames: 2, latestDecklist: listA,
    })
  })

  it('counts lore only in games that recorded it, zero included', () => {
    const [d2] = buildDeckStats(games)
    expect(d2).toMatchObject({ wins: 2, losses: 1, loreTotal: 20, loreGames: 2, name: null, colors: [], latestDecklist: null })
  })

  it('adds a deck for a game with no known side but gives it no result', () => {
    const fingerprinted = buildDeckStats(games).find(s => s.fp === deckFingerprint(listA))
    expect(fingerprinted).toMatchObject({ wins: 0, losses: 0, loreGames: 0 })
  })

  it('skips games with neither deck id nor decklist', () => {
    expect(buildDeckStats([{ winner: 1, myPlayerNum: 1 }])).toEqual([])
  })

  it('prefers the name stored on the game over the API name', () => {
    expect(buildDeckStats([{ deck_id: 'd1', deckName: 'Mine' }], { d1: 'API' })[0].name).toBe('Mine')
  })
})

describe('summarizeRecord', () => {
  const g = (won, wentFirst, match_id) => ({ won, wentFirst, match_id })

  it('is all zeroes for no games', () => {
    expect(summarizeRecord([])).toEqual({
      games: 0, wins: 0, first: { games: 0, wins: 0 }, second: { games: 0, wins: 0 },
      matches: { played: 0, wins: 0, losses: 0 },
    })
  })

  it('splits the record by who went first', () => {
    const record = summarizeRecord([g(true, true), g(false, true), g(true, false), g(true, false)])
    expect(record).toMatchObject({ games: 4, wins: 3, first: { games: 2, wins: 1 }, second: { games: 2, wins: 2 } })
  })

  it('counts a Bo3 match only once one side has two game wins', () => {
    const record = summarizeRecord([
      g(true, true, 'm1'), g(true, false, 'm1'),
      g(false, true, 'm2'), g(true, false, 'm2'), g(false, true, 'm2'),
      g(true, true, 'm3'), g(false, false, 'm3'),
      g(true, true, 'm4'),
      g(true, true),
    ])
    expect(record.matches).toEqual({ played: 2, wins: 1, losses: 1 })
    expect(record.games).toBe(9)
  })
})

describe('mmrRange', () => {
  it('has no range without MMR data', () => {
    expect(mmrRange([{ playedAt: 1 }, { playedAt: 2, mmr_delta: null }])).toEqual({ tracked: 0, low: null, peak: null })
  })

  it('spans the rating before the earliest tracked game and every rating after', () => {
    const games = [
      { playedAt: 3, mmr_delta: -30, mmr_before: 1520, mmr_after: 1490 },
      { playedAt: 1, mmr_delta: 10, mmr_before: 1500, mmr_after: 1510 },
      { playedAt: 2, mmr_delta: 10, mmr_before: 1510, mmr_after: 1520 },
      { playedAt: 4 },
    ]
    expect(mmrRange(games)).toEqual({ tracked: 3, low: 1490, peak: 1520 })
    expect(games[0].playedAt).toBe(3)
  })

  it('starts from mmr_after when mmr_before is missing, and reuses the start for a game without mmr_after', () => {
    expect(mmrRange([{ playedAt: 1, mmr_delta: 5, mmr_after: 1505 }, { playedAt: 2, mmr_delta: 5 }])).toEqual({ tracked: 2, low: 1505, peak: 1505 })
    expect(mmrRange([{ playedAt: 1, mmr_delta: 5 }])).toEqual({ tracked: 1, low: 0, peak: 0 })
  })
})

describe('decklistText', () => {
  it('writes one "count name" line per entry, keeping an unknown id as it is', () => {
    expect(decklistText([{ cardId: '1-1', count: 4 }, { cardId: '9-9', count: 2 }], { '1-1': 'Elsa - Snow Queen' }))
      .toBe('4 Elsa - Snow Queen\n2 9-9')
  })
})
