// Turns a raw /api/stats/meta response (see archetypeStats.js for the shape
// duels.ink returns) into a plain-English synthesis: what's most played,
// what's winning, and how that shifts across rank bands and over time. Pure
// functions only so this stays unit-testable independent of
// MetaSynthesisPage's fetching/UI.

import { getCuratedArchetypes } from './archetypeStats'
import { turnOrderSplit, otherSide, addSplits, mirrorSplit, splitRates } from './turnOrder'

// duels.ink's clustering algorithm splits one conceptual archetype (e.g.
// "Amber/Amethyst Midrange") into several profile rows — one per detected
// build variant — each with its own signature cards and win rate. It also
// reuses one display name across several `archetypeSlug`s of the same colors
// (Infinity's three amber/steel "Princesses" slugs share their flagship
// cards), and one slug can carry several names. The name + colors is all a
// player can tell apart, so that's the grouping key: this sums games/wins of
// every profile sharing colors + archetypeName.
export function aggregateArchetypes(profiles) {
  const groups = new Map()
  for (const p of getCuratedArchetypes(profiles)) {
    const key = `${[...p.colors].sort().join('/')}|${p.archetypeName}`
    const existing = groups.get(key)
    if (existing) {
      existing.gamesPlayed += p.gamesPlayed
      existing.wins += p.wins
      existing.variantCount += 1
      existing.ids.push(p.id)
    } else {
      const colorLabel = p.colors.map(c => c[0].toUpperCase() + c.slice(1)).join('/')
      groups.set(key, {
        key,
        // Names are reused across colors ("Midrange", "Evasives"), so prefix
        // the colors — unless duels.ink already did ("Amber/Sapphire Detectives").
        name: p.archetypeName.startsWith(colorLabel) ? p.archetypeName : `${colorLabel} ${p.archetypeName}`,
        archetypeName: p.archetypeName,
        colors: p.colors,
        gamesPlayed: p.gamesPlayed,
        wins: p.wins,
        variantCount: 1,
        ids: [p.id],
      })
    }
  }
  return [...groups.values()].map(g => ({
    ...g,
    winRate: g.gamesPlayed > 0 ? (g.wins / g.gamesPlayed) * 100 : 0,
  }))
}

// An archetype's share of the metagame: its share of all decks played. Every
// game has two decks (duels.ink's `colorPairs` games sum to exactly 2×
// `activity.totalGames`), so this divides by 2 × total games and shares sum
// to 100%. duels.ink's own "play rate" divides by games instead, so it's
// twice this and sums to ~200%.
export function metaShare(gamesPlayed, totalGames) {
  return totalGames > 0 ? (gamesPlayed / (2 * totalGames)) * 100 : 0
}

function withMetaShare(archetypes, totalGames) {
  return archetypes.map(a => ({ ...a, metaShare: metaShare(a.gamesPlayed, totalGames) }))
}

// Reliability floor for ranking by win rate — duels.ink's own
// `archetypeMinDisplayGames` (falls back to 50) with a bit of headroom,
// since a small-sample archetype can swing wildly on win rate alone.
export function winRateSampleFloor(stats) {
  return Math.max((stats?.meta?.archetypeMinDisplayGames ?? 50) * 2, 100)
}

export function topPlayedArchetypes(stats, { limit = 5 } = {}) {
  const totalGames = stats?.activity?.totalGames ?? 0
  return withMetaShare(aggregateArchetypes(stats?.profiles), totalGames)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed)
    .slice(0, limit)
}

export function topWinRateArchetypes(stats, { limit = 5, minGames } = {}) {
  const totalGames = stats?.activity?.totalGames ?? 0
  const floor = minGames ?? winRateSampleFloor(stats)
  return withMetaShare(aggregateArchetypes(stats?.profiles), totalGames)
    .filter(a => a.gamesPlayed >= floor)
    .sort((a, b) => b.winRate - a.winRate)
    .slice(0, limit)
}

