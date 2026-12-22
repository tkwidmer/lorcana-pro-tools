// Cut Outlook: what a win, a draw and a loss in the round being played each
// do to one player's chance of finishing inside the Top 8, 16, 32 and 64
// (cutOutlook()), and where each of those lines will land for the whole room
// (cutForecast()). Both run one simulation of the Swiss rounds still to play
// (swissSim()), from the reported matches and the round's real pairings.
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

// The lines to report: 8, 16, 32, 64 and the event's cut, those smaller than
// the room. `tied` holds the lines that take everyone level on points with
// their last seat: structure.tiedLine, a DLC's Top 32.
function linesOf(structure, players) {
  const cut = structure.topCutSize ?? null
  return {
    lines: [...new Set([...LINES, ...(cut ? [cut] : [])])].filter((n) => n < players).sort((a, b) => a - b),
    tied: new Set(structure.tiedLine ? [structure.tiedLine] : []),
  }
}

// The simulation both exports share: null unless the event is in its last
// Swiss phase with a round still to finish. `run(rng, playerId, forced)` plays
// the rounds left once and returns every player's record; with a player, the
// asked round's result is `forced` for them and `natural` is what the dice had.
// `mustDraw` is a set of open tables (their first player's id) taken as drawn.
function swissSim({ standings, matches, structure }) {
  if (!standings?.length || !matches || !structure) return null
  if (structure.activePhaseType !== 'SWISS' || structure.activePhaseName !== structure.lastSwissPhaseName) return null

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

  function run(rng, playerId = null, forced = null, mustDraw = null) {
    // Only players still in play on; everyone else's record is shared, and so
    // is each player's set of past opponents until a tiebreaker needs it.
    const stats = new Map(base)
    for (const id of active) stats.set(id, { ...base.get(id), added: [] })
    let natural = null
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

    for (const { pair, rate } of openTables) play(pair[0], pair[1], mustDraw?.has(pair[0]) ? 1 : rate, paired && pair.includes(playerId))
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
    return { stats, natural }
  }

  // Sized to stay near a quarter of a second: the work grows with the players
  // and the rounds still to play.
  const roundsToPlay = totalRounds - round + (paired ? 1 : 0)
  const runs = Math.min(4000, Math.max(250, Math.round(RUN_BUDGET / (active.length * roundsToPlay))))
  // The same data gives the same numbers: `who` is the player, or the room.
  const seedFor = (who) => hash(`${structure.eventId}:${round}:${who}:${decided.length}`)
  return { round, totalRounds, cut, swiss, ids, open, pairOf, active, paired, askedRound, runs, seedFor, run, ...linesOf(structure, active.length) }
}

