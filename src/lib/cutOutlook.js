// Cut Outlook: what a win, a draw and a loss in the round being played each
// do to one player's chance of finishing inside the Top 8, 16, 32 and 64.
// A simulation of the Swiss rounds still to play, from the reported matches
// and the round's real pairings, ranked with Play Hub's own tiebreakers.
// Design: docs/superpowers/specs/2026-12-20-cut-outlook-design.md
import { matchResultForPlayer, swissStats, tiebreakers } from './tournamentApi'

const LINES = [8, 16, 32, 64]
const RUN_BUDGET = 400000 // simulated player-rounds per result

// Share of last-round tables that drew, by the standings going into the round.
// Measured 2026-12-20 on the Tournament History archive (132 events with a top
// cut and 4+ Swiss rounds; the query is in the design doc's appendix).
const LAST_ROUND_DRAW_RATE = { bothLocked: 0.806, oneLocked: 0.343, bothInside: 0.153, other: 0.046 }
// Earlier rounds, every table: 2.4% of 126,890 matches. An event's own rate is
// shrunk toward it with the weight of 100 matches.
const EARLY_DRAW_PRIOR = { draws: 2.4, matches: 100 }

// Out of the event: dropped, or cut after an earlier phase (a DLC's Day 1).
const stillIn = (e) => !['DROPPED', 'ELIMINATED'].includes(e.user_event_status?.registration_status)

// The draw class of a last-round table from both players' match points going
// into the round. `atLeast(x)` counts the players still in on x points or
// more. Taking the draw puts a player on p + 1; they are locked when fewer
// than `cut` others can finish strictly above that: everyone on p - 1 or more,
// less the player, and less the opponent unless the opponent is already ahead.
export function drawClass(p1, p2, atLeast, cut) {
  if (!cut) return 'other'
  const locked = (p, opp) => atLeast(p - 1) - 1 - (opp >= p - 1 && opp <= p ? 1 : 0) < cut
  const inside = (p) => atLeast(p + 1) < cut
  const l1 = locked(p1, p2)
  const l2 = locked(p2, p1)
  if (l1 && l2) return 'bothLocked'
  if (l1 || l2) return 'oneLocked'
  return inside(p1) && inside(p2) ? 'bothInside' : 'other'
}

// The same data gives the same numbers: seeded from the event, the round, the
// player and how many results are in.
function hash(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
function mulberry32(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const atLeastOf = (points) => {
  const sorted = [...points].sort((a, b) => b - a)
  return (x) => {
    let lo = 0
    let hi = sorted.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sorted[mid] >= x) lo = mid + 1
      else hi = mid
    }
    return lo
  }
}

