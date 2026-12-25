import { describe, it, expect } from 'vitest'
import {
  ROGUE_THRESHOLD, filterHistory, twoColorPairs, deckGameCounts, mostPlayedDeck, gamesOnDeck,
  personalRecords, playDrawDelta, matchupLookup, defaultMeta, effectiveMeta, totalMeta, planningShares,
  playDrawSplit, buildPlanRows, sortPlanRows, deckAlternatives, deckGamelogs, leaksByMatchup, weakMatchupDrills,
} from '../practicePlan'

const game = (mine, opp, result, wentFirst = true, extra = {}) => ({
  your_deck_colors: mine, opp_deck_colors: opp, result, went_first: wentFirst, ...extra,
})
const many = (n, ...args) => Array.from({ length: n }, () => game(...args))

describe('filterHistory', () => {
  const now = Date.parse('2026-06-30T12:00:00Z')
  const games = [
    { id: 'a', queue_name: 'core-bo1', started_at: '2026-06-29T12:00:00Z' },
    { id: 'b', queue_name: 'core-bo3', started_at: '2026-06-20T12:00:00Z' },
    { id: 'c', queue_name: 'core-bo1', started_at: '2026-05-01T12:00:00Z' },
    { id: 'd', queue_name: 'core-bo1' },
  ]
  const ids = (opts) => filterHistory(games, { now, ...opts }).map((g) => g.id)

  it('returns every game without filters', () => {
    expect(filterHistory(games)).toBe(games)
  })

  it('keeps one queue', () => {
    expect(ids({ queue: 'core-bo1' })).toEqual(['a', 'c', 'd'])
  })

  it('keeps games inside the range and drops rows without a start time', () => {
    expect(ids({ range: '7d' })).toEqual(['a'])
    expect(ids({ range: '14d' })).toEqual(['a', 'b'])
    expect(ids({ range: '30d' })).toEqual(['a', 'b'])
  })

  it('includes a game exactly on the cutoff', () => {
    const edge = [{ id: 'e', started_at: '2026-06-23T12:00:00Z' }]
    expect(filterHistory(edge, { range: '7d', now })).toHaveLength(1)
  })

  it('applies both filters together', () => {
    expect(ids({ queue: 'core-bo3', range: '7d' })).toEqual([])
  })
})

describe('twoColorPairs', () => {
  it('keeps two-ink pairs and keys them by sorted ink names', () => {
    const stats = { colorPairs: [
      { colors: ['steel', 'amber'], games: 10 },
      { colors: ['amber', 'ruby', 'steel'], games: 5 },
      { colors: ['ruby'], games: 1 },
    ] }
    expect(twoColorPairs(stats)).toEqual([{ colors: ['steel', 'amber'], games: 10, key: 'amber+steel' }])
  })

  it('is empty without stats', () => {
    expect(twoColorPairs(null)).toEqual([])
    expect(twoColorPairs({})).toEqual([])
  })
})

describe('deckGameCounts and mostPlayedDeck', () => {
  it('counts games per two-ink deck, whatever the result or ink order', () => {
    const counts = deckGameCounts([
      game('ruby/sapphire', 'amber/steel', 'win'),
      game('Sapphire/Ruby', 'amber/steel', 'draw'),
      game('amber/steel', 'ruby/sapphire', 'loss'),
      game('amber/ruby/steel', 'ruby/sapphire', 'win'),
      game(undefined, 'ruby/sapphire', 'win'),
    ])
    expect([...counts]).toEqual([['ruby+sapphire', 2], ['amber+steel', 1]])
    expect(mostPlayedDeck(counts)).toBe('ruby+sapphire')
  })

  it('gives the first deck seen on a tie and an empty key for no games', () => {
    expect(mostPlayedDeck(new Map([['a+b', 2], ['c+d', 2]]))).toBe('a+b')
    expect(mostPlayedDeck(new Map())).toBe('')
  })
})

describe('gamesOnDeck', () => {
  it('keeps the games played on one ink pair', () => {
    const games = [game('ruby/sapphire', 'x', 'win'), game('amber/steel', 'x', 'win'), game('sapphire/ruby', 'x', 'loss')]
    expect(gamesOnDeck(games, 'ruby+sapphire')).toEqual([games[0], games[2]])
    expect(gamesOnDeck(games, '')).toEqual([])
  })
})

