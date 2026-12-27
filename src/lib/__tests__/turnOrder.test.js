import { describe, it, expect } from 'vitest'
import { turnOrderSplit, otherSide, addSplits, mirrorSplit, splitRates } from '../turnOrder'

// Side A: 100 games, 55 wins; went first in 60 and won 40 of them.
const row = { games: 100, wins: 55, firstPlayerGames: 60, firstPlayerWins: 40 }

describe('turnOrderSplit', () => {
  it('takes the games on the draw as what the first-player games leave', () => {
    expect(turnOrderSplit(row)).toEqual({ play: { games: 60, wins: 40 }, draw: { games: 40, wins: 15 } })
  })

  it('is null for a row without first-player counts', () => {
    expect(turnOrderSplit({ games: 100, wins: 55 })).toBeNull()
    expect(turnOrderSplit({ games: 100, wins: 55, firstPlayerGames: 60 })).toBeNull()
  })
})

describe('otherSide', () => {
  it('puts the other deck on the play where this one was on the draw, with the wins this one missed', () => {
    expect(otherSide(turnOrderSplit(row))).toEqual({ play: { games: 40, wins: 25 }, draw: { games: 60, wins: 20 } })
  })

  it('keeps a null split null', () => {
    expect(otherSide(null)).toBeNull()
  })
})

describe('addSplits', () => {
  it('sums both sides, and a null split adds nothing', () => {
    const split = turnOrderSplit(row)
    expect(addSplits(split, split)).toEqual({ play: { games: 120, wins: 80 }, draw: { games: 80, wins: 30 } })
    expect(addSplits(undefined, split)).toEqual(split)
    expect(addSplits(split, null)).toEqual(split)
  })
})

describe('mirrorSplit', () => {
  it('counts both seats: every game has a copy on the play and one on the draw', () => {
    expect(mirrorSplit(turnOrderSplit(row))).toEqual({ play: { games: 100, wins: 65 }, draw: { games: 100, wins: 35 } })
    expect(mirrorSplit(null)).toBeNull()
  })
})

describe('splitRates', () => {
  it('gives each side its games and win rate', () => {
    const { play, draw } = splitRates(turnOrderSplit(row))
    expect(play.games).toBe(60)
    expect(play.winRate).toBeCloseTo(66.67)
    expect(draw).toEqual({ games: 40, winRate: 37.5 })
  })

  it('has no rate for a side without games, or for a null split', () => {
    const empty = { play: { games: 0, winRate: null }, draw: { games: 0, winRate: null } }
    expect(splitRates(null)).toEqual(empty)
    expect(splitRates(turnOrderSplit({ games: 10, wins: 4, firstPlayerGames: 10, firstPlayerWins: 4 })).draw).toEqual({ games: 0, winRate: null })
  })
})
