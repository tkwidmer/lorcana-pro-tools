// --- Monte Carlo simulation ---
// Used for group/joint calculations to accurately model keepInMulligan and scry effects.
import { hashSeed, mulberry32, shuffleDeck, drawPool, rejoinPool } from './simDeck'

// Iteration count for the group / joint mulligan ranges — the numbers people actually make
// deck decisions on. Standard error is sqrt(p(1-p)/n), so 25k puts it near 0.3 points at
// p=0.5. Raising this is bounded by the joint panel: combos grow quadratically with group
// count (3 groups = 3 groups + 3 pairs + 1 full intersection), so the worst realistic case
// costs ~8x a single group. Batching the mulligan levels onto shared deals (see
// mcSimMulliganRange) is what made this increase affordable.
const MC_ITERS = 25000

// Build typed arrays for an N-group joint simulation.
// scrySourceList entries may carry `mulliganMode`: 'keep' forces that scry card to never be
// sent back on mulligan, 'mulligan' forces it to always be sent back (overriding the default
// heuristic, which only keeps it if it happens to also be a target); 'default'/unset leaves
// the normal mulligan logic (keeps/targets) in charge of that card.
export function buildMCJointDeckN(N, cards, groupList, scrySourceList) {
  const sets = groupList.map(g => new Set(g.cardNames))
  const scryByName = new Map()
  // How many copies are in the deck comes from the deck list itself, not from the scry
  // source entry — the entry only says how that named card behaves.
  for (const s of scrySourceList) {
    if (s.name && s.lookAt > 0) scryByName.set(s.name, s)
  }
  const targets = groupList.map(() => new Uint8Array(N))
  const keeps = groupList.map(() => new Uint8Array(N)) // target && keepInMulligan, or a scry source set to Keep
  const scryLookAt = new Uint8Array(N)
  const scryKeep = new Uint8Array(N) // max cards actually kept from that scry (rest are bottomed)
  const scryCost = new Uint8Array(N) // ink cost to cast — the scry can't fire before you can afford it
  const scryForceMulligan = new Uint8Array(N)
  let pos = 0
  for (const card of cards) {
    const s = scryByName.get(card.name)
    const count = Math.min(card.count, N - pos)
    for (let i = 0; i < count; i++) {
      for (let gi = 0; gi < groupList.length; gi++) {
        const t = sets[gi].has(card.name)
        targets[gi][pos] = t ? 1 : 0
        keeps[gi][pos] = ((t && groupList[gi].keepInMulligan) || s?.mulliganMode === 'keep') ? 1 : 0
      }
      scryLookAt[pos] = s ? s.lookAt : 0
      scryKeep[pos] = s ? Math.max(1, Math.min(s.keep || s.lookAt, s.lookAt)) : 0
      scryCost[pos] = s ? Math.max(1, s.cost || 1) : 0
      scryForceMulligan[pos] = s?.mulliganMode === 'mulligan' ? 1 : 0
      pos++
    }
  }
  return { targets, keeps, scryLookAt, scryKeep, scryCost, scryForceMulligan }
}

// Build typed arrays for a single group simulation: the one-group case of the joint deck.
export function buildMCDeck(N, cards, targetNames, keepInMulligan, scrySourceList) {
  const { targets, keeps, ...scry } = buildMCJointDeckN(N, cards, [{ cardNames: targetNames, keepInMulligan }], scrySourceList)
  return { isTarget: targets[0], isKeep: keeps[0], ...scry }
}

// How many cards you draw on a given turn. Additional Draws are modeled as extra cards
// arriving on turn 1 (matching questPressureSim's "already in hand" convention), and going
// first costs you the turn-1 draw. Summed over turns 1..targetTurn this equals
// gameDraws(targetTurn) in targetedOdds.js, so totals stay consistent with the closed-form
// drawOdds math.
function drawsOnTurn(turn, goingFirst, additionalDraws) {
  if (turn !== 1) return 1
  return (goingFirst ? 0 : 1) + additionalDraws
}