describe('personalRecords', () => {
  it('counts wins and losses per opposing pair, split by who went first', () => {
    const records = personalRecords([
      game('x', 'amber/steel', 'win', true),
      game('x', 'steel/amber', 'loss', true),
      game('x', 'amber/steel', 'win', false),
      game('x', 'amber/steel', 'loss', null),
      game('x', 'ruby/sapphire', 'loss', false),
    ])
    expect(records.get('amber+steel')).toEqual({
      games: 4, wins: 2, losses: 2, play: { games: 2, wins: 1 }, draw: { games: 1, wins: 1 },
    })
    expect(records.get('ruby+sapphire')).toEqual({
      games: 1, wins: 0, losses: 1, play: { games: 0, wins: 0 }, draw: { games: 1, wins: 0 },
    })
  })

  it('leaves out draws, unfinished games and opponents that are not two inks', () => {
    const records = personalRecords([
      game('x', 'amber/steel', 'draw'),
      game('x', 'amber/steel', null),
      game('x', 'amber/ruby/steel', 'win'),
      game('x', 'amber', 'win'),
      game('x', undefined, 'win'),
    ])
    expect(records.size).toBe(0)
  })
})

describe('playDrawDelta', () => {
  it('is the win rate on the play minus on the draw', () => {
    const games = [
      ...many(3, 'x', 'y', 'win', true), ...many(1, 'x', 'y', 'loss', true),
      ...many(1, 'x', 'y', 'win', false), ...many(3, 'x', 'y', 'loss', false),
      ...many(5, 'x', 'y', 'draw', true), ...many(5, 'x', 'y', 'win', null),
    ]
    expect(playDrawDelta(games, 4)).toBeCloseTo(0.5)
  })

  it('is null under the minimum on either side (30 by default)', () => {
    const games = [...many(30, 'x', 'y', 'win', true), ...many(29, 'x', 'y', 'loss', false)]
    expect(playDrawDelta(games)).toBeNull()
    expect(playDrawDelta([...games, game('x', 'y', 'loss', false)])).toBe(1)
  })
})

describe('matchupLookup', () => {
  const lookup = matchupLookup({ matchups: [
    { colorsA: ['steel', 'amber'], colorsB: ['ruby', 'sapphire'], games: 200, winsA: 120, winRate: 60, firstPlayerGames: 90, firstPlayerWinRate: 70 },
    { colorsA: ['amber', 'emerald'], colorsB: ['emerald', 'steel'], games: 50, winsA: 20, winRate: 40, firstPlayerWinRate: 45 },
  ] })

  it('keys the row from its own side', () => {
    expect(lookup.get('amber+steel|ruby+sapphire')).toMatchObject({ winRate: 60, winsA: 120, games: 200, _flipped: false })
  })

  it('flips the win rate, wins and sides for the other side', () => {
    expect(lookup.get('ruby+sapphire|amber+steel')).toMatchObject({
      winRate: 40, winsA: 80, games: 200, colorsA: ['ruby', 'sapphire'], colorsB: ['steel', 'amber'], _flipped: true,
    })
  })

  // Side A went first in 90 games and won 63 (70%); so B went first in the
  // other 110, where A won 120 - 63 = 57 and B the remaining 53.
  it('gives the other side its own first-player games and rate', () => {
    const flipped = lookup.get('ruby+sapphire|amber+steel')
    expect(flipped.firstPlayerGames).toBe(110)
    expect(flipped.firstPlayerWinRate).toBeCloseTo((53 / 110) * 100)
    expect(lookup.get('amber+steel|ruby+sapphire')).toMatchObject({ firstPlayerGames: 90, firstPlayerWinRate: 70 })
  })

  it('has no first-player rate for the other side when the row lacks firstPlayerGames', () => {
    expect(lookup.get('emerald+steel|amber+emerald').firstPlayerWinRate).toBeNull()
    expect(lookup.get('amber+emerald|emerald+steel').firstPlayerWinRate).toBe(45)
  })

  it('is empty without stats', () => {
    expect(matchupLookup(null).size).toBe(0)
  })
})

