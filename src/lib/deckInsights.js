// Deck Insights (/deck-insights): what the tiles show, derived from the parsed deck list
// ([{ name, count }]) and LorcanaJSON card data. Pure; the simulations it calls are seeded.
import { classifyCardRole, toSimpleName, getLegality } from './cardAnalysis'
import { uninkableRiskMC, deadDrawRiskMC, curveProbMC } from './consistencySim'
import { brickGrade } from './statColors'

// A cost no turn can pay, for copies whose card (or cost) is unknown.
const UNKNOWN_COST = 999

// Per-card lookups keyed by toSimpleName(fullName): ink cost, inkwell, ink color and the
// strategic role (board development, removal, draw/ramp, song …) the Mulligan Advisor reads.
export function buildCardLookups(apiCards) {
  const costMap = new Map()
  const inkwellMap = new Map()
  const roleMap = new Map()
  const colorMap = new Map()
  for (const c of apiCards) {
    if (!c.fullName) continue
    const key = toSimpleName(c.fullName)
    if (c.cost != null) costMap.set(key, c.cost)
    inkwellMap.set(key, c.inkwell)
    roleMap.set(key, classifyCardRole(c))
    colorMap.set(key, (c.color || '').toLowerCase())
  }
  return { costMap, inkwellMap, roleMap, colorMap }
}

// Format Legality's rows: one per card name of the parsed list (parseDeckList, which has
// already dropped printing tags and merged repeated lines). Legality is judged by name:
// buildCardIndex() keeps each name's most widely legal printing. `sets` is LorcanaJSON's
// set data, which holds each set's rotation date.
export function legalityResults(entries, cardIndex, sets) {
  return entries.map(entry => {
    const cardData = cardIndex.get(toSimpleName(entry.name))
    return { entry, cardData, legality: getLegality(cardData, sets) }
  })
}

// Counts of card names (rows), not copies. A format is legal only when no name fails it.
// `rotationDate` is the earliest date a Core-legal name of the list rotates out, or null.
export function legalitySummary(results) {
  const totalNames = results.length
  const coreIllegalNames = results.filter(r => !r.legality.core).length
  const infIllegalNames = results.filter(r => !r.legality.infinity).length
  const rotating = results.flatMap(r => r.legality.rotatesOn ?? [])
  return {
    totalNames,
    coreIllegalNames,
    infIllegalNames,
    rotationRiskNames: rotating.length,
    rotationDate: rotating.length > 0 ? rotating.sort()[0] : null,
    notFoundNames: results.filter(r => !r.cardData).length,
    coreLegal: coreIllegalNames === 0 && totalNames > 0,
    infLegal: infIllegalNames === 0 && totalNames > 0,
  }
}

// The simulations deal from the cards the list holds, up to the deck size: a list shorter
// than the deck size is its own deck, not one padded with blank cards. A hand is 7 cards.
const HAND_SIZE = 7
const listedCopies = (cards, deckSize) => Math.min(deckSize, cards.reduce((n, card) => n + card.count, 0))

// One ink cost per listed copy, for the simulations. Copies with no known cost are unplayable.
export function deckCostArray(cards, costMap, deckSize) {
  const deckCosts = new Int16Array(listedCopies(cards, deckSize))
  let idx = 0
  for (const card of cards) {
    const cost = costMap.get(toSimpleName(card.name)) ?? UNKNOWN_COST
    for (let i = 0; i < card.count && idx < deckCosts.length; i++) deckCosts[idx++] = cost
  }
  return deckCosts
}

// 1 = inkable, 0 = non-inkable per listed copy. A listed card the data doesn't know
// counts as inkable.
export function deckInkableArray(cards, inkwellMap, deckSize) {
  const deckInkable = new Uint8Array(listedCopies(cards, deckSize))
  let idx = 0
  for (const card of cards) {
    const ink = inkwellMap.get(toSimpleName(card.name)) === false ? 0 : 1
    for (let i = 0; i < card.count && idx < deckInkable.length; i++) deckInkable[idx++] = ink
  }
  return deckInkable
}

