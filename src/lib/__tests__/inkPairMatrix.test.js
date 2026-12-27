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
    { colorsA: AS, colorsB: AE, games: 200, winsA: 80, winRate: 40, firstPlayerGames: 120, firstPlayerWinRate: 55 },
    { colorsA: AS, colorsB: AS, games: 100, winsA: 50, winRate: 50, firstPlayerGames: 50, firstPlayerWinRate: 60 },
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
    expect(cell.firstPlayerWinRate).toBe(60)
  })

  // Amber/Steel went first in 120 of the 200 and won 55% of them: 66 wins,
  // which leaves 14 wins in its 80 games on the draw.
  it('splits a matchup by turn order for the side it is stored on', () => {
    const cell = inkPairMatrix(stats).cell(key(AS), key(AE))
    expect(cell.play.games).toBe(120)
    expect(cell.play.winRate).toBeCloseTo(55)
    expect(cell.draw.games).toBe(80)
    expect(cell.draw.winRate).toBeCloseTo(17.5)
  })

  it('swaps the sides and the wins when read from the other deck', () => {
    const cell = inkPairMatrix(stats).cell(key(AE), key(AS))
    expect(cell.play.games).toBe(80)
    expect(cell.play.winRate).toBeCloseTo(82.5)
    expect(cell.draw.games).toBe(120)
    expect(cell.draw.winRate).toBeCloseTo(45)
  })

  // Seat A won 30 of its 50 on the play and 20 of its 50 on the draw, so the
  // player on the play won 30 + 30 of the 100.
  it('counts both seats of a mirror', () => {
    const cell = inkPairMatrix(stats).cell(key(AS), key(AS))
    expect(cell.isReverse).toBe(false)
    expect(cell.play.games).toBe(100)
    expect(cell.play.winRate).toBeCloseTo(60)
    expect(cell.draw.winRate).toBeCloseTo(40)
  })

  it('has no play or draw rate for a matchup without first-player games', () => {
    const cell = inkPairMatrix(stats).cell(key(['amber']), key(AE))
    expect(cell.play).toEqual({ games: 0, winRate: null })
    expect(cell.draw).toEqual({ games: 0, winRate: null })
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

  // Amber/Steel: 66 of 120 against Amber/Emerald plus 60 of 100 in the mirror
  // on the play; 14 of 80 plus 40 of 100 on the draw.
  it('sums each pair\'s matchups by turn order', () => {
    const [rs, as, ae] = inkPairList(stats)
    expect(as.play.games).toBe(220)
    expect(as.play.winRate).toBeCloseTo((126 / 220) * 100)
    expect(as.draw.games).toBe(180)
    expect(as.draw.winRate).toBeCloseTo(30)
    expect(ae.play.games).toBe(80)
    expect(ae.play.winRate).toBeCloseTo(82.5)
    expect(rs.play).toEqual({ games: 0, winRate: null })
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