describe('defaultMeta', () => {
  it('zeroes pairs under the rogue threshold and scales the rest to 100', () => {
    const meta = defaultMeta([{ key: 'a', games: 60 }, { key: 'b', games: 36 }, { key: 'c', games: 4 }])
    expect(meta.c).toBe(0)
    expect(meta.a).toBeCloseTo(62.5)
    expect(meta.b).toBeCloseTo(37.5)
  })

  it('keeps a pair exactly on the threshold', () => {
    const meta = defaultMeta([{ key: 'a', games: 95 }, { key: 'b', games: ROGUE_THRESHOLD }])
    expect(meta.b).toBeCloseTo(5)
  })

  it('is empty without games and all zero when every pair is rogue', () => {
    expect(defaultMeta([{ key: 'a', games: 0 }])).toEqual({})
    expect(defaultMeta([])).toEqual({})
    const rogue = defaultMeta(Array.from({ length: 25 }, (_, i) => ({ key: `p${i}`, games: 1 })))
    expect(Object.values(rogue).every((v) => v === 0)).toBe(true)
  })
})

describe('effectiveMeta, totalMeta and planningShares', () => {
  const pairs = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]

  it('takes the override, else the default, else 0', () => {
    expect(effectiveMeta(pairs, { a: 0, b: 70 }, { a: 60, b: 40 })).toEqual({ a: 0, b: 70, c: 0 })
  })

  it('sums every percent, rogue ones included', () => {
    expect(totalMeta({ a: 60, b: 40, c: 3 })).toBe(103)
    expect(totalMeta({})).toBe(0)
  })

  it('shares the planning meta among the pairs at or over the rogue threshold', () => {
    const shares = planningShares({ a: 60, b: 20, c: 4.9 })
    expect(shares.get('a')).toBeCloseTo(0.75)
    expect(shares.get('b')).toBeCloseTo(0.25)
    expect(shares.get('c')).toBe(0)
  })

  it('gives every pair 0 when nothing is over the threshold', () => {
    expect([...planningShares({ a: 1, b: 2 }).values()]).toEqual([0, 0])
  })
})

describe('playDrawSplit', () => {
  const side = (games, wins) => ({ games, wins })

  it('uses the personal split with 5 games on each side, shrunk toward the effective rate', () => {
    const split = playDrawSplit({
      effectiveWR: 50, personal: { play: side(8, 8), draw: side(8, 0) }, publicWR: 50, publicFirstWR: 60, globalDelta: 0.2,
    })
    expect(split).toEqual({ wrPlay: 0.75, wrDraw: 0.25, splitSource: 'personal' })
  })

  it('falls back to the public first-player rate applied symmetrically', () => {
    const split = playDrawSplit({
      effectiveWR: 55, personal: { play: side(4, 4), draw: side(9, 0) }, publicWR: 50, publicFirstWR: 54, globalDelta: 0.2,
    })
    expect(split.splitSource).toBe('public')
    expect(split.wrPlay).toBeCloseTo(0.59)
    expect(split.wrDraw).toBeCloseTo(0.51)
  })

  it('then to the overall personal delta, half on each side', () => {
    const split = playDrawSplit({ effectiveWR: 50, personal: undefined, publicWR: 50, publicFirstWR: null, globalDelta: 0.1 })
    expect(split.splitSource).toBe('global')
    expect(split.wrPlay).toBeCloseTo(0.55)
    expect(split.wrDraw).toBeCloseTo(0.45)
  })

  it('is flat without any source', () => {
    expect(playDrawSplit({ effectiveWR: 62, publicWR: null, publicFirstWR: 70, globalDelta: null }))
      .toEqual({ wrPlay: 0.62, wrDraw: 0.62, splitSource: 'flat' })
  })

  it('clamps both rates to 1%..99%', () => {
    const split = playDrawSplit({ effectiveWR: 95, publicWR: 50, publicFirstWR: 70, globalDelta: null })
    expect(split.wrPlay).toBe(0.99)
    expect(split.wrDraw).toBeCloseTo(0.75)
    expect(playDrawSplit({ effectiveWR: 5, publicWR: 50, publicFirstWR: 70, globalDelta: null }).wrDraw).toBe(0.01)
  })
})