export function cutOutlook({ standings, matches, structure, playerId }) {
  const sim = swissSim({ standings, matches, structure })
  if (!sim) return null
  const me = standings.find((e) => e.player.id === playerId)
  if (!me || !stillIn(me)) return null
  const { totalRounds, cut, open, pairOf, active, paired, askedRound, runs, lines, tied } = sim

  const myMatch = open.find((m) => pairOf(m).includes(playerId))
  const results = !paired || myMatch ? ['win', 'draw', 'loss'] : ['in']

  // One simulated finish: the player's rank and final record. `pointsRank`
  // counts only the players on more points: the rank a tied line reads.
  function finish(forced, rng) {
    const { stats, natural } = sim.run(rng, forced === 'in' ? null : playerId, forced === 'in' ? null : forced)
    const withOpponents = (id) => {
      const s = stats.get(id)
      if (s.added.length) { s.opponents = new Set([...s.opponents, ...s.added]); s.added = [] }
      return tiebreakers(stats, id)
    }
    // Rank among the players still in: points, then OMW, GW, OGW.
    const myPoints = stats.get(playerId).points
    let mine = null
    let rank = 1
    let pointsRank = 1
    for (const id of active) {
      if (id === playerId) continue
      const points = stats.get(id).points
      if (points > myPoints) { rank++; pointsRank++ }
      else if (points === myPoints) {
        mine ??= withOpponents(playerId)
        const t = withOpponents(id)
        if ((t.omw - mine.omw || t.gw - mine.gw || t.ogw - mine.ogw) > 0) rank++
      }
    }
    const { w, l, d } = stats.get(playerId)
    return { rank, pointsRank, points: myPoints, record: `${w}-${l}-${d}`, natural }
  }

  const seed = sim.seedFor(playerId)
  // The same random stream for each result, so the rows differ by it alone.
  const simulate = (forced) => Array.from({ length: runs }, (_, i) => finish(forced, mulberry32(seed + i)))
  const chanceOf = (sims) => Object.fromEntries(lines.map((n) => [n, sims.filter((x) => (tied.has(n) ? x.pointsRank : x.rank) <= n).length / sims.length]))
  const sims = Object.fromEntries(results.map((result) => [result, simulate(result)]))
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
    tied: [...tied],
    cutLine: cut,
    rows,
    overall: chanceOf(unforced),
    needs,
    // The ID check for this player's table, while it is still playing the last round.
    ids: myMatch && sim.round === totalRounds
      ? Object.fromEntries(Object.entries(idCheck(sim, playerId)).map(([n, check]) => [n, { ...check, mustDraw: undefined }]))
      : null,
  }
}

// A draw reported this soon after pairings is taken as intentional, whatever
// Play Hub's flag says: tables that agree a draw at the start often report it
// as an ordinary one. In the two rounds measured (1225619 round 7, 1323660
// round 15) every flagged ID came in within 7.6 minutes, five unflagged draws
// within 7.2, and the next draw of any kind after 65.
const ID_MINUTES = 8

// The intentional draws among a round's matches: flagged by Play Hub, or
// reported within ID_MINUTES of the round's first pairing.
export function intentionalDraws(roundMatches) {
  const start = Math.min(...roundMatches.map((m) => Date.parse(m.created_at)))
  return roundMatches.filter((m) => m.match_is_intentional_draw
    || (m.match_is_unintentional_draw && Date.parse(m.updated_at) - start <= ID_MINUTES * 60000))
}

