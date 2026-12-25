import { describe, it, expect } from 'vitest'
import {
  TURN_COLS, gameDraws, groupCardEntries, groupCombos, comboKey,
  simulateTargetedOdds, groupOdds, comboOdds, comboTurnLabel,
} from '../targetedOdds'
import { jointDrawOddsN } from '../drawOddsMath'
import { buildMCDeck, buildMCJointDeckN, mcSim, mcSimMulliganRange, mcJointSimN, mcJointSimMulliganRange } from '../monteCarloSim'

const cards = [{ name: 'A', count: 4 }, { name: 'B', count: 3 }, { name: 'C', count: 2 }, { name: 'F', count: 51 }]
const group = (id, cardNames, extra = {}) => ({ id, name: `Group ${id}`, cardNames, keepInMulligan: false, targetTurn: null, need: 1, ...extra })
const settings = { deckSize: 60, maxMulligan: 2, goingFirst: true, additionalDraws: 0 }
const run = (groups, scrySources = []) => simulateTargetedOdds({ ...settings, cards, groups, scrySources })

describe('gameDraws', () => {
  it('skips the turn-1 draw going first and adds bonus draws', () => {
    expect([1, 2, 5].map(T => gameDraws(T, true, 0))).toEqual([0, 1, 4])
    expect([1, 2, 5].map(T => gameDraws(T, false, 0))).toEqual([1, 2, 5])
    expect(gameDraws(3, true, 2)).toBe(4)
    expect(gameDraws(0, true, 0)).toBe(0)
  })
})

describe('groupCardEntries', () => {
  it('totals the copies of the cards still in the deck list and flags the rest', () => {
    expect(groupCardEntries(group(1, ['A', 'Gone', 'C']), cards)).toEqual({
      entries: [
        { name: 'A', count: 4, missing: false },
        { name: 'Gone', count: 0, missing: true },
        { name: 'C', count: 2, missing: false },
      ],
      hasMissing: true,
      kTotal: 6,
    })
    expect(groupCardEntries(group(1, []), cards)).toEqual({ entries: [], hasMissing: false, kTotal: 0 })
  })
})

describe('groupCombos / comboKey', () => {
  const [g1, g2, g3, g4] = [1, 2, 3, 4].map(id => group(id, ['A']))

  it('has no combo under two groups and one pair for two', () => {
    expect(groupCombos([])).toEqual([])
    expect(groupCombos([g1])).toEqual([])
    expect(groupCombos([g1, g2]).map(comboKey)).toEqual(['1-2'])
  })

  it('puts the full set first, then every pair, from three groups up', () => {
    expect(groupCombos([g1, g2, g3]).map(comboKey)).toEqual(['1-2-3', '1-2', '1-3', '2-3'])
    expect(groupCombos([g1, g2, g3, g4]).map(comboKey)).toEqual(['1-2-3-4', '1-2', '1-3', '1-4', '2-3', '2-4', '3-4'])
  })
})

describe('simulateTargetedOdds', () => {
  it('is empty without a deck', () => {
    expect(simulateTargetedOdds({ ...settings, cards: [], groups: [group(1, ['A'])], scrySources: [] })).toEqual({})
  })

  it('skips a group with no cards and any combo holding one', () => {
    expect(Object.keys(run([group(1, []), group(2, ['A'])]))).toEqual(['2'])
  })

  it('gives a group without a target turn its opening and per-turn odds, with no mulligan', () => {
    const scry = [{ name: 'C', lookAt: 3, keep: 1, cost: 1 }]
    const result = run([group(1, ['A'], { need: 2 })], scry)[1]
    const deck = { ...buildMCDeck(60, cards, ['A'], false, scry), N: 60, M: 0, need: 2, goingFirst: true, additionalDraws: 0 }
    expect(result.opening).toBe(mcSim({ ...deck, targetTurn: 0 }))
    expect(result.turns).toEqual(TURN_COLS.map(T => mcSim({ ...deck, targetTurn: T })))
    expect(result.mulliganRange).toBeUndefined()
  })

  it('gives a group with a target turn its mulligan range up to the max mulligan', () => {
    const result = run([group(1, ['A', 'B'], { targetTurn: 4, keepInMulligan: true })])[1]
    const deck = buildMCDeck(60, cards, ['A', 'B'], true, [])
    expect(result).toEqual({
      mulliganRange: mcSimMulliganRange({ ...deck, N: 60, maxM: 2, targetTurn: 4, need: 1, goingFirst: true, additionalDraws: 0 }),
    })
    expect(result.mulliganRange.map(r => r.m)).toEqual([0, 1, 2])
  })

  it('simulates a mulligan range for a combo whose groups all have a target turn', () => {
    const groups = [group(1, ['A'], { targetTurn: 3 }), group(2, ['B'], { targetTurn: 5, need: 2 })]
    const result = run(groups)
    expect(Object.keys(result).sort()).toEqual(['1', '1-2', '2'])
    expect(result['1-2']).toEqual(mcJointSimMulliganRange({
      ...buildMCJointDeckN(60, cards, groups, []), N: 60, maxM: 2, targetTurns: [3, 5], needs: [1, 2], goingFirst: true, additionalDraws: 0,
    }))
  })

  it('simulates a no-mulligan overview for a combo missing a target turn', () => {
    const groups = [group(1, ['A'], { targetTurn: 3 }), group(2, ['B'])]
    const result = run(groups)
    expect(Object.keys(result).sort()).toEqual(['1', '1-2:overview', '2'])
    const deck = { ...buildMCJointDeckN(60, cards, groups, []), N: 60, M: 0, needs: [1, 1], goingFirst: true, additionalDraws: 0, iters: 8000 }
    expect(result['1-2:overview'].opening).toBe(mcJointSimN({ ...deck, targetTurns: [0, 0] }))
    expect(result['1-2:overview'].turns[3]).toBe(mcJointSimN({ ...deck, targetTurns: [4, 4] }))
    expect(result['1-2:overview'].turns).toHaveLength(TURN_COLS.length)
  })

  it('covers the full set and every pair with three groups, each as a range or an overview', () => {
    const groups = [group(1, ['A'], { targetTurn: 3 }), group(2, ['B'], { targetTurn: 4 }), group(3, ['C'])]
    expect(Object.keys(run(groups)).sort()).toEqual(['1', '1-2', '1-2-3:overview', '1-3:overview', '2', '2-3:overview', '3'])
    const allSet = groups.map(g => ({ ...g, targetTurn: 4 }))
    expect(Object.keys(run(allSet)).sort()).toEqual(['1', '1-2', '1-2-3', '1-3', '2', '2-3', '3'])
  })
})

