import { describe, it, expect } from 'vitest'
import { winRateTone, deltaTone, formatDelta, shortWeekLabel, winRatesDescription } from '../winrateMatrixView'

describe('winRateTone', () => {
  it('is green from 51, red to 49 and gray between', () => {
    expect(winRateTone(51)).toBe('text-emerald-600')
    expect(winRateTone(64.2)).toBe('text-emerald-600')
    expect(winRateTone(49)).toBe('text-red-500')
    expect(winRateTone(12)).toBe('text-red-500')
    expect(winRateTone(50.9)).toBe('text-gray-600')
    expect(winRateTone(49.1)).toBe('text-gray-600')
  })
})

describe('deltaTone', () => {
  it('follows the sign', () => {
    expect(deltaTone(0.01)).toBe('text-emerald-600')
    expect(deltaTone(-0.01)).toBe('text-red-500')
    expect(deltaTone(0)).toBe('text-gray-500')
  })
})

describe('formatDelta', () => {
  it('rounds to one decimal and puts a plus on a gain', () => {
    expect(formatDelta(1.25, '%')).toBe('+1.3%')
    expect(formatDelta(-0.44, ' pts of meta')).toBe('-0.4 pts of meta')
    expect(formatDelta(0, '%')).toBe('0.0%')
  })

  it('shows a loss that rounds to zero as -0.0', () => {
    expect(formatDelta(-0.04, '%')).toBe('-0.0%')
  })
})

describe('shortWeekLabel', () => {
  it('drops the year from the end of a week label', () => {
    expect(shortWeekLabel('Sep 13 - 19, 2026')).toBe('Sep 13 - 19')
    expect(shortWeekLabel('Nov 29 - Dec 5, 2026')).toBe('Nov 29 - Dec 5')
    expect(shortWeekLabel('Dec 27, 2026 - Jan 2, 2027')).toBe('Dec 27, 2026 - Jan 2')
    expect(shortWeekLabel('This week')).toBe('This week')
  })
})

describe('winRatesDescription', () => {
  it('explains the archetype matrix with its two floors, in the queue\'s unit', () => {
    expect(winRatesDescription('matrix', 'archetypes', 'matches')).toBe(
      'Win rate of each archetype with at least 1% of the meta (row) against every other (column) in the selected period. Mirror cells show the win rate of the player going first. Pairings under 30 matches are left blank.',
    )
  })

  it('explains the ink-pair matrix without floors', () => {
    expect(winRatesDescription('matrix', 'colors', 'games')).toBe(
      'Win rate of each ink pair (row) against every other (column) in the selected period. Mirror cells show the win rate of the player going first.',
    )
  })

  it('explains a play or draw matrix, with the floor on that side\'s games', () => {
    expect(winRatesDescription('matrix', 'archetypes', 'games', 'play')).toBe(
      'Win rate of each archetype with at least 1% of the meta (row) against every other (column) in the games it was on the play, in the selected period. Pairings under 30 such games are left blank.',
    )
    expect(winRatesDescription('matrix', 'colors', 'games', 'draw')).toBe(
      'Win rate of each ink pair (row) against every other (column) in the games it was on the draw, in the selected period.',
    )
  })

  it('says what on the play means in a best-of-three queue', () => {
    expect(winRatesDescription('matrix', 'colors', 'matches', 'draw')).toBe(
      'Win rate of each ink pair (row) against every other (column) in the matches it was on the draw, in the selected period. A match counts as on the draw for the player who did not start game 1.',
    )
  })

  it('explains the lists, and that an archetype opens its matchups', () => {
    expect(winRatesDescription('list', 'archetypes', 'games')).toBe(
      'Every archetype in the selected period, with its win rate, its win rate on the play and on the draw, % of the meta and games, most played first. Play and draw rates count its games against other named archetypes only. Click an archetype to see its win rate against each other archetype.',
    )
    expect(winRatesDescription('list', 'colors', 'games')).toBe(
      'Every ink pair in the selected period, with its win rate, its win rate on the play and on the draw, % of the meta and games, most played first.',
    )
  })
})