export function bottomWinRateArchetypes(stats, { limit = 3, minGames } = {}) {
  const totalGames = stats?.activity?.totalGames ?? 0
  const floor = minGames ?? winRateSampleFloor(stats)
  return withMetaShare(aggregateArchetypes(stats?.profiles), totalGames)
    .filter(a => a.gamesPlayed >= floor)
    .sort((a, b) => a.winRate - b.winRate)
    .slice(0, limit)
}

// Every archetype with enough games to be worth naming — used to populate
// the "Pick your deck" selector. Sorted by meta share desc.
export function listReliableArchetypes(stats, { minGames } = {}) {
  const totalGames = stats?.activity?.totalGames ?? 0
  const floor = minGames ?? (stats?.meta?.archetypeMinDisplayGames ?? 50)
  return withMetaShare(aggregateArchetypes(stats?.profiles), totalGames)
    .filter(a => a.gamesPlayed >= floor)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed)
}

// Head-to-head record for one aggregated archetype against every other
// archetype it has faced, rolling duels.ink's per-build-variant
// `archetypeMatchups` rows up to the same colors+archetypeName grouping
// `aggregateArchetypes` uses everywhere else. Returns null if `archetypeKey`
// isn't a known archetype in this stats response. Each row also has the
// archetype's record on the play and on the draw (`play`, `draw`).
export function archetypeMatchupSummary(stats, archetypeKey, { minGames = 30 } = {}) {
  const aggregates = aggregateArchetypes(stats?.profiles)
  const idToKey = new Map()
  for (const a of aggregates) for (const id of a.ids) idToKey.set(id, a.key)
  const keyToName = new Map(aggregates.map(a => [a.key, a.name]))
  if (!keyToName.has(archetypeKey)) return null

  const totals = new Map() // opponentKey -> { games, wins, split }
  for (const m of stats?.archetypeMatchups ?? []) {
    const keyA = idToKey.get(m.archetypeIdA)
    const keyB = idToKey.get(m.archetypeIdB)
    const split = archetypeMatchupSplit(m)
    if (keyA === archetypeKey && keyB) {
      const t = totals.get(keyB) ?? { games: 0, wins: 0, split: null }
      t.games += m.games
      t.wins += m.winsA
      t.split = addSplits(t.split, keyA === keyB ? mirrorSplit(split) : split)
      totals.set(keyB, t)
    } else if (keyB === archetypeKey && keyA && keyA !== keyB) {
      const t = totals.get(keyA) ?? { games: 0, wins: 0, split: null }
      t.games += m.games
      t.wins += (m.games - m.winsA)
      t.split = addSplits(t.split, otherSide(split))
      totals.set(keyA, t)
    }
  }

  const rows = [...totals.entries()]
    .map(([key, t]) => ({
      key,
      name: keyToName.get(key) ?? key,
      games: t.games,
      winRate: t.games > 0 ? (t.wins / t.games) * 100 : 0,
      isMirror: key === archetypeKey,
      ...splitRates(t.split),
    }))
    .filter(r => r.games >= minGames)
    .sort((a, b) => b.games - a.games)

  const ranked = rows.filter(r => !r.isMirror).sort((a, b) => b.winRate - a.winRate)
  const mirror = rows.find(r => r.isMirror) ?? null

  return {
    rows,
    best: ranked[0] ?? null,
    worst: ranked.length > 0 ? ranked[ranked.length - 1] : null,
    mirror,
  }
}

// The single build-variant profile (within one aggregated archetype) with
// the largest sample — used as the source for card-lift data, since lift
// isn't meaningfully additive across variants the way games/wins are.
export function representativeProfile(stats, archetypeKey) {
  const aggregates = aggregateArchetypes(stats?.profiles)
  const agg = aggregates.find(a => a.key === archetypeKey)
  if (!agg) return null
  const variants = (stats?.profiles ?? []).filter(p => agg.ids.includes(p.id))
  return variants.sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0] ?? null
}

function mapLiftEntry(c, resolveName) {
  return {
    cardId: c.cardId,
    name: resolveName(c.cardId),
    lift: c.lift,
    winRateWith: c.winRateWith,
    presence: c.presence,
  }
}