// ID check, for the last Swiss round once it is paired: how many intentional
// draws each line can hold. A table can ID for a line when, drawing alone, both
// its players are certain to finish inside it; `holds` is how many of those
// `tables` (highest first) can draw before one who drew can miss, `total` the
// lowest match points such a draw lands on. Live: `drawn` of them have drawn,
// `open` are still playing, `room` more can draw, and `over` says the draws in
// already leave one of their players able to miss. Exact counting, no
// simulation; `mustDraw` is the open ones, for the "if they all draw" run.
// With a player whose table is still playing, `mine` says it is one of the
// line's tables and `mineSafe` that its draw still fits with the draws in. ponytail: every other table is taken to play to a result with
// its worst winner, and a player level on points with the line's last seat
// counts as able to miss (tiebreakers are not read) unless the line is tied.
function idCheck({ swiss, ids, active, round, pairOf, lines, tied }, playerId = null) {
  const before = swissStats(ids, swiss.filter((m) => m.round_number < round))
  const now = swissStats(ids, swiss)
  const tables = swiss.filter((m) => m.round_number === round && m.player_match_relationships.length === 2)
    .map((m) => {
      const pair = pairOf(m)
      const result = matchResultForPlayer(m, pair[0]).result
      const points = pair.map((id) => before.get(id).points)
      return { pair, points, final: pair.map((id) => now.get(id).points), open: result === 'IN PROGRESS', drew: result === 'DRAW', drawTotal: Math.min(...points) + 1 }
    })
    .sort((a, b) => b.drawTotal - a.drawTotal)
  const seated = new Set(tables.flatMap((t) => t.pair))
  const others = active.filter((id) => !seated.has(id)).map((id) => now.get(id).points)
  // The most players who can finish on `x` or more when `drawn` tables draw:
  // `live` keeps the results already in, otherwise every table is still to play.
  const atLeast = (x, drawn, live) => {
    let count = others.filter((p) => p >= x).length
    for (const t of tables) {
      const [a, b] = t.points
      if (drawn.includes(t)) count += (a + 1 >= x) + (b + 1 >= x)
      else if (live && !t.open) count += (t.final[0] >= x) + (t.final[1] >= x)
      else count += Math.max((a + 3 >= x) + (b >= x), (a >= x) + (b + 3 >= x))
    }
    return count
  }
  const safe = (n, drawn, live) => {
    const total = Math.min(...drawn.map((t) => t.drawTotal))
    return tied.has(n) ? atLeast(total + 1, drawn, live) < n : atLeast(total, drawn, live) <= n
  }
  // How many of `next`, in order, can draw on top of `drawn`.
  const fits = (n, drawn, next, live) => {
    let k = 0
    while (k < next.length && safe(n, [...drawn, ...next.slice(0, k + 1)], live)) k++
    return k
  }
  return Object.fromEntries(lines.flatMap((n) => {
    const able = tables.filter((t) => safe(n, [t], false))
    if (!able.length) return []
    const drawn = able.filter((t) => t.drew)
    const open = able.filter((t) => t.open)
    const over = drawn.length > 0 && !safe(n, drawn, true)
    const myTable = open.find((t) => t.pair.includes(playerId))
    return [[n, {
      total: Math.min(...able.map((t) => t.drawTotal)),
      tables: able.length,
      holds: fits(n, [], able, false),
      drawn: drawn.length,
      open: open.length,
      room: over ? 0 : fits(n, drawn, open, true),
      over,
      mine: Boolean(myTable),
      mineSafe: Boolean(myTable) && safe(n, [...drawn, myTable], true),
      mustDraw: new Set(open.map((t) => t.pair[0])),
    }]]
  }))
}

