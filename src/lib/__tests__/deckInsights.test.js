import { describe, it, expect } from 'vitest'
import {
  buildCardLookups, legalityResults, legalitySummary,
  deckCostArray, deckInkableArray, buildBrickability, buildCurveProbability,
  buildInkCurve, buildColorBalance, colorBalanceLabel, buildLoreDensity, buildQuestDeck,
  shiftLineNames, questPressureChart,
} from '../deckInsights'
import { buildCardIndex } from '../cardAnalysis'
import { parseDeckList } from '../parseDeckList'

const legal = { Core: { allowed: true }, Infinity: { allowed: true } }
const API = [
  { fullName: 'Tipo - Growing Son', cost: 2, inkwell: true, color: 'Sapphire', type: 'Character', lore: 1, setCode: '9', allowedInFormats: legal },
  { fullName: 'Big Finisher - Of Doom', cost: 7, inkwell: false, color: 'Sapphire', type: 'Character', lore: 3, setCode: '9', allowedInFormats: legal },
  { fullName: 'Old Song', cost: 3, inkwell: true, color: 'Amber', type: 'Action', setCode: '1', allowedInFormats: { Infinity: { allowed: true } } },
  { fullName: 'Castle - Home', cost: 4, inkwell: true, color: 'Amber', type: 'Location', lore: 5, setCode: '9', allowedInFormats: legal },
  { fullName: 'Blank Slate', inkwell: true, color: '', type: 'Character', setCode: '9', allowedInFormats: legal },
  { cost: 1 },
]
const lookups = buildCardLookups(API)
const cardIndex = buildCardIndex(API.filter(c => c.fullName))
const SETS = { 1: { allowedInFormats: { Core: { allowed: false } } }, 9: { allowedInFormats: { Core: { allowed: true } } } }
const DECK = [
  { name: 'Tipo - Growing Son', count: 4 },
  { name: 'Big Finisher - Of Doom', count: 2 },
  { name: 'Old Song', count: 3 },
  { name: 'Castle - Home', count: 1 },
  { name: 'Mystery Card', count: 2 },
]

describe('buildCardLookups', () => {
  it('keys every named card by its simple name and skips cards without one', () => {
    expect(lookups.costMap.get('tipo growing son')).toBe(2)
    expect(lookups.inkwellMap.get('big finisher of doom')).toBe(false)
    expect(lookups.colorMap.get('old song')).toBe('amber')
    expect(lookups.roleMap.has('castle home')).toBe(true)
    expect(lookups.inkwellMap.size).toBe(5)
  })

  it('leaves a card with no cost out of the cost map only', () => {
    expect(lookups.costMap.has('blank slate')).toBe(false)
    expect(lookups.inkwellMap.get('blank slate')).toBe(true)
    expect(lookups.colorMap.get('blank slate')).toBe('')
  })
})

describe('legalityResults / legalitySummary', () => {
  const results = legalityResults(parseDeckList('4 Tipo - Growing Son\n3 Old Song\n2 Mystery Card'), cardIndex, SETS)

  it('matches each line to its card and legality', () => {
    expect(results.map(r => r.cardData?.fullName)).toEqual(['Tipo - Growing Son', 'Old Song', undefined])
    expect(results[0].legality).toMatchObject({ core: true, infinity: true })
    expect(results[1].legality).toMatchObject({ core: false, infinity: true })
    expect(results[2].legality).toMatchObject({ core: null, infinity: null })
  })

  // The page hands it the same parsed list as every other tile, so a deck builder's printing
  // tag and a repeated line are already gone.
  it('finds a line with a printing tag, and counts a repeated name once', () => {
    const tagged = legalityResults(parseDeckList('2 Old Song (14-229)\n1 Old Song\n4 Tipo - Growing Son (9-RPH-1)'), cardIndex, SETS)
    expect(tagged.map(r => [r.entry.name, r.entry.count, r.cardData?.fullName])).toEqual([
      ['Tipo - Growing Son', 4, 'Tipo - Growing Son'],
      ['Old Song', 3, 'Old Song'],
    ])
    expect(legalitySummary(tagged)).toMatchObject({ totalNames: 2, notFoundNames: 0 })
  })

  it('counts names, and an unknown card fails both formats', () => {
    expect(legalitySummary(results)).toEqual({
      totalNames: 3, coreIllegalNames: 2, infIllegalNames: 1, rotationRiskNames: 0, rotationDate: null, notFoundNames: 1,
      coreLegal: false, infLegal: false,
    })
  })

  it('counts the names that rotate and gives the earliest date', () => {
    const sets = { ...SETS, 9: { allowedInFormats: { Core: { allowed: true, allowedUntilDate: '2027-08-06' } } } }
    const rotating = legalityResults(parseDeckList('4 Tipo - Growing Son\n1 Castle - Home\n3 Old Song'), cardIndex, sets)
    expect(legalitySummary(rotating)).toMatchObject({ rotationRiskNames: 2, rotationDate: '2027-08-06' })
  })

  it('is legal when every name is, and never for an empty list', () => {
    expect(legalitySummary(results.slice(0, 1))).toMatchObject({ coreLegal: true, infLegal: true })
    expect(legalitySummary([])).toMatchObject({ totalNames: 0, coreLegal: false, infLegal: false })
  })
})