// The cards most correlated with winning inside one archetype (duels.ink's
// per-card "lift" stat).
export function topSignatureCards(stats, archetypeKey, { limit = 5, resolveName = id => id } = {}) {
  const representative = representativeProfile(stats, archetypeKey)
  return (representative?.cardLift ?? [])
    .filter(c => c.lift > 0)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, limit)
    .map(c => mapLiftEntry(c, resolveName))
}

// The cards most correlated with *losing* inside one archetype — the other
// end of the same duels.ink "lift" stat. Sorted worst (most negative lift)
// first.
export function worstSignatureCards(stats, archetypeKey, { limit = 5, resolveName = id => id } = {}) {
  const representative = representativeProfile(stats, archetypeKey)
  return (representative?.cardLift ?? [])
    .filter(c => c.lift < 0)
    .sort((a, b) => a.lift - b.lift)
    .slice(0, limit)
    .map(c => mapLiftEntry(c, resolveName))
}

function pct(n, digits = 1) {
  return `${n.toFixed(digits)}%`
}

// Item cap for bullet lists in the summary prose — kept short so the
// left-column summary stays scannable. Tables on the right (topPlayed,
// topWinRate, signature/weakest cards) show more (up to 5) independently.
const SUMMARY_LIST_LIMIT = 3

// A synthesis is a sequence of blocks the page renders as either a <p> (type
// 'text') or a labeled bullet list (type 'list', an intro line + items).
// Keeping this structured (rather than pre-joining everything into prose
// strings) is what lets multi-item call-outs — most-played runners-up,
// underperformers, rank/week shifts — render as scannable lists instead of
// a comma-joined wall of text.
function textBlock(text) {
  return { type: 'text', text }
}

function listBlock(intro, items) {
  return { type: 'list', intro, items }
}