// Evaluates ONE already-shuffled deal for a single mulligan count, returning whether every
// group's goal was met. Split out of the simulation loop so a whole mulligan range can reuse
// one shuffle — see mcSimMulliganRange. `order` must already be shuffled; the fields of
// `scratch` are buffers reused across calls (cnt/found are reset here).
//
// This models an actual hand rather than a flat sequence of draws, which matters for scry:
// a scry source is playable from your OPENING HAND, not just when you happen to topdeck it.
// Each turn we draw, then play any scry sources in hand we can afford (1 ink per turn, spent
// down as we play), reveal `lookAt` cards, keep up to `scryKeep` of the ones we're looking
// for, and bottom the rest so they're out of reach of subsequent draws. Groups are disjoint,
// so a scry-revealed card matches at most one group; if more useful cards are revealed than
// `scryKeep` allows, only the first `scryKeep` (in reveal order) are kept.
//
// Mulligan: cards are sent back only when the opener didn't already satisfy the goal.
// `keeps` cards are never sent back (group "always keep", or a scry source set to Keep), and
// a group that needs more than one copy keeps its partial progress; `scryForceMulligan`
// cards are always sent back even if some other rule would keep them.
//
// Replacements are drawn from the still-undrawn deck only — a card just sent back can't be
// part of its own replacement draw. It rejoins the deck (shuffled in, since the deck is
// reshuffled before turn 1) for subsequent turns, so it's fair game again from then on.
function evaluateJointDeal(d, N, M, needs, targetTurns, goingFirst, additionalDraws, order, scratch, rngPool) {
  const { targets, keeps, scryLookAt, scryKeep, scryCost, scryForceMulligan } = d
  const { pool, hand, sentBuf, cnt, found } = scratch
  const G = targets.length
  const lastTurn = Math.max(...targetTurns)

  cnt.fill(0)
  let handN = 0
  for (let i = 0; i < 7; i++) {
    const c = order[i]
    hand[handN++] = c
    for (let gi = 0; gi < G; gi++) if (targets[gi][c]) cnt[gi]++
  }
  let allFound = true
  for (let gi = 0; gi < G; gi++) {
    found[gi] = cnt[gi] >= needs[gi] ? 1 : 0
    if (!found[gi]) allFound = false
  }

  // The zone we draw from: the undrawn deck, or the reshuffled pool after a mulligan.
  let deck = order
  let deckLen = N
  let dp = 7

  if (!allFound && M > 0) {
    const poolSize = drawPool(pool, order, N, rngPool)

    let sent = 0
    let kept = 0
    for (let i = 0; i < handN; i++) {
      const c = hand[i]
      let keepThis = false
      for (let gi = 0; gi < G; gi++) {
        if (keeps[gi][c] || (needs[gi] > 1 && cnt[gi] < needs[gi] && targets[gi][c])) { keepThis = true; break }
      }
      if (scryForceMulligan[c]) keepThis = false
      if (!keepThis && sent < M) { sentBuf[sent++] = c }
      else hand[kept++] = c
    }
    handN = kept

    // Replacements: the first `sent` cards of the shuffled undrawn deck.
    for (let i = 0; i < sent; i++) {
      const c = pool[i]
      hand[handN++] = c
      for (let gi = 0; gi < G; gi++) {
        if (!found[gi] && targets[gi][c]) { cnt[gi]++; if (cnt[gi] >= needs[gi]) found[gi] = 1 }
      }
    }
    allFound = true
    for (let gi = 0; gi < G; gi++) if (!found[gi]) allFound = false

    rejoinPool(pool, poolSize, sent, sentBuf, rngPool)
    deck = pool
    deckLen = poolSize
    dp = 0
  }

  for (let turn = 1; turn <= lastTurn && !allFound; turn++) {
    let draws = drawsOnTurn(turn, goingFirst, additionalDraws)
    while (draws > 0 && dp < deckLen) {
      const c = deck[dp++]
      hand[handN++] = c
      for (let gi = 0; gi < G; gi++) {
        if (!found[gi] && turn <= targetTurns[gi] && targets[gi][c]) {
          cnt[gi]++; if (cnt[gi] >= needs[gi]) found[gi] = 1
        }
      }
      draws--
    }
    allFound = true
    for (let gi = 0; gi < G; gi++) if (!found[gi]) allFound = false
    if (allFound) break

    // Play every scry source in hand this turn's ink can pay for.
    let ink = turn
    let i = 0
    while (i < handN && !allFound) {
      const c = hand[i]
      if (scryLookAt[c] === 0 || scryCost[c] > ink) { i++; continue }
      ink -= scryCost[c]
      hand[i] = hand[--handN] // playing it removes it from hand; re-check this slot
      const look = Math.min(scryLookAt[c], deckLen - dp)
      const cap = scryKeep[c]
      let taken = 0
      for (let s = 0; s < look && taken < cap; s++) {
        const sc = deck[dp + s]
        for (let gi = 0; gi < G; gi++) {
          if (!found[gi] && turn <= targetTurns[gi] && targets[gi][sc]) {
            cnt[gi]++; taken++
            if (cnt[gi] >= needs[gi]) found[gi] = 1
            break
          }
        }
      }
      dp += look // whatever we didn't keep goes to the bottom
      allFound = true
      for (let gi = 0; gi < G; gi++) if (!found[gi]) allFound = false
    }
  }
  return allFound
}