describe('deckCostArray / deckInkableArray', () => {
  it('lays the list out copy by copy, unknown costs as 999, with no slots past its last card', () => {
    expect([...deckCostArray(DECK, lookups.costMap, 14)]).toEqual([2, 2, 2, 2, 7, 7, 3, 3, 3, 4, 999, 999])
  })

  it('treats an unknown card as inkable', () => {
    expect([...deckInkableArray(DECK, lookups.inkwellMap, 14)]).toEqual([1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1])
  })

  it('stops at the deck size', () => {
    expect([...deckCostArray(DECK, lookups.costMap, 5)]).toEqual([2, 2, 2, 2, 7])
    expect(deckInkableArray(DECK, lookups.inkwellMap, 5)).toHaveLength(5)
  })
})

describe('buildBrickability', () => {
  it('is null without a deck', () => {
    expect(buildBrickability([], lookups, 60, 7)).toBeNull()
  })

  it('counts non-inkable, unknown and playable copies from the median cost', () => {
    const b = buildBrickability(DECK, lookups, 12, 0)
    // Known costs sorted: 2,2,2,2,3,3,3,4,7,7 → median (index 5) is 3, so the threshold is 2.
    expect(b).toMatchObject({ medianCost: 3, curveThreshold: 2, playableCount: 4, uninkableCount: 2, unknownCount: 2 })
    expect(b.uninkableRisk).toBeGreaterThanOrEqual(0)
    expect(b.curveRisk).toBeLessThan(1)
    expect(['A', 'B', 'C', 'D', 'F']).toContain(b.grade)
  })

  it('clamps the threshold to 1–3 and defaults the median to 3 when no cost is known', () => {
    expect(buildBrickability([{ name: 'Tipo - Growing Son', count: 60 }], lookups, 60, 0)).toMatchObject({ medianCost: 2, curveThreshold: 1 })
    expect(buildBrickability([{ name: 'Big Finisher - Of Doom', count: 60 }], lookups, 60, 0)).toMatchObject({ medianCost: 7, curveThreshold: 3 })
    expect(buildBrickability([{ name: 'Mystery Card', count: 60 }], lookups, 60, 0)).toMatchObject({ medianCost: 3, curveThreshold: 2 })
  })

  // A list shorter than the deck size is simulated as the cards it holds:
  // 30 cards at 20% non-inkable brick like 60 cards at 20%, not like a
  // 60-card deck whose missing half is non-inkable and unplayable.
  it('rates a short list by its own cards, not by empty slots', () => {
    const deck = (inkable, bricks) => [{ name: 'Tipo - Growing Son', count: inkable }, { name: 'Big Finisher - Of Doom', count: bricks }]
    const short = buildBrickability(deck(24, 6), lookups, 60, 0)
    const full = buildBrickability(deck(48, 12), lookups, 60, 0)
    expect(full.uninkableRisk).toBeGreaterThan(0.1)
    expect(Math.abs(short.uninkableRisk - full.uninkableRisk)).toBeLessThan(0.03)
    expect(Math.abs(short.curveRisk - full.curveRisk)).toBeLessThan(0.03)
  })

  it('is null for fewer cards than an opening hand', () => {
    expect(buildBrickability([{ name: 'Tipo - Growing Son', count: 6 }], lookups, 60, 0)).toBeNull()
  })

  it('is a certain dead draw and an F when nothing is playable early', () => {
    const b = buildBrickability([{ name: 'Big Finisher - Of Doom', count: 60 }], lookups, 60, 7)
    expect(b).toMatchObject({ playableCount: 0, curveRisk: 1, uninkableRisk: 1, grade: 'F' })
  })

  it('rates the two risks separately: all inkable, yet nothing at the 1-cost threshold', () => {
    const b = buildBrickability([{ name: 'Tipo - Growing Son', count: 60 }], lookups, 60, 0)
    expect(b).toMatchObject({ playableCount: 0, curveRisk: 1 })
    expect(b.uninkableRisk).toBe(0)
  })
})

