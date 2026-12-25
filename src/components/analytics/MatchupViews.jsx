import { InkIcon as InkImg } from '../InkIcons'
import { buildWinrateMatrixFromGames } from '../../lib/buildWinrateMatrix'
import { analyzeOpponentMetagame } from '../../lib/metagameAnalysis'
import { matchupGrid, matchupCellColor } from '../../lib/matchupGrid'

function DeckHeader({ label, colors }) {
  return (
    <div className="flex flex-col items-center gap-0.5 text-center">
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <div className="flex items-center gap-0.5">
        {colors.map(c => <InkImg key={c} color={c} size="w-4 h-4" />)}
      </div>
    </div>
  )
}

const sideRecord = (wins, games) => (games > 0 ? `${Math.round(wins / games * 100)}% (${games})` : null)

function MatchupCell({ matchup }) {
  if (!matchup) return <div className="w-24 h-20 flex-shrink-0 bg-gray-50 border border-gray-100" />

  const winRate = (matchup.winsA / matchup.games * 100).toFixed(0)
  const firstStr = sideRecord(matchup.winsFirst, matchup.gamesFirst)
  const secondStr = sideRecord(matchup.winsSecond, matchup.gamesSecond)

  return (
    <div className={`w-24 h-28 flex-shrink-0 border border-gray-200 flex flex-col items-center justify-center text-center group relative cursor-help px-1 ${matchupCellColor(winRate)}`}>
      <div className="text-sm font-bold text-gray-900">{winRate}%</div>
      <div className="text-xs text-gray-600">{matchup.winsA}W-{matchup.games - matchup.winsA}L</div>
      {(firstStr || secondStr) && (
        <div className="mt-1 text-xs text-gray-500 leading-tight">
          {firstStr && <div>1st: {firstStr}</div>}
          {secondStr && <div>2nd: {secondStr}</div>}
        </div>
      )}
      <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
        {matchup.games} games
      </div>
    </div>
  )
}

export function MatchupMatrixView({ games }) {
  const { matchups } = buildWinrateMatrixFromGames(games)

  if (matchups.length === 0) {
    return <div className="text-sm text-gray-500">No matchup data available</div>
  }

  const { rows, columns, cell } = matchupGrid(matchups)

  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        <div className="flex mb-2">
          <div className="w-24 h-16 flex-shrink-0" />
          {columns.map((column, colIdx) => (
            <div key={colIdx} className="w-24 h-16 flex-shrink-0 flex items-center justify-center text-xs font-semibold">
              <DeckHeader label="OPP" colors={column.colors} />
            </div>
          ))}
        </div>

        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="flex mb-2">
            <div className="w-24 h-28 flex-shrink-0 flex items-center justify-center text-xs font-semibold border-r border-gray-100">
              <DeckHeader label="YOU" colors={row.colors} />
            </div>
            {columns.map((column, colIdx) => (
              <MatchupCell key={colIdx} matchup={cell(row.colors, column.colors)} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function OpponentMetagameView({ games }) {
  const metagame = analyzeOpponentMetagame(games)

  if (metagame.length === 0) {
    return <div className="text-sm text-gray-500">No opponent deck data available</div>
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {metagame.map(deck => {
          const winRate = parseFloat(deck.winRate)
          const share = parseFloat(deck.percentage)
          return (
            <div key={deck.colorString}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-gray-900 flex-shrink-0">{deck.colors.length > 0 ? deck.colors.map(c => c.charAt(0).toUpperCase()).join('/') : 'Unknown'}</span>
                  {deck.colors.length > 0 && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {deck.colors.map(c => <InkImg key={c} color={c} size="w-4 h-4" />)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 flex-shrink-0 text-sm ml-4">
                  <span className="text-gray-600">{deck.gameCount}g</span>
                  <span className={`font-medium w-12 text-right ${winRate >= 55 ? 'text-green-600' : winRate <= 45 ? 'text-red-500' : 'text-gray-500'}`}>{deck.winRate}% WR</span>
                  <span className="font-semibold text-gray-900 w-12 text-right">{deck.percentage}%</span>
                </div>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-6 overflow-hidden">
                <div className="h-full bg-blue-500 transition-all flex items-center justify-center" style={{ width: `${share}%` }}>
                  {share > 8 && <span className="text-xs font-semibold text-white">{deck.percentage}%</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
