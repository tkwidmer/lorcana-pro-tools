import { describe, it, expect } from 'vitest'
import { questPressureSim, SIM_TURNS } from '../questPressureSim'

describe('questPressureSim', () => {
  it('returns a zeroed/never-win shape for an empty deck', () => {
    const result = questPressureSim([], false, 0, 100)
    expect(result.avgLore).toEqual(new Array(SIM_TURNS).fill(0))
    expect(result.neverWinRate).toBe(1)
    expect(result.estWinTurn).toBeNull()
    expect(result.medianWinTurn).toBeNull()
  })

  it('accumulates lore over turns for a deck of cheap questing characters', () => {
    const deckCards = Array.from({ length: 60 }, () => ({
      type: 'Character', cost: 1, lore: 1, inkwell: true,
    }))
    const result = questPressureSim(deckCards, false, 0, 100)
    expect(result.avgLore).toHaveLength(SIM_TURNS)
    // Lore should be non-decreasing turn over turn.
    for (let i = 1; i < result.avgLore.length; i++) {
      expect(result.avgLore[i]).toBeGreaterThanOrEqual(result.avgLore[i - 1])
    }
    expect(result.avgLore[SIM_TURNS - 1]).toBeGreaterThan(0)
  })
})

describe('questPressureSim results', () => {
  const deck = Array.from({ length: 60 }, (_, i) => ({
    cost: 1 + i % 5, lore: i % 3, type: i % 4 ? 'Character' : 'Action', inkwell: i % 5 !== 0,
  }))

  it('returns the numbers recorded before the shuffle step was shared', () => {
    const q = questPressureSim(deck, true, 0, 1000)
    expect(q.avgLore[3]).toBe(2.933)
    expect(q.estWinTurn).toBe(8)
    expect(q.medianWinTurn).toBe(8)
    expect(q.neverWinRate).toBe(0.005)
    expect(q.loreBands[7]).toEqual({ p10: 15, p50: 25, p90: 35 })
    expect(q.winTurnCdf[7]).toBe(0.751)
  })

  it('the win-turn CDF is non-decreasing and its steps are the PMF', () => {
    const q = questPressureSim(deck, false, 1, 500)
    for (let t = 1; t < SIM_TURNS; t++) expect(q.winTurnCdf[t]).toBeGreaterThanOrEqual(q.winTurnCdf[t - 1])
    expect(q.winTurnPmf.reduce((s, p) => s + p, 0)).toBeCloseTo(q.winTurnCdf[SIM_TURNS - 1])
    expect(q.winTurnCdf[SIM_TURNS - 1] + q.neverWinRate).toBeCloseTo(1)
  })

  it('never quests with a deck of actions', () => {
    const q = questPressureSim(Array.from({ length: 60 }, () => ({ cost: 1, lore: 2, type: 'Action', inkwell: true })), true, 0, 100)
    expect(q.avgLore.every(v => v === 0)).toBe(true)
    expect(q.neverWinRate).toBe(1)
  })

  // Pins what the simulation does today: the board quests before last turn's cards join it,
  // so a turn-1 play first quests on turn 3, a turn later than the "quests from turn K+1"
  // rule in the sim's header describes.
  it('a turn-1 play first adds lore on turn 3', () => {
    const q = questPressureSim(Array.from({ length: 60 }, () => ({ cost: 1, lore: 1, type: 'Character', inkwell: true })), true, 0, 50)
    expect(q.avgLore.slice(0, 4)).toEqual([0, 0, 1, 4])
  })
})
