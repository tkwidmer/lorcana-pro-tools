import { matchupKey, resolveColors } from './inkColors'
import { shrinkWR, wilsonInterval } from './practiceSim'
import { parseGamelog } from './parseGamelog'
import { summarizeLeaks } from './leakDetection'

// Pure helpers behind /practice-plan: the player's match history and the
// public matchup matrix joined into one row per opposing ink pair, with the
// practice reps each is worth. Ink pairs are keyed by matchupKey().

export const QUEUES = [
  { id: 'infinity-bo1', name: 'Infinity BO1' },
  { id: 'infinity-bo3', name: 'Infinity BO3' },
  { id: 'core-bo1', name: 'Core BO1' },
  { id: 'core-bo3', name: 'Core BO3' },
]

export const DATE_RANGES = [
  { id: 'all', label: 'All time', days: null },
  { id: '7d', label: 'Past 7 days', days: 7 },
  { id: '14d', label: 'Past 14 days', days: 14 },
  { id: '30d', label: 'Past 30 days', days: 30 },
]

// A pair under this percent of the meta is a rogue deck: zeroed for planning.
export const ROGUE_THRESHOLD = 5

// Matchups with fewer personal games than this are "low sample".
export const MIN_PERSONAL_GAMES = 5

const DAY_MS = 24 * 60 * 60 * 1000

const pairOf = (str) => resolveColors([str])

// Match-history rows of one queue ('' for all) inside a date range.
export function filterHistory(games, { queue = '', range = 'all', now = Date.now() } = {}) {
  let result = games
  if (queue) result = result.filter((g) => g.queue_name === queue)
  const days = DATE_RANGES.find((d) => d.id === range)?.days
  if (days) {
    const cutoff = now - days * DAY_MS
    result = result.filter((g) => g.started_at && new Date(g.started_at).getTime() >= cutoff)
  }
  return result
}

// The two-ink pairs of the public stats, each with its key.
export function twoColorPairs(stats) {
  return (stats?.colorPairs ?? [])
    .filter((cp) => cp.colors.length === 2)
    .map((cp) => ({ ...cp, key: matchupKey(cp.colors) }))
}