describe('buildPlanRows', () => {
  const pairs = [
    { key: 'amber+steel', colors: ['amber', 'steel'] },
    { key: 'emerald+ruby', colors: ['emerald', 'ruby'] },
    { key: 'amber+amethyst', colors: ['amber', 'amethyst'] },
  ]
  const lookup = matchupLookup({ matchups: [
    { colorsA: ['ruby', 'sapphire'], colorsB: ['amber', 'steel'], games: 400, winsA: 200, winRate: 50 },
    { colorsA: ['emerald', 'ruby'], colorsB: ['ruby', 'sapphire'], games: 300, winsA: 120, winRate: 40, firstPlayerGames: 100, firstPlayerWinRate: 45 },
  ] })
  const records = personalRecords([...many(2, 'x', 'amber/steel', 'win'), ...many(8, 'x', 'amber/steel', 'loss')])
  const build = (over = {}) => buildPlanRows({
    pairs, deckKey: 'ruby+sapphire', metaByKey: { 'amber+steel': 60, 'emerald+ruby': 40, 'amber+amethyst': 2 },
    lookup, records, budget: 50, ...over,
  })
  const row = (key, over) => build(over).find((r) => r.key === key)

  it('is empty without a deck or without pairs', () => {
    expect(build({ deckKey: '' })).toEqual([])
    expect(build({ pairs: [] })).toEqual([])
  })

  it('blends the personal record with the public rate', () => {
    const r = row('amber+steel')
    expect(r.personalWR).toBe(20)
    expect(r.publicWR).toBe(50)
    expect(r.publicGames).toBe(400)
    expect(r.delta).toBe(-30)
    expect(r.shrunkWR).toBeCloseTo(35) // (2 + 0.5 × 10) / (10 + 10)
    expect(r.effectiveWR).toBeCloseTo(35)
    expect(r.ceilingWR).toBe(52) // public + 2 beats effective + 3
    expect(r.ciLo).toBeLessThan(20)
    expect(r.ciHi).toBeGreaterThan(20)
    expect(r.personal.losses).toBe(8)
  })

  it('uses the flipped public rate alone without personal games', () => {
    const r = row('emerald+ruby')
    expect(r.personal).toBeUndefined()
    expect(r.personalWR).toBeNull()
    expect(r.delta).toBeNull()
    expect([r.ciLo, r.ciHi]).toEqual([null, null])
    expect(r.publicWR).toBe(60)
    expect(r.effectiveWR).toBe(60)
    expect(r.ceilingWR).toBe(63) // effective + 3 beats public + 2
    expect(r.splitSource).toBe('public')
    // Side A won 45 of its 100 games on the play, so 75 of the 200 where
    // this deck went first: this deck won 125 of those, 62.5%, 2.5 pp over 60.
    expect(r.wrPlay).toBeCloseTo(0.625)
    expect(r.wrDraw).toBeCloseTo(0.575)
  })

  it('assumes 50% and a 5 pp ceiling with neither record nor public row', () => {
    const r = row('amber+amethyst')
    expect(r.publicWR).toBeNull()
    expect(r.publicGames).toBe(0)
    expect(r.effectiveWR).toBe(50)
    expect(r.ceilingWR).toBe(55)
    expect(r.splitSource).toBe('flat')
  })

  it('marks a pair under the rogue threshold and gives it no share, lift or reps', () => {
    const r = row('amber+amethyst')
    expect(r.isRogue).toBe(true)
    expect(r.metaPct).toBe(2)
    expect(r.normalizedMeta).toBe(0)
    expect(r.liftPP).toBe(0)
    expect(r.impact).toBe(0)
    expect(r.recommendedReps).toBe(0)
  })

  it('splits the budget by meta share times the gap to the ceiling', () => {
    const a = row('amber+steel')
    const b = row('emerald+ruby')
    expect(a.normalizedMeta).toBeCloseTo(0.6)
    expect(a.liftPP).toBeCloseTo(10.2) // 0.6 × (52 − 35)
    expect(a.impact).toBeCloseTo(0.102)
    expect(b.liftPP).toBeCloseTo(1.2) // 0.4 × (63 − 60)
    expect(a.recommendedReps).toBe(45) // 50 × 0.102 / 0.114
    expect(b.recommendedReps).toBe(5)
  })

  it('applies the overall play/draw delta where no other split exists', () => {
    const r = row('amber+steel', { globalDelta: 0.1 })
    expect(r.splitSource).toBe('global')
    expect(r.wrPlay).toBeCloseTo(0.4)
    expect(r.wrDraw).toBeCloseTo(0.3)
  })

  it('gives zero reps to every row when nothing has impact', () => {
    const rows = build({ metaByKey: {} })
    expect(rows.map((r) => r.recommendedReps)).toEqual([0, 0, 0])
    expect(rows.every((r) => r.isRogue)).toBe(true)
  })
})

