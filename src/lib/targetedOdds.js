// Targeted Card Odds on Deck Insights: card groups ("any of these by turn T") and the joint
// odds of hitting several groups at once. Simulated through monteCarloSim.js so mulligans
// and scry sources count; the closed form in drawOddsMath.js fills in where nothing is
// simulated.
import { jointDrawOddsN } from './drawOddsMath'
import { buildMCDeck, buildMCJointDeckN, mcSim, mcSimMulliganRange, mcJointSimN, mcJointSimMulliganRange } from './monteCarloSim'

// The turns of the per-turn overview shown while a group has no target turn.
export const TURN_COLS = [1, 2, 3, 4, 5, 6]

// Iteration count for a combo's per-turn overview. Lower than the simulations' default
// because it runs one simulation per turn column and is a quick scan rather than the
// decision point the mulligan range is.
const OVERVIEW_ITERS = 8000

// Gameplay draws by turn T plus any bonus draws from card effects.
export function gameDraws(turn, goingFirst, additionalDraws) {
  return (goingFirst ? Math.max(0, turn - 1) : turn) + additionalDraws
}

// A group's cards against the current deck list. A name no longer in the list is flagged
// and adds no copies.
export function groupCardEntries(group, cards) {
  const entries = group.cardNames.map(name => {
    const match = cards.find(c => c.name === name)
    return { name, count: match?.count ?? 0, missing: !match }
  })
  return {
    entries,
    hasMissing: entries.some(e => e.missing),
    kTotal: entries.reduce((s, e) => s + e.count, 0),
  }
}

// Every combination the Joint Probability panel shows: with three or more groups the full
// set first, then each pair.
export function groupCombos(groups) {
  const pairs = []
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) pairs.push([groups[i], groups[j]])
  }
  return groups.length >= 3 ? [groups, ...pairs] : pairs
}

export const comboKey = combo => combo.map(g => g.id).join('-')

const hasTarget = g => g.targetTurn != null
const need = g => g.need ?? 1

// Runs every simulation the panel needs. Keyed by group id for a group, by comboKey for a
// combo whose groups all have a target turn (its mulligan range), and by `${comboKey}:overview`
// for one where some don't (its no-mulligan per-turn row, simulated because scry can't be
// expressed in the closed form). Groups with no cards are skipped, as is any combo holding one.
export function simulateTargetedOdds({ deckSize: N, cards, groups, scrySources, maxMulligan, goingFirst, additionalDraws }) {
  if (cards.length === 0) return {}
  const result = {}
  const draw = { N, goingFirst, additionalDraws }

  for (const group of groups) {
    if (group.cardNames.length === 0) continue
    const deck = { ...buildMCDeck(N, cards, group.cardNames, group.keepInMulligan, scrySources), ...draw, need: need(group) }
    result[group.id] = hasTarget(group)
      ? { mulliganRange: mcSimMulliganRange({ ...deck, maxM: maxMulligan, targetTurn: group.targetTurn }) }
      : {
          opening: mcSim({ ...deck, M: 0, targetTurn: 0 }),
          turns: TURN_COLS.map(T => mcSim({ ...deck, M: 0, targetTurn: T })),
        }
  }

  for (const combo of groupCombos(groups)) {
    if (combo.some(g => g.cardNames.length === 0)) continue
    const deck = { ...buildMCJointDeckN(N, cards, combo, scrySources), ...draw, needs: combo.map(need) }
    if (combo.every(hasTarget)) {
      result[comboKey(combo)] = mcJointSimMulliganRange({ ...deck, maxM: maxMulligan, targetTurns: combo.map(g => g.targetTurn) })
    } else {
      const atTurn = T => mcJointSimN({ ...deck, M: 0, targetTurns: combo.map(() => T), iters: OVERVIEW_ITERS })
      result[`${comboKey(combo)}:overview`] = { opening: atTurn(0), turns: TURN_COLS.map(atTurn) }
    }
  }

  return result
}

// What a group's card shows: its simulated mulligan range once it has a target turn,
// otherwise the opening-hand and per-turn odds.
export function groupOdds(group, results) {
  const sim = results[group.id]
  if (hasTarget(group)) return { mulliganRange: sim?.mulliganRange ?? null, opening: 0, turns: [] }
  return { mulliganRange: null, opening: sim?.opening ?? 0, turns: sim?.turns ?? TURN_COLS.map(() => 0) }
}

// What a combo's card shows. Without a simulated overview (a group in it has no cards) the
// per-turn row falls back to the closed form, which models neither mulligan nor scry.
export function comboOdds(combo, cards, results, { deckSize, goingFirst, additionalDraws }) {
  const key = comboKey(combo)
  const overview = results[`${key}:overview`]
  if (overview) return { mulliganRange: null, ...overview }
  const ks = combo.map(g => groupCardEntries(g, cards).kTotal)
  return {
    mulliganRange: combo.every(hasTarget) ? (results[key] ?? null) : null,
    opening: jointDrawOddsN(deckSize, ks, 0, 0),
    turns: TURN_COLS.map(T => jointDrawOddsN(deckSize, ks, 0, gameDraws(T, goingFirst, additionalDraws))),
  }
}

// "By Turn 4" when every group shares a target turn, otherwise each group's own; null until
// every group has one.
export function comboTurnLabel(combo) {
  if (!combo.every(hasTarget)) return null
  const firstTurn = combo[0].targetTurn
  return combo.every(g => g.targetTurn === firstTurn)
    ? `By Turn ${firstTurn}`
    : combo.map(g => `${g.name} by T${g.targetTurn}`).join(' · ')
}
