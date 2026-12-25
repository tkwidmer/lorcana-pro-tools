import { mmrRange } from '../../lib/analyticsOverview'
import { StatTile } from './StatTile'

const SMALL = 'text-base font-bold text-gray-900 leading-tight'
const pct = ({ wins, games }) => Math.round(wins / games * 100)
const record = ({ wins, games }) => <>{wins}–{games - wins}</>

// Counts over the filtered games, whether or not my side of them is known.
export function LibraryStats({ games, importedCount }) {
  const turns = games.reduce((sum, g) => sum + (g.turnCount || 0), 0)
  const playTime = games.reduce((sum, g) => sum + (g.duration_seconds || 0), 0)
  const mmr = mmrRange(games)
  return (
    <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
      <StatTile label="Total Games" value={games.length} />
      <StatTile label="Imported" value={importedCount} />
      <StatTile label="Personal" value={games.length - importedCount} valueClassName="text-2xl font-bold text-gray-600" />
      <StatTile label="Avg Turns" value={Math.round(turns / games.length)} />
      <StatTile label="MMR Range" value={mmr.tracked ? `${mmr.low}–${mmr.peak}` : '—'} hint={<>{mmr.tracked} games tracked</>} valueClassName={SMALL} />
      <StatTile label="Play Time" value={<>{Math.floor(playTime / 3600)}h {Math.floor((playTime % 3600) / 60)}m</>} hint={<>{turns} turns</>} valueClassName={SMALL} />
    </div>
  )
}

// My record over the games where my side is known: `record` is summarizeRecord()'s.
export function RecordStats({ record: { first, second, matches, ...overall } }) {
  const tile = 'border-gray-200 p-4 bg-gray-50'
  return (
    <div className="mb-8 grid grid-cols-2 md:grid-cols-4 gap-3">
      <StatTile className={tile} label="Overall" value={<>{(overall.wins / overall.games * 100).toFixed(0)}%</>} hint={record(overall)} />
      {first.games > 0 && <StatTile className={tile} label="Going 1st" value={<>{pct(first)}%</>} hint={record(first)} />}
      {second.games > 0 && <StatTile className={tile} label="Going 2nd" value={<>{pct(second)}%</>} hint={record(second)} />}
      {matches.played > 0 && (
        <StatTile className={tile} label="BO3 Matches" value={<>{matches.wins}–{matches.losses}</>} hint={<>{matches.played} match{matches.played !== 1 ? 'es' : ''}</>} />
      )}
    </div>
  )
}