// Where each line lands for the whole room. `rows` are the final match-point
// totals that matter, best first, each with its usual record, how many players
// finish on it (`players`) and on it or more (`cumulative`, the left-out totals
// counted) and, per line, the share of them inside: seats left after the
// players above, or everyone level with the last seat on a tied line. Totals
// averaging under half a player are left out, and so is everything above the
// worst total that is always inside every line (`plus` marks that row as "or
// more") and below the best total that never makes one. `lastSeat[n]` is the
// total the line's last seat most often falls on, `size[n]` the 10th to 90th
// percentile of players inside a tied line. Counts need no tiebreakers.
// `ids[n]` is the line's ID check (idCheck()) in the last round, else null.
export function cutForecast({ standings, matches, structure }) {
  const sim = swissSim({ standings, matches, structure })
  if (!sim) return null
  const { askedRound, totalRounds, active, paired, runs, lines, tied } = sim
  if (!lines.length) return null
  const seed = sim.seedFor('room')

  // `count` runs' finishes, counted: with `mustDraw`, those open tables draw.
  const tally = (mustDraw, count = runs) => {
    const totals = new Map() // points → { players, records, inside: { n: players } }
    const seats = Object.fromEntries(lines.map((n) => [n, new Map()]))
    const sizes = Object.fromEntries(lines.map((n) => [n, []]))
    for (let i = 0; i < count; i++) {
      const { stats } = sim.run(mulberry32(seed + i), null, null, mustDraw)
      const groups = new Map()
      for (const id of active) {
        const s = stats.get(id)
        const g = groups.get(s.points) ?? groups.set(s.points, { players: 0, records: new Map() }).get(s.points)
        const record = `${s.w}-${s.l}-${s.d}`
        g.players++
        g.records.set(record, (g.records.get(record) ?? 0) + 1)
      }
      let above = 0
      const size = Object.fromEntries(lines.map((n) => [n, 0]))
      for (const points of [...groups.keys()].sort((a, b) => b - a)) {
        const g = groups.get(points)
        const t = totals.get(points) ?? totals.set(points, { players: 0, records: new Map(), inside: Object.fromEntries(lines.map((n) => [n, 0])) }).get(points)
        t.players += g.players
        for (const [record, count] of g.records) t.records.set(record, (t.records.get(record) ?? 0) + count)
        for (const n of lines) {
          if (above >= n) continue
          const inside = tied.has(n) ? g.players : Math.min(g.players, n - above)
          t.inside[n] += inside
          size[n] += inside
          if (above + g.players >= n) seats[n].set(points, (seats[n].get(points) ?? 0) + 1)
        }
        above += g.players
      }
      for (const n of lines) sizes[n].push(size[n])
    }
    return { totals, seats, sizes }
  }
  const lastSeatOf = (seats) => {
    const total = [...seats.values()].reduce((a, b) => a + b, 0)
    const [points, count] = [...seats].sort((a, b) => b[1] - a[1])[0]
    return { points, chance: count / total }
  }
  const sizeOf = (sizes) => {
    const sorted = [...sizes].sort((a, b) => a - b)
    return [sorted[Math.floor(sorted.length * 0.1)], sorted[Math.ceil(sorted.length * 0.9) - 1]]
  }
  const { totals, seats, sizes } = tally(null)

  let cumulative = 0
  const all = [...totals].sort((a, b) => b[0] - a[0])
    .map(([points, t]) => ({
      points,
      record: [...t.records].sort((a, b) => b[1] - a[1])[0][0],
      players: t.players / runs,
      cumulative: (cumulative += t.players / runs),
      chance: Object.fromEntries(lines.map((n) => [n, t.inside[n] / t.players])),
    }))
    .filter((r) => r.players >= 0.5)
  const every = (row, x) => lines.every((n) => row.chance[n] === x)
  const first = Math.max(0, all.findIndex((r) => !every(r, 1)) - 1)
  const last = all.findLastIndex((r) => !every(r, 0))
  const rows = all.slice(first, last + 1).map((r, i) => ({ ...r, plus: i === 0 && every(r, 1) }))

  // The ID check, with what each line does if every table that can still ID
  // for it draws: where its last seat lands and, for a tied line, how many are in.
  // ponytail: an eighth of the runs for each "all draw" scenario, enough for
  // where a cut lands; lines that share their tables share one.
  const tallies = new Map()
  const ids = paired && sim.round === totalRounds
    ? Object.fromEntries(Object.entries(idCheck(sim)).map(([n, { mustDraw, ...check }]) => {
      if (!mustDraw.size) return [n, { ...check, ifAllDraw: null }]
      const key = [...mustDraw].sort().join()
      const all = tallies.get(key) ?? tallies.set(key, tally(mustDraw, Math.ceil(runs / 8))).get(key)
      return [n, { ...check, ifAllDraw: { lastSeat: lastSeatOf(all.seats[n]), size: tied.has(Number(n)) ? sizeOf(all.sizes[n]) : null } }]
    }))
    : null

  const roundMatches = sim.swiss.filter((m) => m.round_number === sim.round)
  return {
    // In the last round: the draws in so far, and how many of them are IDs.
    draws: ids && {
      all: roundMatches.filter((m) => m.match_is_intentional_draw || m.match_is_unintentional_draw).length,
      intentional: intentionalDraws(roundMatches).length,
      minutes: ID_MINUTES,
    },
    roundNumber: askedRound,
    totalRounds,
    paired,
    players: active.length,
    runs,
    lines,
    tied: [...tied],
    cutLine: sim.cut,
    rows,
    lastSeat: Object.fromEntries(lines.map((n) => [n, lastSeatOf(seats[n])])),
    ids,
    size: Object.fromEntries([...tied].filter((n) => lines.includes(n)).map((n) => [n, sizeOf(sizes[n])])),
  }
}
