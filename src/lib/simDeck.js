// Seeded randomness and the shuffle / mulligan-pool steps every deck simulation shares
// (monteCarloSim.js, consistencySim.js, questPressureSim.js).

// Deterministic seeding: every sim hashes its own inputs into a seed instead of pulling
// from the shared Math.random() stream. Without this, re-rendering the exact same
// deck/config reruns the simulation with a fresh random sample every time, so two visually
// identical configs (or the same config recomputed twice) can show different — sometimes
// even order-flipped — percentages purely from sampling noise, which reads as a bug.
export function hashSeed(parts) {
  let h = 0x811c9dc5
  for (const p of parts) {
    if (ArrayBuffer.isView(p)) {
      for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p[i], 16777619)
    } else {
      h = Math.imul(h ^ (p | 0), 16777619)
    }
    h = Math.imul(h ^ 0xff, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Fisher-Yates over the first `n` entries of `arr`, in place.
export function shuffle(arr, n, rng) {
  for (let i = n - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t
  }
}

// Reset to identity before shuffling so the n-th deal is identical across configurations.
export function shuffleDeck(order, N, rng) {
  for (let i = 0; i < N; i++) order[i] = i
  shuffle(order, N, rng)
}

// The undrawn deck behind a 7-card opening hand, shuffled into `pool`: mulligan
// replacements are its first cards, so a card just sent back can't be its own replacement.
// Returns the pool's size.
export function drawPool(pool, order, N, rng) {
  const poolSize = N - 7
  for (let i = 0; i < poolSize; i++) pool[i] = order[7 + i]
  shuffle(pool, poolSize, rng)
  return poolSize
}

// After `sent` replacements came off the top of `pool`, the cards sent back (the first
// `sent` entries of `sentBack`) rejoin what is still undrawn and the pool is reshuffled,
// as the deck is before turn 1. The pool keeps its size.
export function rejoinPool(pool, poolSize, sent, sentBack, rng) {
  const remaining = poolSize - sent
  for (let i = 0; i < remaining; i++) pool[i] = pool[sent + i]
  for (let i = 0; i < sent; i++) pool[remaining + i] = sentBack[i]
  shuffle(pool, poolSize, rng)
}
