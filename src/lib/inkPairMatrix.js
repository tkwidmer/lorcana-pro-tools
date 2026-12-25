// Winrate Matrix's ink-pair view of a duels.ink /api/stats/meta response:
// `colorPairs` are the pairs with their overall records, `matchups` the
// head-to-head records, stored once per pair of ink pairs.

import { matchupKey } from './inkColors'
import { matchupLookup } from './practicePlan'

function twoInkPairs(stats) {
  return (stats.colorPairs || []).filter(cp => cp.colors.length === 2)
}

// The matrix: two-ink pairs that appear in a matchup, best win rate first,
// and `cell(rowKey, colKey)`, the row pair's record against the column pair
// (null when they never met), from practicePlan's matchupLookup(): a matchup
// is stored from one side and flipped when read from the other, and a mirror
// is read as stored. Keys are matchupKey()s.
export function inkPairMatrix(stats) {
  const cells = matchupLookup(stats)
  const seen = new Set((stats.matchups || []).flatMap(m => [matchupKey(m.colorsA), matchupKey(m.colorsB)]))
  const pairs = twoInkPairs(stats)
    .map(cp => ({ key: matchupKey(cp.colors), colors: cp.colors, winRate: cp.winRate, games: cp.games }))
    .filter(cp => seen.has(cp.key))
    .sort((x, y) => y.winRate - x.winRate)
  return { pairs, cell: (rowKey, colKey) => cells.get(`${rowKey}|${colKey}`) ?? null }
}

// Every two-ink pair, most played first.
export function inkPairList(stats) {
  return twoInkPairs(stats).sort((a, b) => b.games - a.games)
}

// In bo3 queues duels.ink counts matchups[].games in finished matches, not
// individual games (documented; activity.totalGames still counts games).
export function matchupUnit(stats) {
  return stats.meta.queues.active.find(q => q.id === stats.meta.queueId).gameMode === 'bo3' ? 'matches' : 'games'
}
