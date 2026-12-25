import { hashSeed, mulberry32, shuffleDeck } from './simDeck'

export const SIM_TURNS = 12  // turns simulated in quest pressure / win turn

// --- Quest Pressure Simulation ---
// Simulates T1-T8 cumulative lore assuming:
//   - Opening hand of 7 (+ additionalDraws, matching this page's convention that
//     Additional Draws is a flat bonus already in hand from turn 1 on), draw 1 per turn
//     (skipped on turn 1 only when going first — matches the Going First/Second toggle)
//   - Ink 1 inkable card per turn (prefer non-questers, then lowest lore)
//   - Play characters + locations greedily (highest lore first) within ink budget
//   - Cards played on turn K can quest starting turn K+1 (they "dry" for one turn)
//   - Locations generate lore passively each turn after played, no characters needed
// Note: scry sources aren't modeled — this sim only plays Characters/Locations, never
// the Action/Item cards scry sources (and other draw effects) would come from.
export function questPressureSim(deckCards, goingFirst, additionalDraws, iterations = 15000) {
  const N = deckCards.length
  if (N === 0) return {
    avgLore: new Array(SIM_TURNS).fill(0), estWinTurn: null,
    loreBands: Array.from({ length: SIM_TURNS }, () => ({ p10: 0, p50: 0, p90: 0 })),
    winTurnCdf: new Array(SIM_TURNS).fill(0), winTurnPmf: new Array(SIM_TURNS).fill(0),
    medianWinTurn: null, neverWinRate: 1,
  }
  const deckFingerprint = new Int32Array(N * 4)
  for (let i = 0; i < N; i++) {
    const c = deckCards[i]
    deckFingerprint[i * 4] = c.cost ?? 0
    deckFingerprint[i * 4 + 1] = c.lore ?? 0
    deckFingerprint[i * 4 + 2] = c.inkwell ? 1 : 0
    deckFingerprint[i * 4 + 3] = c.type === 'Character' ? 1 : c.type === 'Location' ? 2 : 0
  }
  const rng = mulberry32(hashSeed([deckFingerprint, N, goingFirst ? 1 : 0, additionalDraws, iterations]))
  const order = new Uint16Array(N)
  const loreSums = new Float64Array(SIM_TURNS)
  // Per-turn cumulative lore samples (one column per simulated game) for percentile bands.
  const loreSamples = Array.from({ length: SIM_TURNS }, () => new Float32Array(iterations))
  // winTurnCdf[t] = count of games that have reached 20 lore by the end of turn t+1.
  const winTurnCdf = new Float64Array(SIM_TURNS)
  let neverWin = 0

  for (let iter = 0; iter < iterations; iter++) {
    shuffleDeck(order, N, rng)

    // inHand[i] = 1 if card i is in hand. Additional Draws is modeled as already in
    // hand from turn 1, matching gameDraws() elsewhere on this page.
    const openingSize = Math.min(N, 7 + additionalDraws)
    const inHand = new Uint8Array(N)
    for (let i = 0; i < openingSize; i++) inHand[order[i]] = 1
    let deckIdx = openingSize

    let cumLore = 0
    let ink = 0
    // boardLore[i] = lore of a card on the board ready to quest this turn
    const boardLore = []
    // justPlayed: lore values of cards played this turn (quest next turn)
    const justPlayed = []

    for (let t = 0; t < SIM_TURNS; t++) {
      // Draw one card (skip only on T1 when going first — going second still draws T1)
      if (!(goingFirst && t === 0) && deckIdx < N) inHand[order[deckIdx++]] = 1

      // Gain 1 permanent ink token
      ink++

      // Ink the best card: prefer non-questers, then lowest lore among questers
      // Only inkable cards can go to inkwell
      let inkChoice = -1
      let inkScore = Infinity
      for (let i = 0; i < N; i++) {
        if (!inHand[i] || !deckCards[i].inkwell) continue
        const c = deckCards[i]
        const isQuester = c.type === 'Character' || c.type === 'Location'
        const score = (isQuester ? 10000 : 0) + (c.lore ?? 0)
        if (score < inkScore) { inkScore = score; inkChoice = i }
      }
      if (inkChoice !== -1) inHand[inkChoice] = 0

      // Quest with existing board
      for (let i = 0; i < boardLore.length; i++) cumLore += boardLore[i]

      // Move last turn's just-played cards onto board
      for (let i = 0; i < justPlayed.length; i++) boardLore.push(justPlayed[i])
      justPlayed.length = 0

      // Collect playable questers sorted by lore desc, cost asc
      const candidates = []
      for (let i = 0; i < N; i++) {
        if (!inHand[i]) continue
        const c = deckCards[i]
        if ((c.type === 'Character' || c.type === 'Location') && c.cost <= ink) {
          candidates.push(i)
        }
      }
      candidates.sort((a, b) => {
        const la = deckCards[a].lore ?? 0, lb = deckCards[b].lore ?? 0
        if (lb !== la) return lb - la
        return deckCards[a].cost - deckCards[b].cost
      })

      // Greedily play highest-lore cards within ink budget
      let spent = 0
      for (const idx of candidates) {
        const cost = deckCards[idx].cost
        if (spent + cost <= ink) {
          spent += cost
          inHand[idx] = 0
          justPlayed.push(deckCards[idx].lore ?? 0)
        }
      }

      loreSums[t] += cumLore
      loreSamples[t][iter] = cumLore
    }

    // Win turn = first turn this game's cumulative lore reached 20.
    let winTurn = -1
    for (let t = 0; t < SIM_TURNS; t++) {
      if (loreSamples[t][iter] >= 20) { winTurn = t; break }
    }
    if (winTurn === -1) {
      neverWin++
    } else {
      // CDF: a game that wins on turn winTurn has also "won by" every later turn.
      for (let t = winTurn; t < SIM_TURNS; t++) winTurnCdf[t]++
    }
  }

  const avgLore = Array.from(loreSums).map(v => v / iterations)
  // Percentile bands per turn: sort each turn's samples and read off p10/p50/p90.
  // TypedArray.sort is numeric by default, so no comparator is needed.
  const loreBands = loreSamples.map(samples => {
    const sorted = samples.slice().sort()
    const at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
    return { p10: at(0.10), p50: at(0.50), p90: at(0.90) }
  })
  // Cumulative P(reached 20 lore by turn t) and the per-turn marginal P(win on turn t).
  const winTurnCdfArr = Array.from(winTurnCdf).map(c => c / iterations)
  const winTurnPmf = winTurnCdfArr.map((p, t) => p - (t > 0 ? winTurnCdfArr[t - 1] : 0))
  const neverWinRate = neverWin / iterations
  // Median win turn: first turn where the cumulative win probability reaches 50%.
  const medianIdx = winTurnCdfArr.findIndex(p => p >= 0.5)
  const medianWinTurn = medianIdx === -1 ? null : medianIdx + 1
  // Estimated turn to reach 20 lore (first turn where avg >= 20, or null)
  const estWinTurn = avgLore.findIndex(v => v >= 20)
  return {
    avgLore,
    estWinTurn: estWinTurn === -1 ? null : estWinTurn + 1,
    loreBands,
    winTurnCdf: winTurnCdfArr,
    winTurnPmf,
    medianWinTurn,
    neverWinRate,
  }
}
