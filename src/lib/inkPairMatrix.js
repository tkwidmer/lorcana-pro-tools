// Winrate Matrix's ink-pair view of a duels.ink /api/stats/meta response:
// `colorPairs` are the pairs with their overall records, `matchups` the
// head-to-head records, stored once per pair of ink pairs.

const pairKey = colors => JSON.stringify(colors)

function twoInkPairs(stats) {
  return (stats.colorPairs || []).filter(cp => cp.colors.length === 2)
}

// The matrix: two-ink pairs that appear in a matchup, best win rate first,
// and `cell(rowKey, colKey)`, the row pair's record against the column pair
// (null when they never met). A matchup is stored from one side; read from
// the other, its wins and win rate are flipped.
export function inkPairMatrix(stats) {
  const matchups = stats.matchups || []
  const cells = new Map()
  const seen = new Set()
  for (const m of matchups) {
    const a = pairKey(m.colorsA)
    const b = pairKey(m.colorsB)
    cells.set(`${a}-${b}`, { ...m, isReverse: false })
    cells.set(`${b}-${a}`, {
      ...m,
      colorsA: m.colorsB,
      colorsB: m.colorsA,
      winsA: m.games - m.winsA,
      winRate: 100 - m.winRate,
      isReverse: true,
    })
    if (Array.isArray(m.colorsA) && m.colorsA.length === 2) seen.add(a)
    if (Array.isArray(m.colorsB) && m.colorsB.length === 2) seen.add(b)
  }
  const pairs = twoInkPairs(stats)
    .filter(cp => seen.has(pairKey(cp.colors)))
    .sort((x, y) => y.winRate - x.winRate)
    .map(cp => ({ key: pairKey(cp.colors), colors: cp.colors, winRate: cp.winRate, games: cp.games }))
  return { pairs, cell: (rowKey, colKey) => cells.get(`${rowKey}-${colKey}`) ?? null }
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