describe('groupOdds', () => {
  it('reads the mulligan range for a group with a target turn', () => {
    const range = [{ m: 0, p: 0.4 }]
    expect(groupOdds(group(1, ['A'], { targetTurn: 3 }), { 1: { mulliganRange: range } })).toEqual({ mulliganRange: range, opening: 0, turns: [] })
    expect(groupOdds(group(1, ['A'], { targetTurn: 3 }), {}).mulliganRange).toBeNull()
  })

  it('reads the per-turn odds otherwise, zero until simulated', () => {
    expect(groupOdds(group(1, ['A']), { 1: { opening: 0.3, turns: [0.4] } })).toEqual({ mulliganRange: null, opening: 0.3, turns: [0.4] })
    expect(groupOdds(group(1, ['A']), {})).toEqual({ mulliganRange: null, opening: 0, turns: [0, 0, 0, 0, 0, 0] })
  })
})

describe('comboOdds', () => {
  const draw = { deckSize: 60, goingFirst: false, additionalDraws: 1 }

  it('uses the simulated overview when there is one', () => {
    const combo = [group(1, ['A']), group(2, ['B'])]
    const overview = { opening: 0.1, turns: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7] }
    expect(comboOdds(combo, cards, { '1-2:overview': overview }, draw)).toEqual({ mulliganRange: null, ...overview })
  })

  it('uses the mulligan range once every group has a target turn', () => {
    const combo = [group(1, ['A'], { targetTurn: 3 }), group(2, ['B'], { targetTurn: 3 })]
    const range = [{ m: 0, p: 0.2 }]
    expect(comboOdds(combo, cards, { '1-2': range }, draw).mulliganRange).toBe(range)
    expect(comboOdds(combo, cards, {}, draw).mulliganRange).toBeNull()
  })

  it('falls back to the closed form, counting only copies still in the deck list', () => {
    const combo = [group(1, ['A', 'Gone']), group(2, [])]
    const odds = comboOdds(combo, cards, {}, draw)
    expect(odds.mulliganRange).toBeNull()
    expect(odds.opening).toBe(jointDrawOddsN(60, [4, 0], 0, 0))
    expect(odds.turns).toEqual(TURN_COLS.map(T => jointDrawOddsN(60, [4, 0], 0, T + 1)))
    const full = comboOdds([group(1, ['A']), group(2, ['B'])], cards, {}, draw)
    expect(full.opening).toBe(jointDrawOddsN(60, [4, 3], 0, 0))
    expect(full.turns[5]).toBeGreaterThan(full.opening)
  })
})

describe('comboTurnLabel', () => {
  it('is null until every group has a target turn', () => {
    expect(comboTurnLabel([group(1, ['A'], { targetTurn: 3 }), group(2, ['B'])])).toBeNull()
  })

  it('names one turn when they agree and each group otherwise', () => {
    expect(comboTurnLabel([group(1, ['A'], { targetTurn: 3 }), group(2, ['B'], { targetTurn: 3 })])).toBe('By Turn 3')
    expect(comboTurnLabel([group(1, ['A'], { targetTurn: 3 }), group(2, ['B'], { targetTurn: 5 })])).toBe('Group 1 by T3 · Group 2 by T5')
  })
})
