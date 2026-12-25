import { describe, it, expect } from 'vitest'
import { inkPairMatrix, inkPairList, matchupUnit } from '../inkPairMatrix'

const AS = ['amber', 'steel']
const AE = ['amber', 'emerald']
const RS = ['ruby', 'sapphire']
const key = JSON.stringify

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
    expect(cell).toMatchObject({ colorsA: AS, colorsB: AE, games: 200, winsA: 80, winRate: 40, isReverse: false })
  })

  it('flips wins and win rate when read from the other side', () => {
    const cell = inkPairMatrix(stats).cell(key(AE), key(AS))
    expect(cell).toMatchObject({ colorsA: AE, colorsB: AS, games: 200, winsA: 120, winRate: 60, isReverse: true })
  })

  it('keeps the first player\'s win rate on a mirror', () => {
    const cell = inkPairMatrix(stats).cell(key(AS), key(AS))
    expect(cell.games).toBe(100)
    expect(cell.firstPlayerWinRate).toBe(57)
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