describe('sortPlanRows', () => {
  const rows = [
    { key: 'a', metaPct: 10, impact: 0.3, personalWR: 60, publicWR: null, liftPP: 1 },
    { key: 'b', metaPct: 30, impact: 0.1, personalWR: null, publicWR: 45, liftPP: 3 },
    { key: 'c', metaPct: 20, impact: 0.2, personalWR: 40, publicWR: 55, liftPP: 2 },
  ]
  const order = (sortBy) => sortPlanRows(rows, sortBy).map((r) => r.key).join('')

  it('sorts meta, impact and lift high to low', () => {
    expect(order('meta')).toBe('bca')
    expect(order('impact')).toBe('acb')
    expect(order('lift')).toBe('bca')
  })

  it('sorts win rates low to high with missing ones first', () => {
    expect(order('personal')).toBe('bca')
    expect(order('public')).toBe('abc')
  })

  it('falls back to meta for an unknown key and leaves the input alone', () => {
    expect(order('nope')).toBe('bca')
    expect(rows.map((r) => r.key).join('')).toBe('abc')
  })
})

describe('deckAlternatives', () => {
  const pairs = [
    { key: 'amber+steel', colors: ['amber', 'steel'] },
    { key: 'emerald+ruby', colors: ['emerald', 'ruby'] },
    { key: 'amber+amethyst', colors: ['amber', 'amethyst'] },
  ]
  const metaByKey = { 'amber+steel': 60, 'emerald+ruby': 40, 'amber+amethyst': 4 }
  const lookup = matchupLookup({ matchups: [
    { colorsA: ['ruby', 'sapphire'], colorsB: ['amber', 'steel'], games: 400, winsA: 200, winRate: 50 },
    { colorsA: ['ruby', 'sapphire'], colorsB: ['emerald', 'ruby'], games: 400, winsA: 240, winRate: 60 },
  ] })
  const games = [
    ...many(10, 'ruby/sapphire', 'amber/steel', 'win'),
    ...many(10, 'ruby/sapphire', 'amber/amethyst', 'loss'),
    ...many(20, 'amethyst/steel', 'amber/steel', 'loss'),
    ...many(19, 'amber/emerald', 'amber/steel', 'win'),
  ]

  it('projects each deck with enough games against the planning meta, best first', () => {
    const decks = deckAlternatives({ games, pairs, metaByKey, lookup })
    expect(decks.map((d) => d.key)).toEqual(['ruby+sapphire', 'amethyst+steel'])
    // 0.6 × (10 + 0.5 × 10) / 20 + 0.4 × 0.6 (public only) = 0.69
    expect(decks[0]).toMatchObject({ colors: ['ruby', 'sapphire'], sampleN: 20, totalGames: 10 })
    expect(decks[0].expectedWR).toBeCloseTo(69)
    // no public row: raw 0/20 against amber/steel, 50% assumed against emerald/ruby
    expect(decks[1].expectedWR).toBeCloseTo(20)
    expect(decks[1].totalGames).toBe(20)
  })

  it('honours a lower game minimum', () => {
    expect(deckAlternatives({ games, pairs, metaByKey, lookup, minGames: 19 })).toHaveLength(3)
  })

  it('is empty without games, pairs or a deck with enough games', () => {
    expect(deckAlternatives({ games: [], pairs, metaByKey, lookup })).toEqual([])
    expect(deckAlternatives({ games, pairs: [], metaByKey, lookup })).toEqual([])
    expect(deckAlternatives({ games: games.slice(0, 5), pairs, metaByKey, lookup })).toEqual([])
  })
})

const badChallenge = { player: 1, turn: 3, attackerName: 'Elsa', defenderName: 'Mickey', attackerBanished: true, defenderBanished: false }
const gamelog = (id, opp, extra = {}) => ({
  id, myPlayerNum: 1, winner: 2, myInkCombo: ['ruby', 'sapphire'], oppInkCombo: opp, turns: [], challenges: [badChallenge], ...extra,
})

