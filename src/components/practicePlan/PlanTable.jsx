import { InkIcons } from '../InkIcons'
import { winrateTextColor, deltaColor } from '../../lib/statColors'
import { ROGUE_THRESHOLD, MIN_PERSONAL_GAMES } from '../../lib/practicePlan'

function SortHeader({ id, label, arrow, sortBy, onSort, title }) {
  return (
    <th
      className={`text-right px-3 py-2 cursor-pointer hover:text-gray-900 ${sortBy === id ? 'text-gray-900' : ''}`}
      onClick={() => onSort(id)}
      title={title}
    >
      {`${label} `}{sortBy === id && arrow}
    </th>
  )
}

function Flag({ className, children }) {
  return <span className={`text-xs px-1.5 py-0.5 rounded border ${className}`}>{children}</span>
}

function PlanRow({ row, onMeta }) {
  const lowSample = !row.personal || row.personal.games < MIN_PERSONAL_GAMES
  const underperforming = row.delta != null && row.delta <= -8
  return (
    <tr className={`border-t border-gray-100 ${row.isRogue ? 'opacity-50' : ''}`}>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <InkIcons colors={row.colors} size={20} />
          <span className="text-gray-800">{row.colors.join(' / ')}</span>
          {underperforming && <Flag className="bg-red-50 text-red-700 border-red-200">underperforming</Flag>}
          {lowSample && <Flag className="bg-gray-50 text-gray-600 border-gray-200">low sample</Flag>}
          {row.isRogue && <Flag className="bg-gray-50 text-gray-500 border-gray-200">rogue (&lt;{ROGUE_THRESHOLD}%)</Flag>}
        </div>
      </td>
      <td className="px-3 py-2 text-right">
        <input
          type="number"
          min="0"
          max="100"
          step="0.5"
          value={Number(row.metaPct.toFixed(1))}
          onChange={e => onMeta(row.key, Number(e.target.value))}
          className="w-16 text-right border border-gray-200 rounded px-2 py-1 text-sm"
        />
        <span className="text-gray-400 ml-1">%</span>
      </td>
      <td className={`px-3 py-2 text-right ${winrateTextColor(row.personalWR)}`}>
        {row.personalWR != null ? `${row.personalWR.toFixed(0)}%` : '—'}
        <span className="text-xs text-gray-400 ml-1">
          {row.personal ? `(${row.personal.wins}-${row.personal.losses})` : '(0-0)'}
        </span>
      </td>
      <td className={`px-3 py-2 text-right ${winrateTextColor(row.publicWR)}`}>
        {row.publicWR != null ? `${row.publicWR.toFixed(0)}%` : '—'}
      </td>
      <td className="px-3 py-2 text-right text-xs text-gray-600" title={`source: ${row.splitSource}`}>
        {(row.wrPlay * 100).toFixed(0)} / {(row.wrDraw * 100).toFixed(0)}
      </td>
      <td className={`px-3 py-2 text-right ${deltaColor(row.delta)}`}>
        {row.delta != null ? `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(0)}` : '—'}
      </td>
      <td className="px-3 py-2 text-right text-gray-700">
        {row.liftPP > 0.05 ? `+${row.liftPP.toFixed(2)} pp` : '—'}
      </td>
      <td className="px-3 py-2 text-right font-semibold text-gray-900">
        {row.recommendedReps}
      </td>
    </tr>
  )
}

// The matchup table: one practicePlan row per opposing ink pair, with an
// editable meta share and sortable columns.
export function PlanTable({ rows, sortBy, onSort, onMeta }) {
  const sort = { sortBy, onSort }
  return (
    <div className="overflow-x-auto border border-gray-200 rounded-lg">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="text-left px-3 py-2">Opponent</th>
            <SortHeader id="meta" label="Expected meta %" arrow="↓" {...sort} />
            <SortHeader id="personal" label="Your WR" arrow="↑" {...sort} />
            <SortHeader id="public" label="Public WR" arrow="↑" {...sort} />
            <th className="text-right px-3 py-2" title="Game-1 win rate on the play / on the draw">Play / Draw</th>
            <th className="text-right px-3 py-2">Δ</th>
            <SortHeader id="lift" label="Lift if practiced" arrow="↓" title="Event WR lift if you bring this matchup to its ceiling" {...sort} />
            <SortHeader id="impact" label="Practice reps" arrow="↓" {...sort} />
          </tr>
        </thead>
        <tbody>
          {rows.map(row => <PlanRow key={row.key} row={row} onMeta={onMeta} />)}
        </tbody>
      </table>
    </div>
  )
}