export function cutOutlook({ standings, matches, structure, playerId }) {
  if (!standings?.length || !matches || !structure) return null
  if (structure.activePhaseType !== 'SWISS' || structure.activePhaseName !== structure.lastSwissPhaseName) return null
  const me = standings.find((e) => e.player.id === playerId)
  if (!me || !stillIn(me)) return null

  const round = structure.activeRoundNumber
  const totalRounds = structure.totalSwissRounds
  const cut = structure.topCutSize ?? null
  const swiss = matches.filter((m) => !structure.eliminationPhaseNames.includes(m.phase_name))
  const pairOf = (m) => m.player_match_relationships.map((r) => r.player.id)
  const isOpen = (m) => m.player_match_relationships.length === 2 && matchResultForPlayer(m, pairOf(m)[0]).result === 'IN PROGRESS'
  const open = swiss.filter((m) => m.round_number === round && isOpen(m))
  if (!open.length && round >= totalRounds) return null

  const active = standings.filter(stillIn).map((e) => e.player.id)
  const ids = standings.map((e) => e.player.id)
  const base = swissStats(ids, swiss)

  // The round whose result is asked about: the one in progress while it has
  // open matches, the next one once they are all in.
  const paired = open.length > 0
  const askedRound = paired ? round : round + 1
  const myMatch = open.find((m) => pairOf(m).includes(playerId))
  const results = !paired || myMatch ? ['win', 'draw', 'loss'] : ['in']

  const decided = swiss.filter((m) => m.player_match_relationships.length === 2 && !isOpen(m) && !m.match_is_loss)
  const drawn = decided.filter((m) => matchResultForPlayer(m, pairOf(m)[0]).result === 'DRAW').length
  const earlyRate = (drawn + EARLY_DRAW_PRIOR.draws) / (decided.length + EARLY_DRAW_PRIOR.matches)
  const wins = decided.length - drawn
  const sweeps = decided.filter((m) => m.winning_player != null && !m.games_won_by_loser).length
  const sweepShare = (sweeps + 1) / (wins + 2)

  // Open tables of the round in progress, each with its chance of a draw.
  const openTables = (() => {
    if (round < totalRounds) return open.map((m) => ({ pair: pairOf(m), rate: earlyRate }))
    const before = swissStats(ids, swiss.filter((m) => m.round_number < round))
    const atLeast = atLeastOf(active.map((id) => before.get(id).points))
    return open.map((m) => {
      const pair = pairOf(m)
      return { pair, rate: LAST_ROUND_DRAW_RATE[drawClass(before.get(pair[0]).points, before.get(pair[1]).points, atLeast, cut)] }
    })
  })()

  // One simulated finish: the player's rank and final record. `forced` fixes
  // the asked round's result for them; `natural` is what the dice had for it.
  function finish(forced, rng) {
    // Only players still in play on; everyone else's record is shared, and so
    // is each player's set of past opponents until a tiebreaker needs it.
    const stats = new Map(base)
    for (const id of active) stats.set(id, { ...base.get(id), added: [] })
    let natural = null
    const withOpponents = (id) => {
      const s = stats.get(id)
      if (s.added.length) { s.opponents = new Set([...s.opponents, ...s.added]); s.added = [] }
      return tiebreakers(stats, id)
    }
    const play = (a, b, rate, forcedHere) => {
      const u = rng()
      const v = rng()
      const sa = stats.get(a)
      const sb = stats.get(b)
      sa.added.push(b)
      sb.added.push(a)
      let outcome = u < rate ? 'draw' : u < rate + (1 - rate) / 2 ? 'a' : 'b'
      if (forcedHere) natural = outcome === 'draw' ? 'draw' : (outcome === 'a') === (a === playerId) ? 'win' : 'loss'
      if (forcedHere && forced) outcome = forced === 'draw' ? 'draw' : (forced === 'win') === (a === playerId) ? 'a' : 'b'
      if (outcome === 'draw') {
        // 1-1-1, the usual score of a drawn match on Play Hub.
        for (const s of [sa, sb]) { s.points += 1; s.d += 1; s.gamePoints += 4; s.games += 3 }
        return
      }
      const [w, l] = outcome === 'a' ? [sa, sb] : [sb, sa]
      const loserGames = v < sweepShare ? 0 : 1
      w.points += 3; w.w += 1; w.gamePoints += 6; w.games += 2 + loserGames
      l.l += 1; l.gamePoints += 3 * loserGames; l.games += 2 + loserGames
    }

    for (const { pair, rate } of openTables) play(pair[0], pair[1], rate, forced !== 'in' && paired && pair.includes(playerId))
    for (let r = round + 1; r <= totalRounds; r++) {
      // Swiss: by points, shuffled within a points group, neighbours paired.
      // ponytail: no rematch avoidance; add it if finishes look off against real events.
      const order = active.map((id) => ({ id, points: stats.get(id).points, key: rng() }))
        .sort((x, y) => y.points - x.points || x.key - y.key)
      const asked = r === askedRound && !paired
      if (asked && order.length % 2 && order.at(-1).id === playerId) order.splice(-2, 2, order.at(-1), order.at(-2))
      const atLeast = r === totalRounds ? atLeastOf(order.map((o) => o.points)) : null
      for (let i = 0; i + 1 < order.length; i += 2) {
        const [x, y] = [order[i], order[i + 1]]
        const rate = atLeast ? LAST_ROUND_DRAW_RATE[drawClass(x.points, y.points, atLeast, cut)] : earlyRate
        play(x.id, y.id, rate, asked && (x.id === playerId || y.id === playerId))
      }
      if (order.length % 2) {
        const s = stats.get(order.at(-1).id)
        s.points += 3; s.w += 1; s.gamePoints += 6; s.games += 2
      }
    }

    // Rank among the players still in: points, then OMW, GW, OGW.
    const myPoints = stats.get(playerId).points
    let mine = null
    let rank = 1
    for (const id of active) {
      if (id === playerId) continue
      const points = stats.get(id).points
      if (points > myPoints) rank++
      else if (points === myPoints) {
        mine ??= withOpponents(playerId)
        const t = withOpponents(id)
        if ((t.omw - mine.omw || t.gw - mine.gw || t.ogw - mine.ogw) > 0) rank++
      }
    }
    const { w, l, d } = stats.get(playerId)
    return { rank, points: myPoints, record: `${w}-${l}-${d}`, natural }
  }

  // Sized to stay near a quarter of a second: the work grows with the players
  // and the rounds still to play.
  const roundsToPlay = totalRounds - round + (paired ? 1 : 0)
  const runs = Math.min(4000, Math.max(250, Math.round(RUN_BUDGET / (active.length * roundsToPlay))))
  const seed = hash(`${structure.eventId}:${round}:${playerId}:${decided.length}`)
  const lines = [...new Set([...LINES, ...(cut ? [cut] : [])])].filter((n) => n < active.length).sort((a, b) => a - b)
  // The same random stream for each result, so the rows differ by it alone.
  const simulate = (forced) => Array.from({ length: runs }, (_, i) => finish(forced, mulberry32(seed + i)))
  const chanceOf = (sims) => Object.fromEntries(lines.map((n) => [n, sims.filter((x) => x.rank <= n).length / sims.length]))
  const sims = Object.fromEntries(results.map((result) => [result, simulate(result === 'in' ? null : result)]))
  const rows = results.map((result) => {
    const ranks = sims[result].map((x) => x.rank).sort((a, b) => a - b)
    return { result, chance: chanceOf(sims[result]), finish: [ranks[Math.floor(runs * 0.1)], ranks[Math.ceil(runs * 0.9) - 1]] }
  })

  // With nothing fixed: the chance of each line, and the final record it takes.
  // The forced runs share one random stream, so run i with nothing fixed is the
  // forced run i of the result the dice had for it: no extra simulation.
  // `needs[n]` is the worst record that makes Top n at least half the time, or
  // the best record seen when none does, with its chance. Records seen in under
  // 1% of the runs are too thin to read.
  const unforced = sims.in ?? sims.win.map((x, i) => sims[x.natural][i])
  const byRecord = new Map()
  for (const x of unforced) byRecord.set(x.record, [...(byRecord.get(x.record) ?? []), x])
  const records = [...byRecord].filter(([, sims]) => sims.length >= Math.max(10, runs / 100))
    .map(([record, sims]) => ({ record, points: sims[0].points, chance: chanceOf(sims) }))
    .sort((a, b) => a.points - b.points)
  const needs = Object.fromEntries(lines.map((n) => {
    const r = records.find((x) => x.chance[n] >= 0.5) ?? records.at(-1)
    return [n, r ? { record: r.record, chance: r.chance[n] } : null]
  }))

  const opponent = myMatch?.player_match_relationships.find((r) => r.player.id !== playerId)
  return {
    roundNumber: askedRound,
    totalRounds,
    paired,
    opponentName: opponent?.user_event_status?.best_identifier ?? null,
    runs,
    lines,
    cutLine: cut,
    rows,
    overall: chanceOf(unforced),
    needs,
  }
}
