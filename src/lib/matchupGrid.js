// The Analytics matchup matrix: my ink pairs down the side, opponents' across
// the top, from buildWinrateMatrixFromGames()'s matchups (colorsA is my deck).

const key = colors => JSON.stringify(colors)

// The same matchup seen from the other deck: wins become losses, and the
// games I went first are the ones they went second.
export function flipMatchup(m) {
  return {
    ...m,
    colorsA: m.colorsB,
    colorsB: m.colorsA,
    winsA: m.games - m.winsA,
    gamesFirst: m.gamesSecond,
    winsFirst: m.gamesSecond - m.winsSecond,
    gamesSecond: m.gamesFirst,
    winsSecond: m.gamesFirst - m.winsFirst,
    winRateFirst: m.gamesSecond > 0 ? ((m.gamesSecond - m.winsSecond) / m.gamesSecond * 100) : null,
    winRateSecond: m.gamesFirst > 0 ? ((m.gamesFirst - m.winsFirst) / m.gamesFirst * 100) : null,
  }
}

// rows and columns are { colors, wins, games }, most games first (a column's
// wins are the opponent's). cell(mine, theirs) is the matchup, flipped from
// the reverse pairing when only that one was recorded, or undefined.
export function matchupGrid(matchups) {
  const rows = new Map()
  const columns = new Map()
  const byPair = new Map()
  const add = (map, colors, wins, games) => {
    if (!map.has(key(colors))) map.set(key(colors), { colors, wins: 0, games: 0 })
    map.get(key(colors)).wins += wins
    map.get(key(colors)).games += games
  }
  for (const m of matchups) {
    add(rows, m.colorsA, m.winsA, m.games)
    add(columns, m.colorsB, m.games - m.winsA, m.games)
    byPair.set(`${key(m.colorsA)}-${key(m.colorsB)}`, m)
  }
  const byGames = map => [...map.values()].sort((a, b) => b.games - a.games)
  return {
    rows: byGames(rows),
    columns: byGames(columns),
    cell(mine, theirs) {
      const direct = byPair.get(`${key(mine)}-${key(theirs)}`)
      if (direct) return direct
      const reverse = byPair.get(`${key(theirs)}-${key(mine)}`)
      return reverse && flipMatchup(reverse)
    },
  }
}

// Cell background for a win rate of 0-100.
export function matchupCellColor(winRate) {
  if (winRate >= 60) return 'bg-green-300'
  if (winRate >= 55) return 'bg-green-200'
  if (winRate >= 51) return 'bg-green-100'
  if (winRate >= 49) return 'bg-gray-50'
  if (winRate >= 45) return 'bg-red-100'
  if (winRate >= 40) return 'bg-red-200'
  return 'bg-red-300'
}
