import { deckKey, groupMatches } from '../../lib/matchHistory'
import { CHECKBOX, GameRow, MatchGroup } from './GameRows'

const TH = 'py-2 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide'

// The games table: a Bo3's games grouped into one expandable row, every other
// game its own row. `onToggle(gameIds)` toggles a row or a whole series.
export function MatchTable({ games, selected, allSelected, someSelected, onToggle, onToggleAll, deckNames }) {
  const deckName = (game) => deckNames[deckKey(game)] ?? null
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse max-sm:block max-sm:[&>*]:block">
        <thead>
          <tr className="border-b border-gray-200 max-sm:block">
            <th className="py-2 pl-3 pr-1 max-sm:block max-sm:pl-2">
              <label><input
                type="checkbox"
                checked={allSelected}
                ref={el => { if (el) el.indeterminate = someSelected }}
                onChange={onToggleAll}
                className={CHECKBOX}
              />
              <span className="sm:hidden ml-2 align-middle text-xs font-semibold text-gray-500 uppercase tracking-wide">Select all</span></label>
            </th>
            <th className={`${TH} max-sm:hidden`}>Date</th>
            <th className={`${TH} hidden sm:table-cell`}>Queue</th>
            <th className={`${TH} max-sm:hidden`}>Result</th>
            <th className={`${TH} max-sm:hidden`}>Your Colors</th>
            <th className={`${TH} max-sm:hidden`}>Opp Colors</th>
            <th className={`${TH} max-sm:hidden`}>Opponent</th>
            <th className={`${TH} max-sm:hidden`}>Score</th>
            <th className={`${TH} max-sm:hidden text-center`}>MMR Δ</th>
            <th className="py-2 px-3 hidden sm:table-cell" />
          </tr>
        </thead>
        <tbody>
          {groupMatches(games).map((item, i) =>
            item.type === 'match' ? (
              <MatchGroup
                key={item.match_id}
                games={item.games}
                selected={selected}
                onToggle={onToggle}
                deckName={deckName(item.games[0])}
              />
            ) : (
              <GameRow
                key={item.game.game_id ?? i}
                game={item.game}
                selected={selected.has(item.game.game_id)}
                onToggle={onToggle}
                deckName={deckName(item.game)}
              />
            )
          )}
        </tbody>
      </table>
    </div>
  )
}