// Builds the synthesis blocks shown on MetaSynthesisPage. `context` =
// { queueLabel, periodLabel, bandLabel, focusArchetypeKey, resolveCardName }.
// When `focusArchetypeKey` names a known archetype, extra blocks are
// appended covering its matchup spread and signature cards — otherwise the
// synthesis stays a general meta overview.
export function buildSynthesis(stats, context = {}) {
  const {
    queueLabel = 'this queue',
    periodLabel = 'this period',
    bandLabel = 'all ranks',
    focusArchetypeKey = null,
    resolveCardName = id => id,
  } = context
  const totalGames = stats?.activity?.totalGames ?? 0

  if (!totalGames) {
    return {
      blocks: [textBlock('No games recorded for this queue, period, and rank band yet.')],
      topPlayed: [], topWinRate: [], underperformers: [], focusMatchups: null, focusCards: [], focusWorstCards: [],
    }
  }

  const blocks = []
  const topPlayed = topPlayedArchetypes(stats, { limit: 5 })
  const topWinRate = topWinRateArchetypes(stats, { limit: 5 })
  const underperformers = bottomWinRateArchetypes(stats, { limit: 3 })

  blocks.push(textBlock(
    `${totalGames.toLocaleString()} games played in ${queueLabel} during ${periodLabel} among ${bandLabel}` +
    (stats?.activity?.uniquePlayers ? `, across ${stats.activity.uniquePlayers.toLocaleString()} players.` : '.')
  ))

  if (topPlayed.length > 0) {
    const top = topPlayed[0]
    blocks.push(textBlock(`${top.name} is the most-played archetype at ${pct(top.metaShare)} of the meta, sitting at ${pct(top.winRate)} win rate.`))
    const rest = topPlayed.slice(1, 1 + SUMMARY_LIST_LIMIT)
    if (rest.length > 0) {
      blocks.push(listBlock('Also seeing significant play:', rest.map(a => `${a.name}: ${pct(a.metaShare)} of the meta, ${pct(a.winRate)} win rate`)))
    }
  }

  if (topWinRate.length > 0) {
    const best = topWinRate[0]
    const isAlsoTopPlayed = topPlayed[0]?.key === best.key
    blocks.push(textBlock(isAlsoTopPlayed
      ? `${best.name} is the most popular deck and also has the best win rate, ${pct(best.winRate)}.`
      : `${best.name} has the best win rate among established decks at ${pct(best.winRate)}, on ${pct(best.metaShare)} of the meta.`))
    const others = topWinRate.slice(1, 1 + SUMMARY_LIST_LIMIT).filter(a => a.key !== topPlayed[0]?.key)
    if (others.length > 0) {
      blocks.push(listBlock('Right behind it:', others.map(a => `${a.name}: ${pct(a.winRate)} win rate`)))
    }
  }

  const heavilyPlayedButLosing = underperformers.filter(a => a.metaShare >= 1.5 && a.winRate < 49)
  if (heavilyPlayedButLosing.length > 0) {
    blocks.push(listBlock(
      'Despite meaningful play, these decks are underperforming (below 49% win rate):',
      heavilyPlayedButLosing.map(a => `${a.name}: ${pct(a.winRate)} win rate`)
    ))
  }

  // Require a real sample before calling out a first-player edge — a color
  // pair with only a handful of games can show a misleading 100% swing.
  const reliableColorPairs = (stats?.colorPairs ?? [])
    .filter(cp => cp.colors?.length === 2 && cp.games >= winRateSampleFloor(stats))
  const topColorPair = reliableColorPairs.sort((a, b) => (b.firstPlayerWinRate ?? 0) - (a.firstPlayerWinRate ?? 0))[0]
  if (topColorPair?.firstPlayerWinRate != null) {
    blocks.push(textBlock(
      `Going first is still an edge: ${topColorPair.colors.join('/')} decks win ${pct(topColorPair.firstPlayerWinRate)} of games when they're on the play.`
    ))
  }

  let focusMatchups = null
  let focusCards = []
  let focusWorstCards = []
  const focus = focusArchetypeKey ? aggregateArchetypes(stats.profiles).find(a => a.key === focusArchetypeKey) : null
  if (focus) {
    focusMatchups = archetypeMatchupSummary(stats, focusArchetypeKey)
    focusCards = topSignatureCards(stats, focusArchetypeKey, { resolveName: resolveCardName })
    focusWorstCards = worstSignatureCards(stats, focusArchetypeKey, { resolveName: resolveCardName })

    if (focusMatchups && (focusMatchups.best || focusMatchups.worst || focusMatchups.mirror)) {
      const items = []
      if (focusMatchups.best) {
        items.push(`Best matchup: ${focusMatchups.best.name} at ${pct(focusMatchups.best.winRate)} win rate (${focusMatchups.best.games.toLocaleString()} games)`)
      }
      if (focusMatchups.worst && focusMatchups.worst.key !== focusMatchups.best?.key) {
        items.push(`Toughest matchup: ${focusMatchups.worst.name} at ${pct(focusMatchups.worst.winRate)} win rate`)
      }
      if (focusMatchups.mirror) {
        items.push(`Mirror match: ${pct(focusMatchups.mirror.winRate)} win rate`)
      }
      blocks.push(listBlock(`Playing ${focus.name}?`, items))
    }

    // The full 5-card lists (focusCards/focusWorstCards) feed the tables on
    // the right; the summary prose only calls out the top 3 of each.
    if (focusCards.length > 0) {
      blocks.push(listBlock('Its biggest signature cards:', focusCards.slice(0, SUMMARY_LIST_LIMIT).map(c => `${c.name}: ${pct(c.winRateWith)} win rate when included`)))
    }

    if (focusWorstCards.length > 0) {
      blocks.push(listBlock('Its weakest cards (lowest win rate when included):', focusWorstCards.slice(0, SUMMARY_LIST_LIMIT).map(c => `${c.name}: ${pct(c.winRateWith)} win rate when included`)))
    }
  }

  return { blocks, topPlayed, topWinRate, underperformers, focusMatchups, focusCards, focusWorstCards }
}

