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

  // The seeded run's numbers. Each is the value the sim gave one turn later while it counted
  // a card's first quest a turn late (avgLore[3] was 2.933, both win turns 8).
  it('returns the recorded numbers for a seeded run', () => {
    const q = questPressureSim(deck, true, 0, 1000)
    expect(q.avgLore[3]).toBe(6.304)
    expect(q.estWinTurn).toBe(7)
    expect(q.medianWinTurn).toBe(7)
    expect(q.neverWinRate).toBe(0.003)
    expect(q.loreBands[7]).toEqual({ p10: 20, p50: 32, p90: 44 })
    expect(q.winTurnCdf[7]).toBe(0.91)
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

  // Comprehensive Rules 1.7.5 / 5.1.1.12: a character is dry, and can quest, from the start
  // of its player's next turn. Turn 1 plays one 1-drop, turn 2 two, turn 3 three.
  it('a turn-1 play first adds lore on turn 2', () => {
    const q = questPressureSim(Array.from({ length: 60 }, () => ({ cost: 1, lore: 1, type: 'Character', inkwell: true })), true, 0, 50)
    expect(q.avgLore.slice(0, 4)).toEqual([0, 1, 4, 10])
  })
})
