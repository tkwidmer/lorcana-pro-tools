import { Fragment } from 'react'
import { InkIcons } from '../InkIcons'
import { metaShare } from '../../lib/metaSynthesis'
import { winRateTone } from '../../lib/winrateMatrixView'
import { StatsTable, ArchetypeCell, DrillInRow } from './StatsTable'

function WinRate({ value }) {
  return <td className={`py-1.5 px-3 text-right font-semibold ${winRateTone(value)}`}>{value.toFixed(1)}%</td>
}

function Games({ value }) {
  return <td className="py-1.5 px-3 text-right text-gray-400">{value.toLocaleString()}</td>
}

function MetaShare({ games, totalGames }) {
  return <td className="py-1.5 px-3 text-right text-gray-600">{metaShare(games, totalGames).toFixed(1)}%</td>
}

// One archetype's win rate against each archetype (archetypeMatchupSummary rows).
function ArchetypeMatchups({ rows, archetypesByKey }) {
  if (rows.length === 0) return <p className="text-sm text-gray-500">No head-to-head data available for this archetype.</p>
  return (
    <StatsTable
      head={<>
        <th className="py-2 px-3">Opponent</th>
        <th className="py-2 px-3 text-right">Win Rate</th>
        <th className="py-2 px-3 text-right">Games</th>
      </>}
    >
      {rows.map(m => {
        const opponent = archetypesByKey.get(m.key)
        return (
          <tr key={m.key} className="border-b border-gray-100">
            <ArchetypeCell colors={opponent.colors} name={<>{opponent.archetypeName}{m.isMirror ? ' (mirror)' : ''}</>} />
            <WinRate value={m.winRate} />
            <Games value={m.games} />
          </tr>
        )
      })}
    </StatsTable>
  )
}

// The Win Rates list: every ink pair, or every archetype with the focused
// one's matchups in a row beneath it. `focusedMatchups` are the rows for
// `focusedKey`.
export function WinRateList({ groupBy, inkPairs, archetypes, totalGames, unit, focusedKey, focusedMatchups, onFocus }) {
  const archetypesByKey = new Map(archetypes.map(a => [a.key, a]))
  return (
    <StatsTable
      head={<>
        <th className="py-2 px-3">{groupBy === 'archetypes' ? 'Archetype' : 'Ink pair'}</th>
        <th className="py-2 px-3 text-right">Win Rate</th>
        <th className="py-2 px-3 text-right">% of Meta</th>
        <th className="py-2 px-3 text-right">Games</th>
      </>}
    >
      {groupBy === 'colors' && inkPairs.map(cp => (
        <tr key={JSON.stringify(cp.colors)} className="border-b border-gray-100">
          <td className="py-1.5 px-3"><InkIcons colors={cp.colors} size={16} /></td>
          <WinRate value={cp.winRate} />
          <MetaShare games={cp.games} totalGames={totalGames} />
          <Games value={cp.games} />
        </tr>
      ))}
      {groupBy === 'archetypes' && archetypes.map(a => (
        <Fragment key={a.key}>
          <tr
            onClick={() => onFocus(a.key)}
            className={`border-b border-gray-100 cursor-pointer hover:bg-gray-50 ${focusedKey === a.key ? 'bg-gray-100' : ''}`}
          >
            <ArchetypeCell colors={a.colors} name={a.archetypeName} strong />
            <WinRate value={a.winRate} />
            <MetaShare games={a.gamesPlayed} totalGames={totalGames} />
            <Games value={a.gamesPlayed} />
          </tr>
          {focusedKey === a.key && (
            <DrillInRow colSpan={4} title={<>{a.name}: win rate vs each archetype ({unit})</>}>
              <ArchetypeMatchups rows={focusedMatchups} archetypesByKey={archetypesByKey} />
            </DrillInRow>
          )}
        </Fragment>
      ))}
    </StatsTable>
  )
}