describe('deckGamelogs', () => {
  it('keeps the readable gamelogs played on the deck', () => {
    const logs = [
      gamelog('a', ['amber', 'steel']),
      gamelog('b', ['amber', 'steel'], { myInkCombo: ['sapphire', 'ruby'] }),
      gamelog('c', ['amber', 'steel'], { myInkCombo: ['amber', 'steel'] }),
      gamelog('d', ['amber', 'steel'], { myInkCombo: ['ruby'] }),
      gamelog('e', ['amber', 'steel'], { myPlayerNum: null }),
      gamelog('f', ['amber', 'steel'], { turns: undefined, challenges: undefined }),
      gamelog('g', ['amber', 'steel'], { turns: undefined }),
    ]
    expect(deckGamelogs(logs, 'ruby+sapphire').map((g) => g.id)).toEqual(['a', 'b', 'g'])
  })

  it('is empty without a deck', () => {
    expect(deckGamelogs([gamelog('a', ['amber', 'steel'])], '')).toEqual([])
  })

  it('returns a record without raw logs untouched and re-parses one that has them', () => {
    const plain = gamelog('a', ['amber', 'steel'], { _rawLogs: [] })
    const raw = gamelog('b', ['amber', 'steel'], { challenges: 'stale', _rawLogs: [{ type: 'TURN_START', player: 1, turnNumber: 1, data: {} }] })
    const [first, second] = deckGamelogs([plain, raw], 'ruby+sapphire')
    expect(first).toBe(plain)
    expect(second.id).toBe('b')
    expect(Array.isArray(second.turns)).toBe(true)
    expect(second.challenges).toEqual([])
    expect(second.oppInkCombo).toEqual(['amber', 'steel'])
  })
})

describe('leaksByMatchup', () => {
  it('summarizes leaks per two-ink opponent', () => {
    const leaks = leaksByMatchup([
      gamelog('a', ['steel', 'amber']),
      gamelog('b', ['amber', 'steel']),
      gamelog('c', ['emerald', 'ruby'], { challenges: [] }),
      gamelog('d', ['amber', 'ruby', 'steel']),
      gamelog('e', undefined),
    ])
    expect([...leaks.keys()]).toEqual(['amber+steel', 'emerald+ruby'])
    expect(leaks.get('amber+steel').games).toBe(2)
    expect(leaks.get('amber+steel').summary.ranked[0]).toMatchObject({ type: 'bad_challenge', gamesAffected: 2, totalCount: 2 })
    expect(leaks.get('emerald+ruby').summary.ranked).toEqual([])
  })
})

describe('weakMatchupDrills', () => {
  const leaks = leaksByMatchup([
    gamelog('a', ['amber', 'steel']), gamelog('b', ['amber', 'ruby']), gamelog('c', ['amber', 'emerald']),
    gamelog('d', ['emerald', 'ruby'], { challenges: [] }),
  ])
  const planRow = (key, effectiveWR, delta, normalizedMeta) => ({ key, effectiveWR, delta, normalizedMeta })

  it('keeps weak rows that have leaks, biggest meta share first', () => {
    const drills = weakMatchupDrills([
      planRow('amber+steel', 51.9, null, 0.2), // under 52%
      planRow('amber+ruby', 60, -8, 0.5), // 8 pp under public
      planRow('amber+emerald', 52, -7.9, 0.9), // neither
      planRow('emerald+ruby', 30, -20, 0.9), // gamelogs but no leaks
      planRow('ruby+steel', 30, -20, 0.9), // no gamelogs
    ], leaks)
    expect(drills.map((d) => d.key)).toEqual(['amber+ruby', 'amber+steel'])
    expect(drills[0].gameCount).toBe(1)
    expect(drills[0].leakSummary.ranked[0].type).toBe('bad_challenge')
  })

  it('breaks a meta tie by the lower win rate and stops at the limit', () => {
    const rows = [planRow('amber+steel', 40, null, 0.3), planRow('amber+ruby', 30, null, 0.3), planRow('amber+emerald', 20, null, 0.1)]
    expect(weakMatchupDrills(rows, leaks).map((d) => d.key)).toEqual(['amber+ruby', 'amber+steel', 'amber+emerald'])
    expect(weakMatchupDrills(rows, leaks, 2)).toHaveLength(2)
  })
})
