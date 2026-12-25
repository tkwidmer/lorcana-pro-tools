import { describe, it, expect } from 'vitest'
import { curveProbMC, uninkableRiskMC, deadDrawRiskMC } from '../consistencySim'

describe('curveProbMC', () => {
  it('is 100% for every turn when every card costs 0', () => {
    const N = 60
    const deckCosts = new Int32Array(N).fill(0)
    const result = curveProbMC(deckCosts, N, 0, false, 0, 200)
    expect(result).toHaveLength(8)
    for (const p of result) expect(p).toBe(1)
  })

  it('is 0% for every turn when no card is ever cheap enough', () => {
    const N = 60
    const deckCosts = new Int32Array(N).fill(99)
    const result = curveProbMC(deckCosts, N, 0, false, 0, 200)
    for (const p of result) expect(p).toBe(0)
  })
})

describe('uninkableRiskMC', () => {
  it('is 0 risk when every card is inkable', () => {
    const N = 60
    const deckInkable = new Uint8Array(N).fill(1)
    expect(uninkableRiskMC(deckInkable, N, 2, 200)).toBe(0)
  })

  it('is certain risk when no card is inkable and mulligan cannot fix it', () => {
    const N = 60
    const deckInkable = new Uint8Array(N).fill(0)
    expect(uninkableRiskMC(deckInkable, N, 0, 200)).toBe(1)
  })
})

describe('deadDrawRiskMC', () => {
  it('never misses when every card is at or below the cost threshold', () => {
    const N = 60
    const deckCosts = new Int32Array(N).fill(1)
    expect(deadDrawRiskMC(deckCosts, N, 3, 0, 200)).toBe(0)
  })

  it('always misses when no card meets the threshold and there is no mulligan', () => {
    const N = 60
    const deckCosts = new Int32Array(N).fill(99)
    expect(deadDrawRiskMC(deckCosts, N, 3, 0, 200)).toBe(1)
  })
})

describe('mulligan and determinism', () => {
  const costs = Int16Array.from({ length: 60 }, (_, i) => 2 + i % 7)
  const inkable = Uint8Array.from({ length: 60 }, (_, i) => (i % 3 ? 1 : 0))

  it('returns the numbers recorded before the shuffle steps were shared', () => {
    expect(curveProbMC(costs, 60, 3, true, 0, 2000)).toEqual([0, 0.8585, 0.994, 1, 1, 1, 1, 1])
    expect(uninkableRiskMC(inkable, 60, 2, 2000)).toBe(0.1255)
    expect(deadDrawRiskMC(Int16Array.from({ length: 60 }, (_, i) => 1 + i % 7), 60, 1, 2, 2000)).toBe(0.2235)
  })

  it('a mulligan lowers both brick risks', () => {
    expect(uninkableRiskMC(inkable, 60, 7, 4000)).toBeLessThan(uninkableRiskMC(inkable, 60, 0, 4000))
    expect(deadDrawRiskMC(costs, 60, 2, 7, 4000)).toBeLessThan(deadDrawRiskMC(costs, 60, 2, 0, 4000))
  })

  it('a mulligan and extra draws raise the chance of a play on curve', () => {
    const none = curveProbMC(costs, 60, 0, true, 0, 4000)
    const mull = curveProbMC(costs, 60, 7, true, 0, 4000)
    const draws = curveProbMC(costs, 60, 0, false, 2, 4000)
    expect(none[0]).toBe(0) // nothing costs 1
    expect(mull[1]).toBeGreaterThan(none[1])
    expect(draws[1]).toBeGreaterThan(none[1])
  })

  it('unknown costs (999) never count as playable', () => {
    expect(deadDrawRiskMC(new Int16Array(60).fill(999), 60, 3, 7, 200)).toBe(1)
  })
})