// Brickability: the two opening-hand risks after a mulligan, and the grade of the worse one.
// Null until the list holds an opening hand.
export function buildBrickability(cards, { costMap, inkwellMap }, deckSize, maxMulligan) {
  const deckInkable = deckInkableArray(cards, inkwellMap, deckSize)
  if (deckInkable.length < HAND_SIZE) return null
  let uninkableCount = 0
  let unknownCount = 0
  const costCopies = []
  for (const card of cards) {
    const key = toSimpleName(card.name)
    const inkwell = inkwellMap.get(key)
    const cost = costMap.get(key)
    if (inkwell === undefined) unknownCount += card.count
    else if (!inkwell) uninkableCount += card.count
    if (cost != null) {
      for (let i = 0; i < card.count; i++) costCopies.push(cost)
    }
  }
  // Adaptive threshold: deck's median cost minus 1, clamped to [1, 3].
  // Aggro (median ≤2) checks ≤1 — missing a 1-drop is effectively dead.
  // Mid-curve (median 3) checks ≤2; control/midrange (median 4+) checks ≤3 —
  // even control needs to play something by T2-T3.
  costCopies.sort((a, b) => a - b)
  const medianCost = costCopies.length > 0 ? costCopies[Math.floor(costCopies.length / 2)] : 3
  const curveThreshold = Math.max(1, Math.min(3, medianCost - 1))
  const playableCount = costCopies.filter(cost => cost <= curveThreshold).length
  // Uninkable hand: if 3+ non-inkables, send them back and redraw.
  const uninkableRisk = uninkableRiskMC(deckInkable, deckInkable.length, maxMulligan)
  // Dead draw: if no ≤curveThreshold card, send non-playables back and redraw.
  const curveRisk = playableCount > 0
    ? deadDrawRiskMC(deckCostArray(cards, costMap, deckSize), deckInkable.length, curveThreshold, maxMulligan)
    : 1
  const grade = brickGrade(Math.max(uninkableRisk, curveRisk))
  return { uninkableRisk, curveRisk, grade, uninkableCount, playableCount, unknownCount, curveThreshold, medianCost }
}

// Curve Probability: P(can play at least one card) for each turn T1-T8, after a mulligan
// that keeps playable cards and sends back the rest. Null until the list holds an opening hand.
export function buildCurveProbability(cards, costMap, { deckSize, maxMulligan, goingFirst, additionalDraws }) {
  const deckCosts = deckCostArray(cards, costMap, deckSize)
  if (deckCosts.length < HAND_SIZE) return null
  return curveProbMC(deckCosts, deckCosts.length, maxMulligan, goingFirst, additionalDraws)
    .map((prob, i) => ({ turn: i + 1, prob }))
}

// Ink Curve: copies at each ink cost, split by inkability, lowest cost first. A card with a
// known cost but unknown inkwell counts toward the bar as inkable.
export function buildInkCurve(cards, costMap, inkwellMap) {
  const byCost = new Map() // cost → { cost, count, nonInkable }
  for (const card of cards) {
    const key = toSimpleName(card.name)
    const cost = costMap.get(key)
    if (cost == null) continue
    if (!byCost.has(cost)) byCost.set(cost, { cost, count: 0, nonInkable: 0 })
    const bar = byCost.get(cost)
    bar.count += card.count
    const inkable = inkwellMap.get(key)
    if (inkable !== undefined && !inkable) bar.nonInkable += card.count
  }
  const bars = [...byCost.values()].sort((a, b) => a.cost - b.cost)
  if (bars.length === 0) return null
  const copies = bars.reduce((s, b) => s + b.count, 0)
  return {
    bars,
    maxCount: Math.max(...bars.map(b => b.count)),
    avgCost: bars.reduce((s, b) => s + b.cost * b.count, 0) / copies,
    hasNonInkable: bars.some(b => b.nonInkable > 0),
  }
}

// Ink Color Balance: copies per ink color, biggest first. A color is a "splash" if it has
// fewer copies than 10% of the deck or fewer than 4 copies.
export function buildColorBalance(cards, colorMap, inkwellMap) {
  if (cards.length === 0) return null
  const counts = new Map() // color → { inkable, nonInkable, total }
  let unknown = 0
  for (const card of cards) {
    const key = toSimpleName(card.name)
    const color = colorMap.get(key)
    if (!color) { unknown += card.count; continue }
    if (!counts.has(color)) counts.set(color, { inkable: 0, nonInkable: 0, total: 0 })
    const bucket = counts.get(color)
    bucket.total += card.count
    if (inkwellMap.get(key) === false) bucket.nonInkable += card.count
    else bucket.inkable += card.count
  }
  const total = cards.reduce((s, c) => s + c.count, 0)
  const entries = [...counts.entries()]
    .map(([color, v]) => ({ color, ...v, pct: v.total / total }))
    .sort((a, b) => b.total - a.total)
  const splashThreshold = Math.max(4, Math.round(total * 0.10))
  const mainColors = entries.filter(e => e.total >= splashThreshold)
  const splashes = entries.filter(e => e.total < splashThreshold)
  return { entries, mainColors, splashes, total, unknown }
}

