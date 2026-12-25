import { describe, it, expect } from 'vitest'
import { archetypeTrendSeries } from '../metaTrend'

const profile = (id, colors, archetypeName, gamesPlayed, wins) => ({ id, colors, archetypeName, gamesPlayed, wins })
const princess = (games, wins, id = 'p1') => profile(id, ['amber', 'steel'], 'Princesses', games, wins)
const dogs = (games, wins) => profile('d1', ['amber', 'emerald'], 'Dogs', games, wins)
const week = (totalGames, profiles) => ({ activity: { totalGames }, profiles })

const P = 'amber/steel|Princesses'
const D = 'amber/emerald|Dogs'

describe('archetypeTrendSeries', () => {
  const weeks = [
    week(1000, [princess(200, 100)]),
    week(1000, [princess(300, 180), princess(100, 60, 'p2'), dogs(100, 40)]),
    week(500, [dogs(300, 180)]),
  ]

  it('tracks the latest week\'s most played archetypes, most played first', () => {
    const full = [...weeks, week(1000, [princess(100, 50), dogs(400, 200)])]
    const { metaShareSeries, winRateSeries } = archetypeTrendSeries(full)
    expect(metaShareSeries.map(s => s.key)).toEqual([D, P])
    expect(winRateSeries.map(s => s.key)).toEqual([D, P])
    expect(metaShareSeries.map(s => s.name)).toEqual(['Amber/Emerald Dogs', 'Amber/Steel Princesses'])
  })

  it('gives each week\'s share of decks, grouping variants, and 0 for a week without the archetype', () => {
    const { metaShareSeries } = archetypeTrendSeries(weeks)
    expect(metaShareSeries).toEqual([{ key: D, name: 'Amber/Emerald Dogs', values: [0, 5, 30] }])
  })

  it('carries the last known win rate over a missing week, and starts at 50 before the first', () => {
    const full = [...weeks, week(1000, [princess(100, 70), dogs(400, 200)])]
    const { winRateSeries } = archetypeTrendSeries(full)
    expect(winRateSeries.find(s => s.key === D).values).toEqual([50, 40, 60, 50])
    expect(winRateSeries.find(s => s.key === P).values).toEqual([50, 60, 60, 70])
  })

  it('tracks at most `limit` archetypes, three by default', () => {
    const many = week(1000, ['A', 'B', 'C', 'D'].map((n, i) => profile(n, ['ruby', 'steel'], n, 100 - i, 50)))
    expect(archetypeTrendSeries([many, many]).metaShareSeries.map(s => s.name)).toEqual(['Ruby/Steel A', 'Ruby/Steel B', 'Ruby/Steel C'])
    expect(archetypeTrendSeries([many, many], { limit: 1 }).winRateSeries).toHaveLength(1)
  })

  it('is null when the latest week has no named archetypes', () => {
    expect(archetypeTrendSeries([weeks[0], week(1000, [])])).toBeNull()
    expect(archetypeTrendSeries([weeks[0], week(1000, [profile('x', ['ruby', 'steel'], null, 900, 400)])])).toBeNull()
  })

  it('reads a week with no activity as a 0 share', () => {
    const { metaShareSeries } = archetypeTrendSeries([{ profiles: [dogs(10, 5)] }, week(100, [dogs(50, 25)])])
    expect(metaShareSeries[0].values).toEqual([0, 25])
  })
})
