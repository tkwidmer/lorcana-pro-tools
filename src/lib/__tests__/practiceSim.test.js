import { describe, it, expect } from 'vitest'
import { wilsonInterval, shrinkWR, runMonteCarlo, tournamentOutlook } from '../practiceSim'

describe('wilsonInterval', () => {
  it('returns the full [0,1] range for zero games', () => {
    expect(wilsonInterval(0, 0)).toEqual([0, 1])
  })

  it('returns a bounded interval that contains the observed win rate', () => {
    const [lo, hi] = wilsonInterval(60, 100)
    expect(lo).toBeLessThanOrEqual(0.6)
    expect(hi).toBeGreaterThanOrEqual(0.6)
    expect(lo).toBeGreaterThanOrEqual(0)
    expect(hi).toBeLessThanOrEqual(1)
  })

  it('narrows as the sample size grows', () => {
    const [lo1, hi1] = wilsonInterval(50, 100)
    const [lo2, hi2] = wilsonInterval(500, 1000)
    expect(hi2 - lo2).toBeLessThan(hi1 - lo1)
  })
})

describe('shrinkWR', () => {
  it('falls back to raw win rate when no public WR prior is given', () => {
    expect(shrinkWR(5, 10, null)).toBe(0.5)
    expect(shrinkWR(0, 0, null)).toBe(0.5)
  })

  it('shrinks a small sample toward the public win rate', () => {
    // 1 win in 1 game (100%) should shrink hard toward a 50% public prior.
    const shrunk = shrinkWR(1, 1, 50, 10)
    expect(shrunk).toBeLessThan(1)
    expect(shrunk).toBeGreaterThan(0.5)
  })

  it('barely shrinks a large sample', () => {
    const shrunk = shrinkWR(600, 1000, 50, 10)
    expect(shrunk).toBeCloseTo(0.6, 1)
  })
})

describe('runMonteCarlo', () => {
  it('returns null when there are no opponents with positive meta share', () => {
    expect(runMonteCarlo({ rows: [], rounds: 5, format: 'bo1', sims: 100 })).toBeNull()
  })

  it('produces a record distribution summing to the simulation count', () => {
    const rows = [{ normalizedMeta: 1, wrPlay: 1, wrDraw: 1 }]
    const result = runMonteCarlo({ rows, rounds: 3, format: 'bo1', sims: 50 })
    const total = result.recordCounts.reduce((s, c) => s + c, 0)
    expect(total).toBe(50)
  })

  it('always wins every round when facing a guaranteed-loss opponent', () => {
    const rows = [{ normalizedMeta: 1, wrPlay: 1, wrDraw: 1 }]
    const result = runMonteCarlo({ rows, rounds: 3, format: 'bo3', sims: 20 })
    expect(result.recordCounts[3]).toBe(20)
    expect(result.expectedMatchWR).toBeCloseTo(100, 5)
  })

  it('always loses every round when facing a guaranteed-win opponent', () => {
    const rows = [{ normalizedMeta: 1, wrPlay: 0, wrDraw: 0 }]
    const result = runMonteCarlo({ rows, rounds: 3, format: 'bo1', sims: 20 })
    expect(result.recordCounts[0]).toBe(20)
    expect(result.expectedMatchWR).toBeCloseTo(0, 5)
  })
})

describe('tournamentOutlook', () => {
  const row = (over = {}) => ({
    colors: ['amber', 'steel'], normalizedMeta: 1, wrPlay: 1, wrDraw: 1, effectiveWR: 100, ceilingWR: 100,
    personal: { games: 5 }, ...over,
  })
  const opts = { rounds: 4, format: 'bo1', sims: 30 }

  it('is null without rows or without a row that has meta share', () => {
    expect(tournamentOutlook([], opts)).toBeNull()
    expect(tournamentOutlook([row({ normalizedMeta: 0 })], opts)).toBeNull()
  })

  it('reports a certain winner as undefeated in every simulation', () => {
    const out = tournamentOutlook([row()], opts)
    expect(out.sims).toBe(30)
    expect(out.expectedWR).toBeCloseTo(100)
    expect(out.recordProbs).toEqual([
      { w: 0, l: 4, prob: 0 }, { w: 1, l: 3, prob: 0 }, { w: 2, l: 2, prob: 0 }, { w: 3, l: 1, prob: 0 }, { w: 4, l: 0, prob: 1 },
    ])
    expect([out.cut51, out.cut62, out.xMinus0]).toEqual([100, 100, 100])
    expect(out.maxLiftPP).toBe(out.upliftedWR - out.expectedWR)
  })

  it('reports a certain loser at 0 with no cut chance', () => {
    const out = tournamentOutlook([row({ wrPlay: 0, wrDraw: 0, effectiveWR: 0, ceilingWR: 0 })], opts)
    expect(out.recordProbs[0].prob).toBe(1)
    expect([out.cut51, out.cut62, out.xMinus0]).toEqual([0, 0, 0])
  })

  it('counts X-1 and X-2 or better from the top of the distribution', () => {
    const out = tournamentOutlook([row({ wrPlay: 0.5, wrDraw: 0.5 })], { rounds: 3, format: 'bo3', sims: 400 })
    const p = out.recordProbs.map((r) => r.prob)
    expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(1)
    expect(out.xMinus0).toBeCloseTo(p[3] * 100)
    expect(out.cut51).toBeCloseTo((p[2] + p[3]) * 100)
    expect(out.cut62).toBeCloseTo((p[1] + p[2] + p[3]) * 100)
  })

  it('lifts every matchup to its ceiling for the uplifted rate, capped at 99%', () => {
    const out = tournamentOutlook([row({ wrPlay: 0, wrDraw: 0, effectiveWR: 0, ceilingWR: 100 })], { ...opts, sims: 2000 })
    expect(out.expectedWR).toBe(0)
    expect(out.upliftedWR).toBeGreaterThan(95)
    expect(out.upliftedWR).toBeLessThan(100)
    expect(out.maxLiftPP).toBe(out.upliftedWR)
  })

  it('splits the meta into covered matchups and blind spots', () => {
    const out = tournamentOutlook([
      row({ colors: ['a'], normalizedMeta: 0.5 }),
      row({ colors: ['b'], normalizedMeta: 0.3, personal: { games: 4 } }),
      row({ colors: ['c'], normalizedMeta: 0.18, personal: undefined }),
      row({ colors: ['d'], normalizedMeta: 0.02, personal: undefined }),
    ], opts)
    expect(out.coveredMeta).toBeCloseTo(50)
    expect(out.blindMeta).toBeCloseTo(48)
    expect(out.blindMatchups.map((r) => r.colors[0])).toEqual(['b', 'c'])
  })

  it('lists at most five blind spots, biggest first', () => {
    const rows = [0.1, 0.2, 0.15, 0.05, 0.3, 0.2].map((share, i) => row({ colors: [`p${i}`], normalizedMeta: share, personal: undefined }))
    const out = tournamentOutlook(rows, opts)
    expect(out.blindMatchups.map((r) => r.normalizedMeta)).toEqual([0.3, 0.2, 0.2, 0.15, 0.1])
  })
})