describe('buildCurveProbability', () => {
  const settings = { deckSize: 60, maxMulligan: 0, goingFirst: true, additionalDraws: 0 }

  it('is null without a deck', () => {
    expect(buildCurveProbability([], lookups.costMap, settings)).toBeNull()
  })

  it('gives one probability per turn T1–T8', () => {
    const probs = buildCurveProbability([{ name: 'Tipo - Growing Son', count: 60 }], lookups.costMap, settings)
    expect(probs.map(p => p.turn)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(probs.map(p => p.prob)).toEqual([0, 1, 1, 1, 1, 1, 1, 1])
  })
})

describe('buildCurveProbability on a short list', () => {
  const settings = { deckSize: 60, maxMulligan: 0, goingFirst: true, additionalDraws: 0 }

  it('deals from the cards listed, not from empty slots', () => {
    const probs = buildCurveProbability([{ name: 'Tipo - Growing Son', count: 30 }], lookups.costMap, settings)
    expect(probs.map(p => p.prob)).toEqual([0, 1, 1, 1, 1, 1, 1, 1])
  })

  it('is null for fewer cards than an opening hand', () => {
    expect(buildCurveProbability([{ name: 'Tipo - Growing Son', count: 6 }], lookups.costMap, settings)).toBeNull()
  })
})

describe('buildInkCurve', () => {
  it('is null when no card has a known cost', () => {
    expect(buildInkCurve([{ name: 'Mystery Card', count: 4 }], lookups.costMap, lookups.inkwellMap)).toBeNull()
    expect(buildInkCurve([], lookups.costMap, lookups.inkwellMap)).toBeNull()
  })

  it('sorts bars by cost and splits out non-inkable copies', () => {
    const curve = buildInkCurve(DECK, lookups.costMap, lookups.inkwellMap)
    expect(curve.bars).toEqual([
      { cost: 2, count: 4, nonInkable: 0 },
      { cost: 3, count: 3, nonInkable: 0 },
      { cost: 4, count: 1, nonInkable: 0 },
      { cost: 7, count: 2, nonInkable: 2 },
    ])
    expect(curve.maxCount).toBe(4)
    expect(curve.avgCost).toBeCloseTo((8 + 9 + 4 + 14) / 10)
    expect(curve.hasNonInkable).toBe(true)
  })

  it('adds copies of different cards at the same cost', () => {
    const curve = buildInkCurve([{ name: 'Tipo - Growing Son', count: 4 }, { name: 'tipo growing son', count: 2 }], lookups.costMap, lookups.inkwellMap)
    expect(curve.bars).toEqual([{ cost: 2, count: 6, nonInkable: 0 }])
    expect(curve.hasNonInkable).toBe(false)
  })
})

describe('buildColorBalance / colorBalanceLabel', () => {
  it('is null without a deck', () => {
    expect(buildColorBalance([], lookups.colorMap, lookups.inkwellMap)).toBeNull()
  })

  it('counts copies per color, biggest first, with unknown cards apart', () => {
    const balance = buildColorBalance(DECK, lookups.colorMap, lookups.inkwellMap)
    expect(balance.total).toBe(12)
    expect(balance.unknown).toBe(2)
    expect(balance.entries).toEqual([
      { color: 'sapphire', inkable: 4, nonInkable: 2, total: 6, pct: 0.5 },
      { color: 'amber', inkable: 4, nonInkable: 0, total: 4, pct: 4 / 12 },
    ])
  })

  it('calls a color a splash under 4 copies or 10% of the deck', () => {
    const deck = [{ name: 'Tipo - Growing Son', count: 57 }, { name: 'Old Song', count: 3 }]
    const balance = buildColorBalance(deck, lookups.colorMap, lookups.inkwellMap)
    expect(balance.mainColors.map(e => e.color)).toEqual(['sapphire'])
    expect(balance.splashes.map(e => e.color)).toEqual(['amber'])
    expect(colorBalanceLabel(balance)).toBe('1-Color + splash')
    // 5 copies of 60 is under the 10% line of 6.
    const five = buildColorBalance([{ name: 'Tipo - Growing Son', count: 55 }, { name: 'Old Song', count: 5 }], lookups.colorMap, lookups.inkwellMap)
    expect(five.splashes).toHaveLength(1)
  })

  it('labels by main colors when nothing is splashed', () => {
    expect(colorBalanceLabel({ mainColors: [{}], splashes: [] })).toBe('Mono')
    expect(colorBalanceLabel({ mainColors: [{}, {}], splashes: [] })).toBe('2-Color')
    expect(colorBalanceLabel({ mainColors: [{}, {}], splashes: [{}] })).toBe('2-Color + splash')
    expect(colorBalanceLabel({ mainColors: [], splashes: [] })).toBe('Multi-Color')
  })
})

describe('buildLoreDensity', () => {
  it('is null without a deck or without characters and locations', () => {
    expect(buildLoreDensity([], cardIndex)).toBeNull()
    expect(buildLoreDensity([{ name: 'Old Song', count: 4 }, { name: 'Mystery Card', count: 4 }], cardIndex)).toBeNull()
  })

  it('buckets characters and locations by lore, with 4+ only when present', () => {
    const density = buildLoreDensity([...DECK, { name: 'Blank Slate', count: 2 }], cardIndex)
    expect(density.totalQuesters).toBe(9)
    expect(density.questingCopies).toBe(7)
    expect(density.unknownCount).toBe(2)
    expect(density.avgLore).toBeCloseTo((4 + 6 + 5) / 9)
    expect(density.distribution.map(d => [d.lore, d.count])).toEqual([[0, 2], [1, 4], [2, 0], [3, 2], ['4+', 1]])
    expect(density.distribution[1].pct).toBeCloseTo(4 / 9)
    expect(buildLoreDensity([{ name: 'Tipo - Growing Son', count: 4 }], cardIndex).distribution).toHaveLength(4)
  })
})

describe('buildQuestDeck', () => {
  it('has one entry per copy of each known card, with defaults for missing fields', () => {
    const deck = buildQuestDeck([{ name: 'Tipo - Growing Son', count: 2 }, { name: 'Mystery Card', count: 3 }, { name: 'Blank Slate', count: 1 }], cardIndex)
    expect(deck).toEqual([
      { cost: 2, lore: 1, type: 'Character', inkwell: true },
      { cost: 2, lore: 1, type: 'Character', inkwell: true },
      { cost: 0, lore: 0, type: 'Character', inkwell: true },
    ])
    expect(buildQuestDeck([], cardIndex)).toEqual([])
  })
})

describe('shiftLineNames', () => {
  it('holds the simple names of covered Shift cards only', () => {
    const names = shiftLineNames({ shifts: [{ name: 'Donald Duck - Perfect Gentleman', covered: true }, { name: 'Elsa - Spirit', covered: false }] })
    expect([...names]).toEqual(['donald duck perfect gentleman'])
    expect(shiftLineNames(null).size).toBe(0)
  })
})

describe('questPressureChart', () => {
  const box = { W: 300, H: 96, padL: 22, padR: 6, padT: 6, padB: 18 }
  const avgLore = [0, 5, 10]
  const bands = [{ p10: 0, p90: 0 }, { p10: 2, p90: 8 }, { p10: 6, p90: 14 }]

  it('spans the plot area, with the lore axis reaching at least 20', () => {
    const { maxLore, tx, ty } = questPressureChart(avgLore, bands, box)
    expect(maxLore).toBe(20)
    expect(tx(0)).toBe(22)
    expect(tx(2)).toBe(294)
    expect(ty(0)).toBe(78)
    expect(ty(20)).toBe(6)
  })

  it('grows the axis to the highest p90', () => {
    expect(questPressureChart(avgLore, [...bands.slice(0, 2), { p10: 6, p90: 40 }], box).maxLore).toBe(40)
  })

  it('traces the average, and the band out along p90 and back along p10', () => {
    const { linePoints, bandPoints } = questPressureChart(avgLore, bands, box)
    expect(linePoints).toBe('22.0,78.0 158.0,60.0 294.0,42.0')
    expect(bandPoints).toBe('22.0,78.0 158.0,49.2 294.0,27.6 294.0,56.4 158.0,70.8 22.0,78.0')
  })
})
