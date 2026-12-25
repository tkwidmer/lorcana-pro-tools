import { describe, it, expect } from 'vitest'
import { inkPairMatrix, inkPairList, matchupUnit } from '../inkPairMatrix'
import { matchupKey } from '../inkColors'

const AS = ['amber', 'steel']
const AE = ['amber', 'emerald']
const RS = ['ruby', 'sapphire']
const key = matchupKey

const stats = {
  colorPairs: [
    { colors: AS, winRate: 49, games: 900 },
    { colors: AE, winRate: 53, games: 400 },
    { colors: RS, winRate: 51, games: 1200 },
    { colors: ['amber'], winRate: 70, games: 10 },
    { colors: ['amber', 'ruby', 'steel'], winRate: 60, games: 5 },
  ],
  matchups: [
    { colorsA: AS, colorsB: AE, games: 200, winsA: 80, winRate: 40, firstPlayerWinRate: 55 },
    { colorsA: AS, colorsB: AS, games: 100, winsA: 50, winRate: 50, firstPlayerWinRate: 57 },
    { colorsA: ['amber'], colorsB: AE, games: 4, winsA: 1, winRate: 25 },
  ],
}

describe('inkPairMatrix', () => {
  it('lists the two-ink pairs that appear in a matchup, best win rate first', () => {
    expect(inkPairMatrix(stats).pairs).toEqual([
      { key: key(AE), colors: AE, winRate: 53, games: 400 },
      { key: key(AS), colors: AS, winRate: 49, games: 900 },
    ])
  })

  it('reads a matchup from the side it is stored on', () => {
    const cell = inkPairMatrix(stats).cell(key(AS), key(AE))
    expect(cell).toMatchObject({ colorsA: AS, colorsB: AE, games: 200, winsA: 80, winRate: 40 })
  })

  it('flips wins and win rate when read from the other side', () => {
    const cell = inkPairMatrix(stats).cell(key(AE), key(AS))
    expect(cell).toMatchObject({ colorsA: AE, colorsB: AS, games: 200, winsA: 120, winRate: 60 })
  })

  it('keeps the first player\'s win rate on a mirror', () => {
    const cell = inkPairMatrix(stats).cell(key(AS), key(AS))
    expect(cell.games).toBe(100)
    expect(cell.firstPlayerWinRate).toBe(57)
  })

  // The feed holds a mirror once; side A of it is an arbitrary seat.
  it('reads a mirror as the feed stores it, not flipped onto itself', () => {
    const mirror = { colorsA: RS, colorsB: RS, games: 100, winsA: 60, winRate: 60, firstPlayerGames: 50, firstPlayerWinRate: 70 }
    const cell = inkPairMatrix({ colorPairs: stats.colorPairs, matchups: [mirror] }).cell(key(RS), key(RS))
    expect(cell).toMatchObject({ games: 100, winsA: 60, winRate: 60, firstPlayerWinRate: 70 })
  })

  // Side A went first in 120 of 200 and won 60% of those (72); it won 80 in
  // all, so 8 of the 80 games side B went first: B won 72 of 80 on the play.
  it('flips the first-player figures to the other side too', () => {
    const row = { colorsA: AS, colorsB: AE, games: 200, winsA: 80, winRate: 40, firstPlayerGames: 120, firstPlayerWinRate: 60 }
    const cell = inkPairMatrix({ colorPairs: stats.colorPairs, matchups: [row] }).cell(key(AE), key(AS))
    expect(cell.firstPlayerGames).toBe(80)
    expect(cell.firstPlayerWinRate).toBeCloseTo(90)
  })

  it('is null for two pairs that never met', () => {
    expect(inkPairMatrix(stats).cell(key(AE), key(RS))).toBeNull()
  })

  it('is empty for a response without pairs or matchups', () => {
    const { pairs, cell } = inkPairMatrix({})
    expect(pairs).toEqual([])
    expect(cell(key(AS), key(AE))).toBeNull()
  })
})

describe('inkPairList', () => {
  it('lists every two-ink pair, most played first, matchups or not', () => {
    expect(inkPairList(stats).map(cp => cp.colors)).toEqual([RS, AS, AE])
    expect(inkPairList({})).toEqual([])
  })

  it('leaves the response\'s own order alone', () => {
    inkPairList(stats)
    expect(stats.colorPairs[0].colors).toBe(AS)
  })
})

describe('matchupUnit', () => {
  const meta = queueId => ({ meta: { queueId, queues: { active: [{ id: 'core-bo1', gameMode: 'bo1' }, { id: 'core-bo3', gameMode: 'bo3' }] } } })

  it('counts matches in a best-of-three queue and games otherwise', () => {
    expect(matchupUnit(meta('core-bo3'))).toBe('matches')
    expect(matchupUnit(meta('core-bo1'))).toBe('games')
  })

  it('throws when the response\'s queue is not among the active queues', () => {
    expect(() => matchupUnit(meta('retired'))).toThrow()
  })
})