// Diffs archetype meta share between two stats responses over the same
// queue — used both for the rank-band comparison and the week-over-week
// trend, which only differ in which two `/api/stats/meta` calls they diff
// and how the result reads.
function diffArchetypeShares(aStats, bStats, minDelta) {
  const aTotal = aStats?.activity?.totalGames ?? 0
  const bTotal = bStats?.activity?.totalGames ?? 0
  if (!aTotal || !bTotal) return null

  const aMap = new Map(withMetaShare(aggregateArchetypes(aStats.profiles), aTotal).map(x => [x.key, x]))
  const bMap = new Map(withMetaShare(aggregateArchetypes(bStats.profiles), bTotal).map(x => [x.key, x]))

  const deltas = []
  for (const [key, a] of aMap) {
    const bRate = bMap.get(key)?.metaShare ?? 0
    deltas.push({ key, name: a.name, aShare: a.metaShare, bShare: bRate, delta: a.metaShare - bRate })
  }
  for (const [key, b] of bMap) {
    if (!aMap.has(key)) deltas.push({ key, name: b.name, aShare: 0, bShare: b.metaShare, delta: -b.metaShare })
  }

  return {
    risers: deltas.filter(d => d.delta >= minDelta).sort((x, y) => y.delta - x.delta).slice(0, SUMMARY_LIST_LIMIT),
    fallers: deltas.filter(d => d.delta <= -minDelta).sort((x, y) => x.delta - y.delta).slice(0, SUMMARY_LIST_LIMIT),
  }
}

function shareShiftBlocks({ risers, fallers }, { risersIntro, fallersIntro }) {
  const blocks = []
  if (risers.length > 0) {
    blocks.push(listBlock(risersIntro, risers.map(r => `${r.name}: ${pct(r.aShare)} (up from ${pct(r.bShare)})`)))
  }
  if (fallers.length > 0) {
    blocks.push(listBlock(fallersIntro, fallers.map(f => `${f.name}: ${pct(f.aShare)} (down from ${pct(f.bShare)})`)))
  }
  return blocks
}

// Compares the same queue/period across two rank bands (e.g. the user's
// selected band vs everyone below it) to surface what shifts with MMR.
// `upperLabel`/`lowerLabel` describe the two bands in the returned blocks.
export function compareRankBands(upperStats, lowerStats, { upperLabel, lowerLabel, minDelta = 1 } = {}) {
  const diff = diffArchetypeShares(upperStats, lowerStats, minDelta)
  if (!diff) return { risers: [], fallers: [], blocks: [] }
  const { risers, fallers } = diff
  if (risers.length === 0 && fallers.length === 0) return { risers, fallers, blocks: [] }

  const blocks = [
    textBlock('The meta shifts with rank:'),
    ...shareShiftBlocks({ risers, fallers }, {
      risersIntro: `More common at ${upperLabel} than at ${lowerLabel}:`,
      fallersIntro: `More common at ${lowerLabel} than at ${upperLabel}:`,
    }),
  ]

  return { risers, fallers, blocks }
}

// Compares the current period's stats against the immediately preceding
// week's, to surface week-over-week movement — the meta shifts fast, so
// "what's different from last week" is often more useful than a static
// snapshot. `thisLabel`/`lastLabel` describe the two periods in the blocks.
export function compareWeeks(thisWeekStats, lastWeekStats, { thisLabel = 'this week', lastLabel = 'last week', minDelta = 1 } = {}) {
  const diff = diffArchetypeShares(thisWeekStats, lastWeekStats, minDelta)
  if (!diff) return { risers: [], fallers: [], blocks: [] }
  const { risers, fallers } = diff
  if (risers.length === 0 && fallers.length === 0) return { risers, fallers, blocks: [] }

  const blocks = [
    textBlock(`From ${lastLabel} to ${thisLabel}, the meta is moving:`),
    ...shareShiftBlocks({ risers, fallers }, {
      risersIntro: 'Gaining ground:',
      fallersIntro: 'Losing ground:',
    }),
  ]

  return { risers, fallers, blocks }
}

// Side A's record by turn order in one `archetypeMatchups` row.
function archetypeMatchupSplit(m) {
  return turnOrderSplit({ games: m.games, wins: m.winsA, firstPlayerGames: m.firstPlayerGames, firstPlayerWins: m.firstPlayerWins })
}

