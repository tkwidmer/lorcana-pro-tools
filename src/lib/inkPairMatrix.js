// Winrate Matrix's ink-pair view of a duels.ink /api/stats/meta response:
// `colorPairs` are the pairs with their overall records, `matchups` the
// head-to-head records, stored once per pair of ink pairs.

import { turnOrderSplit, otherSide, addSplits, mirrorSplit, splitRates } from './turnOrder'

const pairKey = colors => JSON.stringify(colors)

// Side A's record by turn order. The feed gives the first-player win rate
// rather than a count of wins, so the wins are the rate times the games.
function matchupSplit(m) {
  if (m.firstPlayerGames == null) return null
  return turnOrderSplit({
    games: m.games,
    wins: m.winsA,
    firstPlayerGames: m.firstPlayerGames,
    firstPlayerWins: ((m.firstPlayerWinRate ?? 0) / 100) * m.firstPlayerGames,
  })
}

function twoInkPairs(stats) {
  return (stats.colorPairs || []).filter(cp => cp.colors.length === 2)
}

// The matrix: two-ink pairs that appear in a matchup, best win rate first,
// and `cell(rowKey, colKey)`, the row pair's record against the column pair
// (null when they never met). A matchup is stored from one side; read from
// the other, its wins and win rate are flipped. Each cell also carries the
// row pair's record on the play and on the draw (`play`, `draw`, as
// splitRates gives them); on a mirror those count both seats.
export function inkPairMatrix(stats) {
  const matchups = stats.matchups || []
  const cells = new Map()
  const seen = new Set()
  for (const m of matchups) {
    const a = pairKey(m.colorsA)
    const b = pairKey(m.colorsB)
    const split = matchupSplit(m)
    if (a === b) {
      cells.set(`${a}-${b}`, { ...m, isReverse: false, ...splitRates(mirrorSplit(split)) })
    } else {
      cells.set(`${a}-${b}`, { ...m, isReverse: false, ...splitRates(split) })
      cells.set(`${b}-${a}`, {
        ...m,
        colorsA: m.colorsB,
        colorsB: m.colorsA,
        winsA: m.games - m.winsA,
        winRate: 100 - m.winRate,
        isReverse: true,
        ...splitRates(otherSide(split)),
      })
    }
    if (Array.isArray(m.colorsA) && m.colorsA.length === 2) seen.add(a)
    if (Array.isArray(m.colorsB) && m.colorsB.length === 2) seen.add(b)
  }
  const pairs = twoInkPairs(stats)
    .filter(cp => seen.has(pairKey(cp.colors)))
    .sort((x, y) => y.winRate - x.winRate)
    .map(cp => ({ key: pairKey(cp.colors), colors: cp.colors, winRate: cp.winRate, games: cp.games }))
  return { pairs, cell: (rowKey, colKey) => cells.get(`${rowKey}-${colKey}`) ?? null }
}

// Every two-ink pair, most played first, with its record on the play and on
// the draw (`play`, `draw`) summed over its matchups.
export function inkPairList(stats) {
  const splits = new Map()
  const add = (key, split) => splits.set(key, addSplits(splits.get(key), split))
  for (const m of stats.matchups || []) {
    const a = pairKey(m.colorsA)
    const b = pairKey(m.colorsB)
    const split = matchupSplit(m)
    if (a === b) {
      add(a, mirrorSplit(split))
    } else {
      add(a, split)
      add(b, otherSide(split))
    }
  }
  return twoInkPairs(stats)
    .sort((a, b) => b.games - a.games)
    .map(cp => ({ ...cp, ...splitRates(splits.get(pairKey(cp.colors))) }))
}

// In bo3 queues duels.ink counts matchups[].games in finished matches, not
// individual games (documented; activity.totalGames still counts games).
export function matchupUnit(stats) {
  return stats.meta.queues.active.find(q => q.id === stats.meta.queueId).gameMode === 'bo3' ? 'matches' : 'games'
}
