import { describe, it, expect } from 'vitest'
import { flipMatchup, matchupGrid, matchupCellColor } from '../matchupGrid'

const AS = ['amber', 'steel'], RS = ['ruby', 'sapphire'], EA = ['amethyst', 'emerald']
const matchup = (colorsA, colorsB, over = {}) => ({
  colorsA, colorsB, games: 10, winsA: 6, gamesFirst: 4, winsFirst: 3, gamesSecond: 6, winsSecond: 3,
  winRate: 60, winRateFirst: 75, winRateSecond: 50, ...over,
})

describe('flipMatchup', () => {
  it('swaps the decks, turns wins into losses and first into second', () => {
    expect(flipMatchup(matchup(AS, RS))).toEqual({
      colorsA: RS, colorsB: AS, games: 10, winsA: 4,
      gamesFirst: 6, winsFirst: 3, gamesSecond: 4, winsSecond: 1,
      winRate: 60, winRateFirst: 50, winRateSecond: 25,
    })
  })

  it('leaves a side with no games without a rate', () => {
    const flipped = flipMatchup(matchup(AS, RS, { gamesFirst: 0, winsFirst: 0, gamesSecond: 10, winsSecond: 6 }))
    expect(flipped).toMatchObject({ gamesFirst: 10, winsFirst: 4, winRateFirst: 40, gamesSecond: 0, winRateSecond: null })
  })

  it('is its own inverse on the counts', () => {
    const m = matchup(AS, RS)
    expect(flipMatchup(flipMatchup(m))).toMatchObject({ colorsA: AS, colorsB: RS, winsA: 6, gamesFirst: 4, winsFirst: 3, gamesSecond: 6, winsSecond: 3 })
  })
})

describe('matchupGrid', () => {
  const matchups = [
    matchup(AS, RS, { games: 4, winsA: 1 }),
    matchup(AS, EA, { games: 10, winsA: 7 }),
    matchup(RS, EA, { games: 20, winsA: 10 }),
  ]
  const grid = matchupGrid(matchups)

  it('totals my decks as rows, most games first', () => {
    expect(grid.rows).toEqual([{ colors: RS, wins: 10, games: 20 }, { colors: AS, wins: 8, games: 14 }])
  })

  it('totals opposing decks as columns from their side', () => {
    expect(grid.columns).toEqual([{ colors: EA, wins: 13, games: 30 }, { colors: RS, wins: 3, games: 4 }])
  })

  it('returns the recorded matchup for a row and column', () => {
    expect(grid.cell(AS, EA)).toBe(matchups[1])
  })

  it('flips the reverse pairing when only that was recorded', () => {
    const only = matchupGrid([matchup(AS, RS)])
    expect(only.cell(RS, AS)).toMatchObject({ colorsA: RS, colorsB: AS, winsA: 4 })
  })

  it('reads a mirror as recorded, never flipped', () => {
    const mirror = matchup(AS, AS, { games: 5, winsA: 4 })
    expect(matchupGrid([mirror]).cell(AS, AS)).toBe(mirror)
  })

  it('is undefined for a pairing never played', () => {
    expect(grid.cell(RS, RS)).toBeUndefined()
  })

  it('is empty for no matchups', () => {
    expect(matchupGrid([])).toMatchObject({ rows: [], columns: [] })
  })
})

describe('matchupCellColor', () => {
  it('steps from red through gray to green', () => {
    expect([39, 40, 45, 49, 50.9, 51, 55, 60].map(matchupCellColor)).toEqual([
      'bg-red-300', 'bg-red-200', 'bg-red-100', 'bg-gray-50', 'bg-gray-50', 'bg-green-100', 'bg-green-200', 'bg-green-300',
    ])
  })

  it('accepts the rounded string the cell displays', () => {
    expect(matchupCellColor('60')).toBe('bg-green-300')
    expect(matchupCellColor('0')).toBe('bg-red-300')
  })
})