// Each aggregated archetype's record on the play and on the draw, summed
// over `archetypeMatchups`: a Map of archetype key to splitRates. Those rows
// only cover games against other named archetypes, so the games here add up
// to fewer than the archetype's `gamesPlayed`.
export function archetypeTurnOrder(stats) {
  const idToKey = new Map()
  for (const a of aggregateArchetypes(stats?.profiles)) for (const id of a.ids) idToKey.set(id, a.key)
  const splits = new Map()
  const add = (key, split) => splits.set(key, addSplits(splits.get(key), split))
  for (const m of stats?.archetypeMatchups ?? []) {
    const keyA = idToKey.get(m.archetypeIdA)
    const keyB = idToKey.get(m.archetypeIdB)
    if (!keyA || !keyB) continue
    const split = archetypeMatchupSplit(m)
    if (keyA === keyB) {
      add(keyA, mirrorSplit(split))
    } else {
      add(keyA, split)
      add(keyB, otherSide(split))
    }
  }
  return new Map([...splits].map(([key, split]) => [key, splitRates(split)]))
}

// Archetype-vs-archetype win rate matrix: every archetype with at least
// `minMetaShare`% of the meta, most played first, and the rolled-up record of
// each ordered pair. duels.ink's `archetypeMatchups` are per build variant
// (profile id), so they're summed into the same colors+name groups as
// aggregateArchetypes. `cell(rowKey, colKey)` is the row archetype's record
// against the column archetype, or null if they never met. On the diagonal
// (mirror) `firstPlayerWinRate` is the win rate of whoever went first —
// duels.ink records first-player games from side A, which in a mirror is
// simply the first player. Every cell also has the row archetype's record on
// the play and on the draw (`play`, `draw`); a mirror's count both seats.
export function archetypeMatrix(stats, { minMetaShare = 1 } = {}) {
  const totalGames = stats?.activity?.totalGames ?? 0
  const aggregates = aggregateArchetypes(stats?.profiles)
  const idToKey = new Map()
  for (const a of aggregates) for (const id of a.ids) idToKey.set(id, a.key)

  const totals = new Map() // "rowKey::colKey" -> { games, wins, firstPlayerGames, firstPlayerWins, split }
  const add = (row, col, games, wins, split, firstPlayerGames = 0, firstPlayerWins = 0) => {
    const k = `${row}::${col}`
    const t = totals.get(k) ?? { games: 0, wins: 0, firstPlayerGames: 0, firstPlayerWins: 0, split: null }
    t.games += games
    t.wins += wins
    t.firstPlayerGames += firstPlayerGames
    t.firstPlayerWins += firstPlayerWins
    t.split = addSplits(t.split, split)
    totals.set(k, t)
  }
  for (const m of stats?.archetypeMatchups ?? []) {
    const keyA = idToKey.get(m.archetypeIdA)
    const keyB = idToKey.get(m.archetypeIdB)
    if (!keyA || !keyB) continue
    const split = archetypeMatchupSplit(m)
    if (keyA === keyB) {
      add(keyA, keyB, m.games, m.winsA, mirrorSplit(split), m.firstPlayerGames, m.firstPlayerWins)
    } else {
      add(keyA, keyB, m.games, m.winsA, split)
      add(keyB, keyA, m.games, m.games - m.winsA, otherSide(split))
    }
  }

  const archetypes = aggregates
    .filter(a => metaShare(a.gamesPlayed, totalGames) >= minMetaShare)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed)

  function cell(rowKey, colKey) {
    const t = totals.get(`${rowKey}::${colKey}`)
    if (!t || t.games === 0) return null
    return {
      games: t.games,
      winRate: (t.wins / t.games) * 100,
      firstPlayerWinRate: t.firstPlayerGames > 0 ? (t.firstPlayerWins / t.firstPlayerGames) * 100 : null,
      ...splitRates(t.split),
    }
  }

  return { archetypes, cell }
}
