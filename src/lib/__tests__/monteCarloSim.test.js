import { describe, it, expect } from 'vitest'
import {
  buildMCDeck,
  buildMCJointDeckN,
  mcSim,
  mcSimMulliganRange,
  mcJointSimN,
  mcJointSimMulliganRange,
} from '../monteCarloSim'

describe('buildMCDeck + mcSim', () => {
  it('finds the target with certainty when every card in the deck is a target', () => {
    const cards = [{ name: 'Elsa', count: 60 }]
    const deck = buildMCDeck(60, cards, ['Elsa'], false, [])
    const p = mcSim({ ...deck, N: 60, M: 0, targetTurn: 0, need: 1 })
    expect(p).toBe(1)
  })

  it('never finds the target when no card in the deck is a target', () => {
    const cards = [{ name: 'Elsa', count: 60 }]
    const deck = buildMCDeck(60, cards, ['Mickey'], false, [])
    const p = mcSim({ ...deck, N: 60, M: 0, targetTurn: 0, need: 1 })
    expect(p).toBe(0)
  })

  it('is deterministic — identical inputs produce identical output across repeated calls', () => {
    const cards = [
      { name: 'Grandmother Willow', count: 4 },
      { name: 'Hamm', count: 4 },
      { name: 'Besties', count: 4 },
      { name: 'Filler', count: 48 },
    ]
    const scrySources = [{ name: 'Besties', copies: 4, lookAt: 4, keep: 1 }]
    const runOnce = () => {
      const deck = buildMCDeck(60, cards, ['Grandmother Willow', 'Hamm'], true, scrySources)
      return mcSim({ ...deck, N: 60, M: 3, targetTurn: 2, need: 1 })
    }
    const p1 = runOnce()
    const p2 = runOnce()
    expect(p1).toBe(p2)
  })

  it('a strictly better scry source (more looks) never scores lower than a weaker one at the same mulligan count', () => {
    const cards = [
      { name: 'Grandmother Willow', count: 4 },
      { name: 'Hamm', count: 4 },
      { name: 'Scryer', count: 4 },
      { name: 'Filler', count: 48 },
    ]
    for (const m of [0, 3, 7]) {
      const weakDeck = buildMCDeck(60, cards, ['Grandmother Willow', 'Hamm'], false, [{ name: 'Scryer', copies: 4, lookAt: 2, keep: 1 }])
      const strongDeck = buildMCDeck(60, cards, ['Grandmother Willow', 'Hamm'], false, [{ name: 'Scryer', copies: 4, lookAt: 4, keep: 1 }])
      const pWeak = mcSim({ ...weakDeck, N: 60, M: m, targetTurn: 3, need: 1 })
      const pStrong = mcSim({ ...strongDeck, N: 60, M: m, targetTurn: 3, need: 1 })
      expect(pStrong).toBeGreaterThanOrEqual(pWeak)
    }
  })

  it('mulliganMode "keep" always keeps the scry source card in the opening hand through mulligan', () => {
    // A deck where the scry source is the ONLY card that can trigger the scry — if it's
    // always kept, the look/keep effect should always fire; if not forced, it can be
    // mulliganed away like any other non-target card.
    const cards = [
      { name: 'Target', count: 1 },
      { name: 'Scryer', count: 1 },
      { name: 'Filler', count: 58 },
    ]
    const deck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 1, lookAt: 10, keep: 1, mulliganMode: 'keep' }])
    // isKeep should be set for the scry source position even though it isn't a group target.
    const scryIdx = 1 // Target(1) then Scryer(1)
    expect(deck.isKeep[scryIdx]).toBe(1)
  })

  it('mulliganMode "mulligan" forces the scry source out of the kept hand even if it would otherwise be kept', () => {
    const cards = [{ name: 'Scryer', count: 60 }]
    // Scryer is also the group target, so it'd normally be force-kept when need>1's partial-progress
    // rule or keepInMulligan applies — mulliganMode 'mulligan' should override that.
    const deck = buildMCDeck(60, cards, ['Scryer'], true, [{ name: 'Scryer', copies: 60, lookAt: 1, keep: 1, mulliganMode: 'mulligan' }])
    expect(deck.scryForceMulligan[0]).toBe(1)
  })

  it('a scry source too expensive to cast on the target turn provides no boost over no scry at all', () => {
    // Going first, turn 2 gives you 2 ink, so a cost-3 scry source can never be cast in time
    // — the effect is fully gated off and, thanks to common random numbers, the result is
    // bit-identical to the no-scry baseline rather than merely close to it.
    const cards = [
      { name: 'Target', count: 4 },
      { name: 'Scryer', count: 4 },
      { name: 'Filler', count: 52 },
    ]
    const withScry = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 10, keep: 4, cost: 3 }])
    const noScry = buildMCDeck(60, cards, ['Target'], false, [])
    for (const m of [0, 3, 7]) {
      const pWith = mcSim({ ...withScry, N: 60, M: m, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
      const pWithout = mcSim({ ...noScry, N: 60, M: m, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
      expect(pWith).toBe(pWithout)
    }
  })

  it('a cheap scry source boosts odds once its turn is reached, but a same-config expensive one does not', () => {
    const cards = [
      { name: 'Target', count: 4 },
      { name: 'Scryer', count: 4 },
      { name: 'Filler', count: 52 },
    ]
    const cheapDeck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 10, keep: 4, cost: 1 }])
    const expensiveDeck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 10, keep: 4, cost: 6 }])
    const pCheap = mcSim({ ...cheapDeck, N: 60, M: 0, targetTurn: 3, need: 1, goingFirst: false, additionalDraws: 0 })
    const pExpensive = mcSim({ ...expensiveDeck, N: 60, M: 0, targetTurn: 3, need: 1, goingFirst: false, additionalDraws: 0 })
    expect(pCheap).toBeGreaterThan(pExpensive)
  })

  it('fires a scry source sitting in the OPENING HAND, not only one drawn off the top', () => {
    // The whole point of a cheap scry source is that you play it from your opener. A deck
    // where the scry source is guaranteed in the opening 7 (and no target can be drawn
    // naturally in time) must still find targets purely through the scry.
    const cards = [
      { name: 'Scryer', count: 53 },
      { name: 'Target', count: 7 },
    ]
    const deck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 10, keep: 1, cost: 1 }])
    // Turn 1 going first draws nothing at all, so any hit must come from the scry itself.
    const p = mcSim({ ...deck, N: 60, M: 0, targetTurn: 1, need: 1, goingFirst: true, additionalDraws: 0 })
    expect(p).toBeGreaterThan(0.5)
  })

  it('keeping a scry source through the mulligan beats tossing it', () => {
    // With a full mulligan and no target in the opener, a Toss-flagged scry source is always
    // shipped back, while a Keep-flagged one survives to be played and dig for the target.
    const cards = [
      { name: 'Target', count: 4 },
      { name: 'Scryer', count: 4 },
      { name: 'Filler', count: 52 },
    ]
    const keepDeck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 5, keep: 1, cost: 1, mulliganMode: 'keep' }])
    const tossDeck = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 5, keep: 1, cost: 1, mulliganMode: 'mulligan' }])
    const pKeep = mcSim({ ...keepDeck, N: 60, M: 7, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
    const pToss = mcSim({ ...tossDeck, N: 60, M: 7, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
    expect(pKeep).toBeGreaterThan(pToss)
  })

  it('adding a usable scry source strictly improves the odds over the same deck without one', () => {
    const cards = [
      { name: 'Target', count: 4 },
      { name: 'Scryer', count: 4 },
      { name: 'Filler', count: 52 },
    ]
    const withScry = buildMCDeck(60, cards, ['Target'], false, [{ name: 'Scryer', copies: 4, lookAt: 4, keep: 1, cost: 1, mulliganMode: 'keep' }])
    const noScry = buildMCDeck(60, cards, ['Target'], false, [])
    const pWith = mcSim({ ...withScry, N: 60, M: 0, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
    const pWithout = mcSim({ ...noScry, N: 60, M: 0, targetTurn: 2, need: 1, goingFirst: true, additionalDraws: 0 })
    // Look 4 keep 1 off a 4-of scry source is worth several points, well clear of noise.
    expect(pWith).toBeGreaterThan(pWithout + 0.03)
  })

  it('group "always keep" is a no-op at need=1 and returns an identical number, not a wobble', () => {
    // The mulligan only runs when the opener MISSED, so at need=1 there is never a target in
    // hand for "always keep" to protect. Under common random numbers that must come back
    // bit-identical — previously it resampled and moved the displayed percentage by ~1%.
    const cards = [
      { name: 'Target', count: 8 },
      { name: 'Filler', count: 52 },
    ]
    const keepDeck = buildMCDeck(60, cards, ['Target'], true, [])
    const noKeepDeck = buildMCDeck(60, cards, ['Target'], false, [])
    for (const m of [0, 3, 7]) {
      const pKeep = mcSim({ ...keepDeck, N: 60, M: m, targetTurn: 2, need: 1, goingFirst: true })
      const pNoKeep = mcSim({ ...noKeepDeck, N: 60, M: m, targetTurn: 2, need: 1, goingFirst: true })
      expect(pKeep).toBe(pNoKeep)
    }
  })

  it('is monotonic in mulligan count for a fixed configuration', () => {
    const cards = [
      { name: 'Target', count: 8 },
      { name: 'Filler', count: 52 },
    ]
    const deck = buildMCDeck(60, cards, ['Target'], false, [])
    let prev = 0
    for (let m = 0; m <= 7; m++) {
      const p = mcSim({ ...deck, N: 60, M: m, targetTurn: 2, need: 1, goingFirst: true })
      expect(p).toBeGreaterThanOrEqual(prev - 0.005)
      prev = p
    }
  })
})


describe('buildMCJointDeckN + mcJointSimN determinism', () => {
  it('is deterministic across repeated calls with identical inputs', () => {
    const cards = [
      { name: 'A', count: 4 },
      { name: 'B', count: 4 },
      { name: 'Besties', count: 4 },
      { name: 'Filler', count: 48 },
    ]
    const groups = [
      { id: 1, cardNames: ['A'], keepInMulligan: false, need: 1 },
      { id: 2, cardNames: ['B'], keepInMulligan: false, need: 1 },
    ]
    const scrySources = [{ name: 'Besties', copies: 4, lookAt: 4, keep: 1 }]
    const runOnce = () => {
      const deck = buildMCJointDeckN(60, cards, groups, scrySources)
      return mcJointSimN({ ...deck, N: 60, M: 3, targetTurns: [2, 2], needs: [1, 1] })
    }
    expect(runOnce()).toBe(runOnce())
  })
})

describe('scry source wiring', () => {
  const N = 60
  const cards = [{ name: 'T', count: 8 }, { name: 'S', count: 4 }, { name: 'F', count: 48 }]

  it('can find the scry source via mulligan replacements, not just the opener', () => {
    // Turn 1 going first draws nothing, so every hit must come from a scry played out of
    // hand. More mulligan => more chances to turn up the scry source => strictly better.
    const deck = buildMCDeck(N, cards, ['T'], false,
      [{ name: 'S', lookAt: 20, keep: 1, cost: 1, mulliganMode: 'keep' }])
    const run = M => mcSim({ ...deck, N, M, targetTurn: 1, need: 1, goingFirst: true, iters: 50000 })
    const p0 = run(0), p3 = run(3), p7 = run(7)
    expect(p3).toBeGreaterThan(p0)
    expect(p7).toBeGreaterThan(p3)
  })

  it('takes the copy count from the deck list, not from the scry entry', () => {
    // "Copies" used to be a separate input that the simulation ignored entirely.
    const a = buildMCDeck(N, cards, ['T'], false, [{ name: 'S', lookAt: 6, keep: 1, cost: 1 }])
    const flagged = [...a.scryLookAt].filter(v => v > 0).length
    expect(flagged).toBe(4) // the deck list's count for 'S'
  })

  it('respects scryKeep — keeping 1 of N revealed is worse than keeping all of them', () => {
    // need 2 so the keep cap actually binds.
    const mk = keep => buildMCDeck(N, cards, ['T'], false,
      [{ name: 'S', lookAt: 8, keep, cost: 1, mulliganMode: 'keep' }])
    const run = d => mcSim({ ...d, N, M: 0, targetTurn: 2, need: 2, goingFirst: true, iters: 50000 })
    expect(run(mk(8))).toBeGreaterThan(run(mk(1)))
  })

  it('converges to the exact closed form when no scry is configured', async () => {
    const { drawOdds } = await import('../drawOddsMath')
    const deck = buildMCDeck(N, [{ name: 'T', count: 4 }, { name: 'F', count: 56 }], ['T'], false, [])
    for (const [M, T, gf] of [[0, 4, false], [3, 2, true], [7, 3, false]]) {
      const draws = (gf ? Math.max(0, T - 1) : T)
      const mc = mcSim({ ...deck, N, M, targetTurn: T, need: 1, goingFirst: gf, iters: 400000 })
      expect(Math.abs(mc - drawOdds(N, 4, M, draws))).toBeLessThan(0.005)
    }
  })
})

// The sims are seeded, so a configuration always returns the same numbers. These were
// recorded from the simulation as it stood before its single-group and joint evaluators
// were merged; a change here means the model changed, not just the code.
describe('pinned results', () => {
  const N = 60
  const cards = [{ name: 'A', count: 4 }, { name: 'B', count: 4 }, { name: 'S', count: 4 }, { name: 'F', count: 48 }]
  const scry = [{ name: 'S', lookAt: 3, keep: 1, cost: 2, mulliganMode: 'keep' }]
  const deck = buildMCDeck(N, cards, ['A'], true, scry)
  const jointDeck = buildMCJointDeckN(N, cards, [{ cardNames: ['A'], keepInMulligan: true }, { cardNames: ['B'] }], scry)

  it('mcSim', () => {
    expect(mcSim({ ...deck, N, M: 3, need: 1, targetTurn: 4, goingFirst: true, iters: 2000 })).toBe(0.7085)
  })

  it('mcSimMulliganRange', () => {
    expect(mcSimMulliganRange({ ...deck, N, maxM: 3, need: 2, targetTurn: 5, additionalDraws: 1, iters: 2000 })).toEqual([
      { m: 0, p: 0.277 }, { m: 1, p: 0.3065 }, { m: 2, p: 0.334 }, { m: 3, p: 0.36 },
    ])
  })

  it('mcJointSimMulliganRange', () => {
    expect(mcJointSimMulliganRange({ ...jointDeck, N, maxM: 2, targetTurns: [3, 5], needs: [1, 2], goingFirst: true, iters: 2000 })).toEqual([
      { m: 0, p: 0.0945 }, { m: 1, p: 0.128 }, { m: 2, p: 0.1565 },
    ])
  })
})

describe('single group and joint agree', () => {
  const N = 60
  const cards = [{ name: 'A', count: 4 }, { name: 'B', count: 4 }, { name: 'S', count: 4 }, { name: 'F', count: 48 }]
  const scry = [{ name: 'S', lookAt: 2, keep: 1, cost: 1 }]

  it('buildMCDeck is the one-group joint deck', () => {
    const single = buildMCDeck(N, cards, ['A', 'B'], true, scry)
    const joint = buildMCJointDeckN(N, cards, [{ cardNames: ['A', 'B'], keepInMulligan: true }], scry)
    expect(single.isTarget).toEqual(joint.targets[0])
    expect(single.isKeep).toEqual(joint.keeps[0])
    expect([...single.isTarget].filter(Boolean)).toHaveLength(8)
    expect(single.scryLookAt).toEqual(joint.scryLookAt)
    expect(single.scryCost).toEqual(joint.scryCost)
  })

  it('a one-group joint simulation returns the single-group number exactly', () => {
    const single = buildMCDeck(N, cards, ['A'], false, scry)
    const joint = buildMCJointDeckN(N, cards, [{ cardNames: ['A'], keepInMulligan: false }], scry)
    for (const M of [0, 4]) {
      expect(mcJointSimN({ ...joint, N, M, targetTurns: [4], needs: [2], iters: 3000 }))
        .toBe(mcSim({ ...single, N, M, targetTurn: 4, need: 2, iters: 3000 }))
    }
  })

  it('the range starts at the no-mulligan number and has one entry per mulligan count', () => {
    const deck = buildMCDeck(N, cards, ['A'], false, scry)
    const range = mcSimMulliganRange({ ...deck, N, maxM: 7, targetTurn: 3, iters: 3000 })
    expect(range.map(r => r.m)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(range[0].p).toBe(mcSim({ ...deck, N, M: 0, targetTurn: 3, iters: 3000 }))
  })

  it('needing both groups is never likelier than needing either one', () => {
    const groups = [{ cardNames: ['A'] }, { cardNames: ['B'] }]
    const joint = buildMCJointDeckN(N, cards, groups, scry)
    const both = mcJointSimN({ ...joint, N, M: 0, targetTurns: [4, 4], needs: [1, 1], iters: 5000 })
    for (const g of groups) {
      const one = mcSim({ ...buildMCDeck(N, cards, g.cardNames, false, scry), N, M: 0, targetTurn: 4, iters: 5000 })
      expect(both).toBeLessThanOrEqual(one)
    }
    expect(both).toBeGreaterThan(0)
  })

  it('a group is only counted up to its own target turn', () => {
    const joint = buildMCJointDeckN(N, cards, [{ cardNames: ['A'] }, { cardNames: ['B'] }], [])
    const run = targetTurns => mcJointSimN({ ...joint, N, M: 0, targetTurns, needs: [1, 1], iters: 5000 })
    expect(run([1, 8])).toBeLessThan(run([8, 8]))
  })

  it('stops filling the deck at N cards', () => {
    const deck = buildMCDeck(10, [{ name: 'A', count: 4 }, { name: 'F', count: 48 }], ['F'], false, [])
    expect(deck.isTarget).toHaveLength(10)
    expect([...deck.isTarget]).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 1])
  })
})
