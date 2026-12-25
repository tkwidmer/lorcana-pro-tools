// Opening-hand consistency simulations for the Deck Insights tiles: Curve Probability and
// the two Brickability risks.
import { hashSeed, mulberry32, shuffleDeck, drawPool, rejoinPool } from './simDeck'

// For each turn T1-T8: P(have at least one card with cost ≤ T in hand).
// Accounts for mulligan: keeps playable cards, sends back up to maxMulligan non-playable ones.
// When no playable card is in opening hand, sends back min(maxMulligan, 7) cards and redraws.
export function curveProbMC(deckCosts, N, maxMulligan, goingFirst, additionalDraws, iterations = 20000) {
  const rng = mulberry32(hashSeed([deckCosts, N, maxMulligan, goingFirst ? 1 : 0, additionalDraws, iterations]))
  const hits = new Int32Array(8)
  const order = new Int32Array(N)
  const pool = new Int32Array(N)

  for (let iter = 0; iter < iterations; iter++) {
    shuffleDeck(order, N, rng)

    for (let ti = 0; ti < 8; ti++) {
      const T = ti + 1
      const extraDraws = Math.min(
        (goingFirst ? Math.max(0, T - 1) : T) + additionalDraws,
        N - 7
      )

      // Check opening hand
      let handHas = false
      for (let i = 0; i < 7; i++) {
        if (deckCosts[order[i]] <= T) { handHas = true; break }
      }
      if (handHas) { hits[ti]++; continue }

      // No playable card in hand — mulligan if allowed
      if (maxMulligan === 0) {
        // No mulligan: check extra draws only
        let found = false
        for (let i = 7; i < 7 + extraDraws && i < N; i++) {
          if (deckCosts[order[i]] <= T) { found = true; break }
        }
        if (found) hits[ti]++
        continue
      }

      // Send back min(maxMulligan, 7) non-playable hand cards (all hand cards are
      // non-playable here). Replacements are drawn from the still-undrawn deck only —
      // a card just sent back can't be its own replacement. It rejoins the deck
      // (shuffled in, since the deck is reshuffled before turn 1) for the extraDraws
      // that follow, so it's fair game again from then on.
      const toSend = Math.min(maxMulligan, 7)
      const poolSize = drawPool(pool, order, N, rng)

      let found = false
      for (let i = 0; i < toSend; i++) {
        if (deckCosts[pool[i]] <= T) { found = true; break }
      }

      if (!found && extraDraws > 0) {
        // Sent-back cards rejoin the deck, shuffled together with what's still undrawn.
        rejoinPool(pool, poolSize, toSend, order, rng)
        for (let i = 0; i < extraDraws && i < poolSize; i++) {
          if (deckCosts[pool[i]] <= T) { found = true; break }
        }
      }
      if (found) hits[ti]++
    }
  }

  return Array.from(hits).map(h => h / iterations)
}

// P(3+ non-inkable cards in opening hand even after mulliganing excess non-inkables).
// Strategy: if hand has 3+ non-inkable, send back non-inkable cards (up to maxMulligan).
export function uninkableRiskMC(deckInkable, N, maxMulligan, iterations = 20000) {
  const rng = mulberry32(hashSeed([deckInkable, N, maxMulligan, iterations]))
  const order = new Int32Array(N)
  const pool = new Int32Array(N)
  let hits = 0

  for (let iter = 0; iter < iterations; iter++) {
    shuffleDeck(order, N, rng)

    // Count non-inkables in opening hand
    let nonInk = 0
    for (let i = 0; i < 7; i++) if (!deckInkable[order[i]]) nonInk++

    if (nonInk < 3) continue
    if (maxMulligan === 0) { hits++; continue }

    // Send back non-inkable cards (up to maxMulligan); replacements are drawn from the
    // still-undrawn deck only — a card just sent back can't be its own replacement.
    let sent = 0
    for (let i = 0; i < 7; i++) {
      if (sent >= maxMulligan) break
      if (!deckInkable[order[i]]) sent++
    }
    const pi = drawPool(pool, order, N, rng)

    // Final hand = original hand minus sent non-inkables + sent replacements from pool
    let newNonInk = nonInk - sent // non-inkables kept from original hand
    for (let i = 0; i < sent && i < pi; i++) {
      if (!deckInkable[pool[i]]) newNonInk++
    }

    if (newNonInk >= 3) hits++
  }

  return hits / iterations
}

// P(no card with cost ≤ threshold in opening hand even after mulliganing non-playable cards).
// Used for Brickability dead draw risk.
export function deadDrawRiskMC(deckCosts, N, threshold, maxMulligan, iterations = 20000) {
  const rng = mulberry32(hashSeed([deckCosts, N, threshold, maxMulligan, iterations]))
  const order = new Int32Array(N)
  const pool = new Int32Array(N)
  let misses = 0

  for (let iter = 0; iter < iterations; iter++) {
    shuffleDeck(order, N, rng)

    // Check opening hand
    let hasPlayable = false
    for (let i = 0; i < 7; i++) {
      if (deckCosts[order[i]] <= threshold) { hasPlayable = true; break }
    }
    if (hasPlayable) continue
    if (maxMulligan === 0) { misses++; continue }

    // All hand cards are non-playable — send back up to maxMulligan; replacements are drawn
    // from the still-undrawn deck only, never from the cards just sent back.
    const toSend = Math.min(maxMulligan, 7)
    const pi = drawPool(pool, order, N, rng)

    // Draw replacements only (opening hand, no subsequent turn draws)
    let found = false
    for (let i = 0; i < toSend && i < pi; i++) {
      if (deckCosts[pool[i]] <= threshold) { found = true; break }
    }
    if (!found) misses++
  }

  return misses / iterations
}
