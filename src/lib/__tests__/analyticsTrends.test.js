import { describe, it, expect } from 'vitest'
import {
  turnDistribution, rollingWinRate, mmrSeries, inkwellSeries,
  paddedRange, niceGridLines, wholeGridLines, labelIndexes, linePath,
} from '../analyticsTrends'

const game = (playedAt, won, over = {}) => ({ playedAt, myPlayerNum: 1, winner: won ? 1 : 2, turnCount: 8, ...over })

describe('turnDistribution', () => {
  it('counts wins and losses per turn count, shortest first', () => {
    const games = [game(1, true, { turnCount: 9 }), game(2, false, { turnCount: 7 }), game(3, true, { turnCount: 9 }), game(4, false, { turnCount: 9, winner: '2' })]
    expect(turnDistribution(games)).toEqual({
      turns: [{ turn: 7, wins: 0, losses: 1 }, { turn: 9, wins: 2, losses: 1 }],
      maxGames: 3,
    })
  })

  it('leaves out games with no known side or no turns', () => {
    const games = [game(1, true, { myPlayerNum: null }), game(2, true, { turnCount: 0 }), game(3, true, { turnCount: undefined })]
    expect(turnDistribution(games).turns).toEqual([])
  })
})

describe('rollingWinRate', () => {
  it('orders games by time and averages the window ending at each game', () => {
    const games = [game(3, false), game(1, true), game(2, true), game(4, false)]
    const { sorted, won, rates } = rollingWinRate(games, 2)
    expect(sorted.map(g => g.playedAt)).toEqual([1, 2, 3, 4])
    expect(won).toEqual([true, true, false, false])
    expect(rates).toEqual([1, 1, 0.5, 0])
    expect(games[0].playedAt).toBe(3)
  })

  it('uses a shorter window until enough games exist, ten by default', () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i, i >= 2))
    const { rates } = rollingWinRate(games)
    expect(rates[0]).toBe(0)
    expect(rates[3]).toBe(0.5)
    expect(rates[9]).toBe(0.8)
    expect(rates[11]).toBe(1)
  })

  it('drops games with no side or no date, and reads a string winner', () => {
    const { sorted, won } = rollingWinRate([game(1, true, { winner: '1' }), game(null, true), game(2, true, { myPlayerNum: null })])
    expect(sorted).toHaveLength(1)
    expect(won).toEqual([true])
  })
})

describe('mmrSeries', () => {
  it('is null without a game carrying an MMR change and a date', () => {
    expect(mmrSeries([{ playedAt: 1 }, { mmr_delta: 5 }])).toBeNull()
  })

  it('starts at the rating before the earliest game and follows mmr_after', () => {
    const series = mmrSeries([
      { playedAt: 2, mmr_delta: -8, mmr_before: 1510, mmr_after: 1502 },
      { playedAt: 1, mmr_delta: 10, mmr_before: 1500, mmr_after: 1510 },
    ])
    expect(series).toMatchObject({ start: 1500, points: [1510, 1502], min: 1500, max: 1510 })
    expect(series.sorted.map(g => g.playedAt)).toEqual([1, 2])
  })

  it('derives the start from mmr_after minus the change, and a missing mmr_after from the changes so far', () => {
    const series = mmrSeries([
      { playedAt: 1, mmr_delta: 10, mmr_after: 1510 },
      { playedAt: 2, mmr_delta: -4 },
      { playedAt: 3, mmr_delta: 6 },
    ])
    expect(series).toMatchObject({ start: 1500, points: [1510, 1506, 1512], min: 1500, max: 1512 })
  })

  it('starts from 0 when the first game has neither rating', () => {
    expect(mmrSeries([{ playedAt: 1, mmr_delta: 7 }])).toMatchObject({ start: 0, points: [7], min: 0, max: 7 })
  })
})

describe('inkwellSeries', () => {
  it('totals my inks across turns beside each game\'s turn count', () => {
    const turns = [{ owner: 1, inked: 1 }, { owner: 2, inked: 1 }, { owner: 1, inked: 2 }, { owner: 1 }]
    const series = inkwellSeries([game(2, true, { turnCount: 6 }), game(1, false, { turns, turnCount: 10 })])
    expect(series).toMatchObject({ inkTotals: [3, 0], turnTotals: [10, 6], avgInk: 1.5, avgTurns: 8 })
  })

  it('drops games with no side, date or turns', () => {
    expect(inkwellSeries([game(1, true, { turnCount: 0 }), game(null, true), game(2, true, { myPlayerNum: null })]).sorted).toEqual([])
  })
})

describe('paddedRange', () => {
  it('pads each side by a share of the range', () => {
    expect(paddedRange(1500, 1600, 0.1, 10)).toEqual({ min: 1490, max: 1610, span: 120 })
  })

  it('pads a flat series by the fixed amount', () => {
    expect(paddedRange(1500, 1500, 0.1, 10)).toEqual({ min: 1490, max: 1510, span: 20 })
    expect(paddedRange(0, 0, 0.15, 1)).toEqual({ min: -1, max: 1, span: 2 })
  })
})

describe('niceGridLines', () => {
  it('picks round steps that give at most about five lines', () => {
    expect(niceGridLines(1490, 1610)).toEqual([1500, 1550, 1600])
    expect(niceGridLines(1490, 1510)).toEqual([1490, 1495, 1500, 1505, 1510])
    expect(niceGridLines(0, 1000)).toEqual([0, 200, 400, 600, 800, 1000])
  })

  it('never steps by less than 1', () => {
    expect(niceGridLines(0.2, 2.2)).toEqual([1, 2])
  })
})

describe('wholeGridLines', () => {
  it('steps from 0 in whole numbers, about four lines', () => {
    expect(wholeGridLines(1)).toEqual([0, 1])
    expect(wholeGridLines(4)).toEqual([0, 1, 2, 3, 4])
    expect(wholeGridLines(13)).toEqual([0, 4, 8, 12])
  })
})

describe('labelIndexes', () => {
  it('gives first, middle and last', () => {
    expect(labelIndexes(0, 10)).toEqual([0, 5, 10])
    expect(labelIndexes(1, 10)).toEqual([1, 5, 10])
  })

  it('drops repeats in a short series', () => {
    expect(labelIndexes(0, 1)).toEqual([0, 1])
    expect(labelIndexes(1, 2)).toEqual([1, 2])
    expect(labelIndexes(1, 1)).toEqual([1])
  })
})

describe('linePath', () => {
  it('moves to the first point and draws lines to the rest, to one decimal', () => {
    expect(linePath([1, 2.26], i => 10 + i * 5.55, v => v * 10)).toBe('M 10.0 10.0 L 15.6 22.6')
  })

  it('is empty for no values', () => {
    expect(linePath([], i => i, v => v)).toBe('')
  })
})
