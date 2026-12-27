import { Fragment } from 'react'
import { InkIcons } from '../InkIcons'
import { metaShare } from '../../lib/metaSynthesis'
import { winRateTone } from '../../lib/winrateMatrixView'
import { StatsTable, ArchetypeCell, DrillInRow } from './StatsTable'

function WinRate({ value }) {
  return <td className={`py-1.5 px-3 text-right font-semibold ${winRateTone(value)}`}>{value.toFixed(1)}%</td>
}

// A win rate on one side of the coin toss ({ games, winRate } from
// splitRates), with its sample in the tooltip; a dash without games.
function SideRate({ side, unit }) {
  if (side.winRate == null) return <td className="py-1.5 px-3 text-right text-gray-400">–</td>
  return (
    <td
      className={`py-1.5 px-3 text-right font-semibold ${winRateTone(side.winRate)}`}
      title={`${Math.round(side.games).toLocaleString()} ${unit}`}
    >
      {side.winRate.toFixed(1)}%
    </td>
  )
}

function Games({ value }) {
  return <td className="py-1.5 px-3 text-right text-gray-400">{value.toLocaleString()}</td>
}

function MetaShare({ games, totalGames }) {
  return <td className="py-1.5 px-3 text-right text-gray-600">{metaShare(games, totalGames).toFixed(1)}%</td>
}

// One archetype's win rate against each archetype (archetypeMatchupSummary rows).
function ArchetypeMatchups({ rows, archetypesByKey, unit }) {
  if (rows.length === 0) return <p className="text-sm text-gray-500">No head-to-head data available for this archetype.</p>
  return (
    <StatsTable
      head={<>
        <th className="py-2 px-3">Opponent</th>
        <th className="py-2 px-3 text-right">Win Rate</th>
        <th className="py-2 px-3 text-right">On the play</th>
        <th className="py-2 px-3 text-right">On the draw</th>
        <th className="py-2 px-3 text-right">Games</th>
      </>}
    >
      {rows.map(m => {
        const opponent = archetypesByKey.get(m.key)
        return (
          <tr key={m.key} className="border-b border-gray-100">
            <ArchetypeCell colors={opponent.colors} name={<>{opponent.archetypeName}{m.isMirror ? ' (mirror)' : ''}</>} />
            <WinRate value={m.winRate} />
            <SideRate side={m.play} unit={unit} />
            <SideRate side={m.draw} unit={unit} />
            <Games value={m.games} />
          </tr>
        )
      })}
    </StatsTable>
  )
}

// The Win Rates list: every ink pair, or every archetype with the focused
// one's matchups in a row beneath it. `focusedMatchups` are the rows for
// `focusedKey`. Ink pairs and archetypes each carry `play` and `draw`.
export function WinRateList({ groupBy, inkPairs, archetypes, totalGames, unit, focusedKey, focusedMatchups, onFocus }) {
  const archetypesByKey = new Map(archetypes.map(a => [a.key, a]))
  return (
    <StatsTable
      head={<>
        <th className="py-2 px-3">{groupBy === 'archetypes' ? 'Archetype' : 'Ink pair'}</th>
        <th className="py-2 px-3 text-right">Win Rate</th>
        <th className="py-2 px-3 text-right">On the play</th>
        <th className="py-2 px-3 text-right">On the draw</th>
        <th className="py-2 px-3 text-right">% of Meta</th>
        <th className="py-2 px-3 text-right">Games</th>
      </>}
    >
      {groupBy === 'colors' && inkPairs.map(cp => (
        <tr key={JSON.stringify(cp.colors)} className="border-b border-gray-100">
          <td className="py-1.5 px-3"><InkIcons colors={cp.colors} size={16} /></td>
          <WinRate value={cp.winRate} />
          <SideRate side={cp.play} unit={unit} />
          <SideRate side={cp.draw} unit={unit} />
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
            <SideRate side={a.play} unit={unit} />
            <SideRate side={a.draw} unit={unit} />
            <MetaShare games={a.gamesPlayed} totalGames={totalGames} />
            <Games value={a.gamesPlayed} />
          </tr>
          {focusedKey === a.key && (
            <DrillInRow colSpan={6} title={<>{a.name}: win rate vs each archetype ({unit})</>}>
              <ArchetypeMatchups rows={focusedMatchups} archetypesByKey={archetypesByKey} unit={unit} />
            </DrillInRow>
          )}
        </Fragment>
      ))}
    </StatsTable>
  )
}