// Runs `iters` deals and counts, for each mulligan count in `mLevels`, the deals that met
// every group's goal. All levels are evaluated against the same shuffled deal.
//
// Common random numbers: the seed depends only on deck size, so every configuration of the
// same deck is evaluated against the SAME sequence of shuffles. Toggling an option that has
// no mechanical effect then returns a bit-identical number instead of resampling and
// wobbling by ~1%, and a real effect shows up as a clean differential rather than being
// buried in sampling noise. (seedOffset exists only so tests can resample the same
// configuration to separate genuine bias from one unlucky draw.)
function countJointHits(mLevels, {
  targets, keeps, scryLookAt, scryKeep, scryCost, scryForceMulligan,
  N, targetTurns, needs, goingFirst = false, additionalDraws = 0,
  iters = MC_ITERS, seedOffset = 0,
}) {
  const d = { targets, keeps, scryLookAt, scryKeep, scryCost, scryForceMulligan }
  const rngDeck = mulberry32(hashSeed([N, seedOffset]))
  const rngPool = mulberry32(hashSeed([N, 1, seedOffset]))
  const order = new Int32Array(N)
  const scratch = {
    pool: new Int32Array(N),
    hand: new Int32Array(N),
    sentBuf: new Int32Array(7),
    cnt: new Int32Array(targets.length),
    found: new Uint8Array(targets.length),
  }
  const hits = new Int32Array(mLevels.length)
  for (let iter = 0; iter < iters; iter++) {
    shuffleDeck(order, N, rngDeck)
    for (let li = 0; li < mLevels.length; li++) {
      if (evaluateJointDeal(d, N, mLevels[li], needs, targetTurns, goingFirst, additionalDraws, order, scratch, rngPool)) hits[li]++
    }
  }
  return Array.from(hits, h => h / iters)
}

const mulliganLevels = maxM => Array.from({ length: maxM + 1 }, (_, m) => m)

// A single group is the one-group case of the joint simulation.
function asJoint({ isTarget, isKeep, need = 1, targetTurn = 0, ...rest }) {
  return { ...rest, targets: [isTarget], keeps: [isKeep], needs: [need], targetTurns: [targetTurn] }
}

// P(find ≥needs[i] of group i by turn targetTurns[i], for EVERY group, with an M-card mulligan).
export function mcJointSimN({ M, ...config }) {
  return countJointHits([M], config)[0]
}

// The same for EVERY mulligan count 0..maxM, from a single pass.
// The mulligan levels differ only in how many cards go back, so they can share one shuffled
// deal per iteration instead of reshuffling the same deck eight times — shuffling is ~2/3 of
// a simulation's cost, so this pays for a much higher iteration count at the same wall time.
// It also means the whole Mull 0..7 row is measured against identical deals, which removes
// the independent per-column noise that could make the curve read as non-monotonic.
export function mcJointSimMulliganRange({ maxM, ...config }) {
  return countJointHits(mulliganLevels(maxM), config).map((p, m) => ({ m, p }))
}

// P(find ≥need targets by end of turn `targetTurn`, with an M-card mulligan).
export function mcSim(config) {
  return mcJointSimN(asJoint(config))
}

// P(find ≥need targets) for EVERY mulligan count 0..maxM — see mcJointSimMulliganRange.
export function mcSimMulliganRange(config) {
  return mcJointSimMulliganRange(asJoint(config))
}
