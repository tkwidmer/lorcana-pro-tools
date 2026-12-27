import { InkIcons } from '../InkIcons'
import { winrateCellColor } from '../../lib/statColors'

// Win rate grid: each item (row) against each item (column). `getCell`
// returns { games, winRate, firstPlayerWinRate, play, draw } or null. Mirror
// cells show the first player's win rate; cells under `minGames` are blanked
// but keep their count in the tooltip. With `turn` 'play' or 'draw' every
// cell is the row's { games, winRate } on that side of the coin toss instead. Items with a `label` (archetypes) get a wider
// row header and names under the column icons.
export function MatrixGrid({ items, getCell, minGames, unit, turn = 'all' }) {
  const side = turn === 'play' ? ' on the play' : turn === 'draw' ? ' on the draw' : ''
  const labeled = items.some(item => item.label)
  const rowHeader = labeled ? 'w-28 sm:w-40 justify-start px-1 sm:px-2 gap-1 sm:gap-2' : 'w-16 justify-center'
  return (
    <div className="overflow-x-auto border border-gray-200 rounded-lg">
      <div className="inline-flex flex-col gap-1 p-4 bg-white">
        <div className="inline-flex gap-1">
          <div className={`${labeled ? 'w-28 sm:w-40' : 'w-16'} flex-shrink-0`} />
          {items.map(item => (
            <div key={item.key} className={`w-16 ${labeled ? 'h-20 justify-end pb-1' : 'h-16 justify-center'} flex-shrink-0 flex flex-col items-center gap-1`}>
              <InkIcons colors={item.colors} size={labeled ? 16 : 20} />
              {item.label && <div className="text-xs leading-tight text-center text-gray-600 line-clamp-2" title={item.label}>{item.label}</div>}
            </div>
          ))}
        </div>

        {items.map(row => (
          <div key={row.key} className="inline-flex gap-1">
            <div className={`${rowHeader} h-16 flex-shrink-0 flex items-center border border-gray-100 sticky left-0 z-[5] bg-white`}>
              <InkIcons colors={row.colors} size={labeled ? 16 : 20} />
              {row.label && <span className="text-xs font-medium text-gray-900 leading-tight line-clamp-2 wrap-anywhere">{row.label}</span>}
            </div>
            {items.map(col => {
              const cell = getCell(row.key, col.key)
              const matchup = cell && side ? cell[turn] : cell
              const isMirror = !side && row.key === col.key
              const winRate = matchup && (isMirror ? matchup.firstPlayerWinRate : matchup.winRate)
              if (!matchup || matchup.games < minGames || winRate == null) {
                return (
                  <div
                    key={col.key}
                    className="w-16 h-16 flex-shrink-0 bg-gray-50 border border-gray-100"
                    title={matchup ? `${matchup.games.toLocaleString()} ${unit}${side}: too few to show` : undefined}
                  />
                )
              }
              return (
                <div key={col.key} className="w-16 h-16 flex-shrink-0 relative group">
                  <div className={`w-16 h-16 rounded p-1 text-center flex flex-col items-center justify-center text-xs font-semibold text-gray-900 ${winrateCellColor(winRate, isMirror)}`}>
                    <div>{winRate.toFixed(0)}%</div>
                    <div className="text-xs text-gray-600">{(matchup.games / 1000).toFixed(1)}k</div>
                  </div>
                  <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                    {row.label ? `${row.label} vs ${col.label}: ` : ''}{Math.round(matchup.games).toLocaleString()} {unit}{side}{isMirror ? ' (1st player)' : ''}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