// Games per two-ink deck the player has played, in first-seen order.
export function deckGameCounts(games) {
  const counts = new Map()
  for (const g of games) {
    const mine = pairOf(g.your_deck_colors)
    if (mine.length !== 2) continue
    const k = matchupKey(mine)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return counts
}

// The key with the most games ('' for none); the first seen wins a tie.
export function mostPlayedDeck(counts) {
  let best = ''
  let bestN = 0
  for (const [k, n] of counts) {
    if (n > bestN) { bestN = n; best = k }
  }
  return best
}

export function gamesOnDeck(games, deckKey) {
  return games.filter((g) => matchupKey(pairOf(g.your_deck_colors)) === deckKey)
}

// A deck's record against each opposing ink pair from its match-history
// rows, split by who went first. Only wins and losses count.
export function personalRecords(games) {
  const out = new Map()
  for (const g of games) {
    if (g.result !== 'win' && g.result !== 'loss') continue
    const opp = pairOf(g.opp_deck_colors)
    if (opp.length !== 2) continue
    const k = matchupKey(opp)
    const r = out.get(k) ?? { games: 0, wins: 0, losses: 0, play: { games: 0, wins: 0 }, draw: { games: 0, wins: 0 } }
    const won = g.result === 'win'
    r.games += 1
    if (won) r.wins += 1; else r.losses += 1
    const side = g.went_first === true ? r.play : g.went_first === false ? r.draw : null
    if (side) { side.games += 1; if (won) side.wins += 1 }
    out.set(k, r)
  }
  return out
}

// Win rate on the play minus on the draw (0..1) across every game, or null
// under `minGames` on either side.
export function playDrawDelta(games, minGames = 30) {
  let pw = 0, pg = 0, dw = 0, dg = 0
  for (const g of games) {
    if (g.result !== 'win' && g.result !== 'loss') continue
    const won = g.result === 'win'
    if (g.went_first === true) { pg++; if (won) pw++ }
    else if (g.went_first === false) { dg++; if (won) dw++ }
  }
  if (pg < minGames || dg < minGames) return null
  return (pw / pg) - (dw / dg)
}

// Side B's first-player games and win rate from a duels.ink matchup row,
// whose own first-player figures are side A's: B went first in the games A
// did not, and won the ones A lost there (a drawn game counts for B, as in
// the flipped wins). Null rate when the row has no firstPlayerGames.
function otherSideFirstPlayer(m) {
  if (m.firstPlayerGames == null || m.firstPlayerWinRate == null) return { firstPlayerGames: null, firstPlayerWinRate: null }
  const games = m.games - m.firstPlayerGames
  const winsA = m.winsA - (m.firstPlayerWinRate / 100) * m.firstPlayerGames
  return { firstPlayerGames: games, firstPlayerWinRate: games > 0 ? ((games - winsA) / games) * 100 : null }
}

// Public matchup rows keyed `mine|theirs`, in both directions; the reverse
// direction's win rate, wins and first-player figures are flipped to the
// first pair's side.
export function matchupLookup(stats) {
  const map = new Map()
  for (const m of (stats?.matchups ?? [])) {
    const a = matchupKey(m.colorsA)
    const b = matchupKey(m.colorsB)
    map.set(`${a}|${b}`, { ...m, _flipped: false })
    if (a === b) continue // a mirror is its own reverse
    map.set(`${b}|${a}`, {
      ...m,
      _flipped: true,
      winRate: 100 - m.winRate,
      winsA: m.games - m.winsA,
      ...otherSideFirstPlayer(m),
      colorsA: m.colorsB,
      colorsB: m.colorsA,
    })
  }
  return map
}

// Default meta percent per pair: its share of public games, with rogue pairs
// at 0 and the rest scaled to sum to 100.
export function defaultMeta(pairs) {
  const totalGames = pairs.reduce((s, cp) => s + (cp.games ?? 0), 0)
  if (totalGames <= 0) return {}
  const raw = {}
  let keptSum = 0
  for (const cp of pairs) {
    const share = (cp.games / totalGames) * 100
    if (share >= ROGUE_THRESHOLD) {
      raw[cp.key] = share
      keptSum += share
    } else {
      raw[cp.key] = 0
    }
  }
  if (keptSum <= 0) return raw
  const scale = 100 / keptSum
  for (const k of Object.keys(raw)) {
    if (raw[k] > 0) raw[k] = raw[k] * scale
  }
  return raw
}

// The meta percent in use per pair: the player's override, else the default.
export function effectiveMeta(pairs, overrides, defaults) {
  return Object.fromEntries(pairs.map((cp) => [cp.key, overrides[cp.key] ?? defaults[cp.key] ?? 0]))
}

export function totalMeta(metaByKey) {
  return Object.values(metaByKey).reduce((s, v) => s + v, 0)
}

// Each pair's share of the planning meta (0..1): rogue pairs get 0 and the
// rest are divided by their own sum.
export function planningShares(metaByKey) {
  const planned = Object.entries(metaByKey).map(([k, v]) => [k, v >= ROGUE_THRESHOLD ? v : 0])
  const total = planned.reduce((s, [, v]) => s + v, 0)
  return new Map(planned.map(([k, v]) => [k, total > 0 ? v / total : 0]))
}

const clampRate = (pct) => Math.max(1, Math.min(99, pct)) / 100

// Game win rates on the play and on the draw (0..1) around `effectiveWR`,
// from the first source that has data: the player's own split (5+ games on
// each side, each shrunk toward effectiveWR with 8 pseudo-games), the public
// first-player rate applied symmetrically, the player's overall play/draw
// delta, else flat.
export function playDrawSplit({ effectiveWR, personal, publicWR, publicFirstWR, globalDelta }) {
  let wrPlay = effectiveWR
  let wrDraw = effectiveWR
  let splitSource = 'flat'
  if (personal && personal.play.games >= MIN_PERSONAL_GAMES && personal.draw.games >= MIN_PERSONAL_GAMES) {
    const priorN = 8
    wrPlay = ((personal.play.wins + (effectiveWR / 100) * priorN) / (personal.play.games + priorN)) * 100
    wrDraw = ((personal.draw.wins + (effectiveWR / 100) * priorN) / (personal.draw.games + priorN)) * 100
    splitSource = 'personal'
  } else if (publicFirstWR != null && publicWR != null) {
    const delta = publicFirstWR - publicWR
    wrPlay = effectiveWR + delta
    wrDraw = effectiveWR - delta
    splitSource = 'public'
  } else if (globalDelta != null) {
    const half = (globalDelta * 100) / 2
    wrPlay = effectiveWR + half
    wrDraw = effectiveWR - half
    splitSource = 'global'
  }
  return { wrPlay: clampRate(wrPlay), wrDraw: clampRate(wrDraw), splitSource }
}

// One row per opposing pair for the deck `deckKey`. `effectiveWR` is the
// player's rate shrunk toward the public one (the public rate, else 50,
// without games); `ceilingWR` what practice could reach (2 pp over public,
// or 3 pp over effective if that is higher); `impact` the meta share times
// that gap, which splits `budget` into `recommendedReps`.
export function buildPlanRows({ pairs, deckKey, metaByKey, lookup, records, globalDelta = null, budget }) {
  if (!deckKey || !pairs.length) return []
  const shares = planningShares(metaByKey)
  const rows = pairs.map((cp) => {
    const metaPct = metaByKey[cp.key] ?? 0
    const normalizedMeta = shares.get(cp.key) ?? 0
    const pub = lookup.get(`${deckKey}|${cp.key}`)
    const publicWR = pub?.winRate ?? null
    const personal = records.get(cp.key)
    const wins = personal?.wins ?? 0
    const n = personal?.games ?? 0
    const personalWR = n > 0 ? (wins / n) * 100 : null
    const shrunkWR = shrinkWR(wins, n, publicWR) * 100
    const effectiveWR = n > 0 ? shrunkWR : (publicWR ?? 50)
    const [ciLo, ciHi] = n > 0 ? wilsonInterval(wins, n).map((x) => x * 100) : [null, null]
    const ceilingWR = publicWR != null ? Math.max(effectiveWR + 3, publicWR + 2) : effectiveWR + 5
    return {
      key: cp.key,
      colors: cp.colors,
      metaPct,
      isRogue: metaPct < ROGUE_THRESHOLD,
      normalizedMeta,
      ...playDrawSplit({ effectiveWR, personal, publicWR, publicFirstWR: pub?.firstPlayerWinRate ?? null, globalDelta }),
      publicWR,
      publicGames: pub?.games ?? 0,
      personal,
      personalWR,
      ciLo,
      ciHi,
      shrunkWR,
      effectiveWR,
      ceilingWR,
      liftPP: normalizedMeta * ((ceilingWR - effectiveWR) / 100) * 100,
      delta: (personalWR != null && publicWR != null) ? personalWR - publicWR : null,
      impact: Math.max(0, normalizedMeta * (ceilingWR - effectiveWR) / 100),
    }
  })
  const totalImpact = rows.reduce((s, r) => s + r.impact, 0) || 1
  for (const r of rows) r.recommendedReps = Math.round((r.impact / totalImpact) * budget)
  return rows
}

const SORTS = {
  meta: (a, b) => b.metaPct - a.metaPct,
  impact: (a, b) => b.impact - a.impact,
  personal: (a, b) => (a.personalWR ?? -1) - (b.personalWR ?? -1),
  public: (a, b) => (a.publicWR ?? -1) - (b.publicWR ?? -1),
  lift: (a, b) => b.liftPP - a.liftPP,
}

// A sorted copy; an unknown `sortBy` sorts by meta share.
export function sortPlanRows(rows, sortBy) {
  return rows.slice().sort(SORTS[sortBy] ?? SORTS.meta)
}

// The expected event win rate of every deck the player has `minGames` on,
// best first: each matchup's shrunk rate weighted by its planning share.
export function deckAlternatives({ games, pairs, metaByKey, lookup, minGames = 20 }) {
  if (!games.length || !pairs.length) return []
  const shares = planningShares(metaByKey)
  return [...deckGameCounts(games)]
    .filter(([, n]) => n >= minGames)
    .map(([deckKey, sampleN]) => {
      const records = personalRecords(gamesOnDeck(games, deckKey))
      let expWR = 0
      let totalGames = 0
      for (const cp of pairs) {
        const share = shares.get(cp.key)
        if (!share) continue
        const personal = records.get(cp.key)
        const publicWR = lookup.get(`${deckKey}|${cp.key}`)?.winRate ?? null
        const wr = shrinkWR(personal?.wins ?? 0, personal?.games ?? 0, publicWR) * 100
        expWR += share * (wr / 100)
        totalGames += personal?.games ?? 0
      }
      return { key: deckKey, colors: deckKey.split('+'), expectedWR: expWR * 100, totalGames, sampleN }
    })
    .sort((a, b) => b.expectedWR - a.expectedWR)
}

// The saved gamelogs played on `deckKey` that leak detection can read, with
// turns and challenges re-parsed from the raw logs where a record kept them
// (older records were parsed before the turn-segmentation fix).
export function deckGamelogs(savedGamelogs, deckKey) {
  if (!deckKey) return []
  return savedGamelogs
    .filter((g) => g.myPlayerNum != null && (Array.isArray(g.turns) || Array.isArray(g.challenges)))
    .filter((g) => (g.myInkCombo ?? []).length === 2 && matchupKey(g.myInkCombo) === deckKey)
    .map((g) => {
      if (!Array.isArray(g._rawLogs) || !g._rawLogs.length) return g
      const reparsed = parseGamelog(g.id, g._rawLogs, { yourPlayerNum: g.myPlayerNum })
      return { ...g, turns: reparsed.turns, challenges: reparsed.challenges }
    })
}

// summarizeLeaks() per opposing ink pair: key → { summary, games }.
export function leaksByMatchup(gamelogs) {
  const groups = new Map()
  for (const g of gamelogs) {
    const opp = g.oppInkCombo ?? []
    if (opp.length !== 2) continue
    const k = matchupKey(opp)
    groups.set(k, [...(groups.get(k) ?? []), g])
  }
  return new Map([...groups].map(([k, logs]) => [k, { summary: summarizeLeaks(logs), games: logs.length }]))
}

// Plan rows the player is weak in (effective rate under 52%, or 8 pp or more
// under public) that also have leaks on record, biggest meta share first.
export function weakMatchupDrills(rows, leaks, limit = 6) {
  return rows
    .filter((r) => leaks.get(r.key)?.summary.ranked.length)
    .filter((r) => r.effectiveWR < 52 || (r.delta != null && r.delta <= -8))
    .map((r) => ({ ...r, leakSummary: leaks.get(r.key).summary, gameCount: leaks.get(r.key).games }))
    .sort((a, b) => (b.normalizedMeta - a.normalizedMeta) || (a.effectiveWR - b.effectiveWR))
    .slice(0, limit)
}