export function colorBalanceLabel({ mainColors, splashes }) {
  if (splashes.length > 0) return `${mainColors.length}-Color + splash`
  if (mainColors.length === 1) return 'Mono'
  if (mainColors.length >= 2) return `${mainColors.length}-Color`
  return 'Multi-Color'
}

// Lore Density: copies of characters and locations at each lore value (0, 1, 2, 3, 4+).
export function buildLoreDensity(cards, cardIndex) {
  if (cards.length === 0) return null
  const buckets = new Map() // lore value → copy count
  let totalQuesters = 0, totalLore = 0, unknownCount = 0
  for (const card of cards) {
    const api = cardIndex.get(toSimpleName(card.name))
    if (!api) continue
    if (!/character|location/i.test(api.type || '')) continue
    const lore = api.lore ?? 0
    buckets.set(lore, (buckets.get(lore) || 0) + card.count)
    totalQuesters += card.count
    totalLore += lore * card.count
    if (api.lore == null) unknownCount += card.count
  }
  if (totalQuesters === 0) return null
  const distribution = [0, 1, 2, 3].map(v => ({
    lore: v,
    count: buckets.get(v) || 0,
    pct: (buckets.get(v) || 0) / totalQuesters,
  }))
  const fourPlus = [...buckets.entries()]
    .filter(([v]) => v >= 4)
    .reduce((s, [, c]) => s + c, 0)
  if (fourPlus > 0) distribution.push({ lore: '4+', count: fourPlus, pct: fourPlus / totalQuesters })
  const questingCopies = totalQuesters - (buckets.get(0) || 0)
  return { distribution, totalQuesters, questingCopies, avgLore: totalLore / totalQuesters, unknownCount }
}

// The deck for questPressureSim: one entry per copy of every card the card data knows.
export function buildQuestDeck(cards, cardIndex) {
  const result = []
  for (const card of cards) {
    const apiCard = cardIndex.get(toSimpleName(card.name))
    if (!apiCard) continue
    for (let i = 0; i < card.count; i++) {
      result.push({
        cost: apiCard.cost ?? 0,
        lore: apiCard.lore ?? 0,
        type: apiCard.type ?? '',
        inkwell: !!apiCard.inkwell,
      })
    }
  }
  return result
}

// Shift cards whose base is in the deck (a live Shift line). Keyed with toSimpleName
// because that's how buildMulliganAdvice looks them up — plain toLowerCase() leaves the
// " - " subtitle separator in and never matches, silently disabling the Shift rescue.
export function shiftLineNames(keywordAnalysis) {
  const set = new Set()
  for (const s of keywordAnalysis?.shifts ?? []) {
    if (s.covered) set.add(toSimpleName(s.name))
  }
  return set
}

// Quest Pressure's chart in SVG coordinates, for a box { W, H, padL, padR, padT, padB }:
// tx/ty map a turn index and a lore value to a point, linePoints traces the average and
// bandPoints the p10–p90 area (p90 left to right, then p10 back to close it). The lore
// axis always reaches 20, the winning total.
export function questPressureChart(avgLore, loreBands, { W, H, padL, padR, padT, padB }) {
  const cW = W - padL - padR
  const cH = H - padT - padB
  const maxLore = Math.max(20, ...avgLore, ...loreBands.map(b => b.p90))
  const tx = i => padL + (i / (avgLore.length - 1)) * cW
  const ty = v => padT + cH - (v / maxLore) * cH
  const point = (i, v) => `${tx(i).toFixed(1)},${ty(v).toFixed(1)}`
  const bandTop = loreBands.map((b, i) => point(i, b.p90))
  const bandBot = loreBands.map((b, i) => point(i, b.p10)).reverse()
  return {
    maxLore, tx, ty,
    linePoints: avgLore.map((v, i) => point(i, v)).join(' '),
    bandPoints: `${bandTop.join(' ')} ${bandBot.join(' ')}`,
  }
}
