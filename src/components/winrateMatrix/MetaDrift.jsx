import { archetypeDrift, archetypeMatchupDrift, completeWeekSpan } from '../../lib/metaDrift'
import { FilterPills } from '../ui/FilterPill'
import { DrillInRow } from './StatsTable'
import { DriftTable } from './DriftTable'

const SORTS = [{ id: 'games', label: 'Games' }, { id: 'winRate', label: 'Win rate' }]

// The open Archetype Meta Drift section: each archetype's win rate and share
// of the meta week by week, with the focused archetype's matchups over the
// same weeks beneath its row. `weeks` is the oldest-first [{ week, stats }]
// the page fetched, `loadingCount` how many it asked for.
export function MetaDrift({ weeks, loading, loadingCount, error, unit, sort, onSort, focusKey, onFocus }) {
  if (error) return <p className="text-sm text-red-700">Couldn't load weekly stats: {error}</p>
  if (loading) return <p className="text-sm text-gray-500">Loading the last {loadingCount} weeks...</p>

  const span = completeWeekSpan(weeks)
  if (span.completeCount < 2) {
    return <p className="text-sm text-gray-500">Not enough complete weeks of data in this era yet to compare.</p>
  }

  const weekStats = weeks.map(w => w.stats)
  const range = { fromIndex: 0, toIndex: span.completeCount - 1, sortBy: sort }
  const latestLabel = weeks[span.completeCount - 1].week.label
  const renderMatchups = row => {
    const matchups = archetypeMatchupDrift(weekStats, row.key, range)
    return (
      <DrillInRow colSpan={weeks.length + 3} title={<>{row.name}: win rate vs each archetype, by week ({unit})</>}>
        {matchups.length === 0
          ? <p className="text-sm text-gray-500">Not enough head-to-head data for this archetype.</p>
          : <DriftTable heading="Opponent" weeks={weeks} span={span} rows={matchups} />}
      </DrillInRow>
    )
  }

  return (
    <>
      <p className="text-sm text-gray-500 mb-3">
        Win rate each week, with games and % of the meta (share of all decks played that week) underneath. The last two columns are the change over the latest complete week alone, and the overall change from the first week shown ({weeks[0].week.label}) to the latest complete week ({latestLabel}).
      </p>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-sm font-semibold text-gray-900">Sort by {latestLabel}:</span>
        <FilterPills options={SORTS} value={sort} onChange={onSort} />
      </div>
      <DriftTable
        heading="Archetype"
        className="mb-6"
        weeks={weeks}
        span={span}
        rows={archetypeDrift(weekStats, range)}
        focusKey={focusKey}
        onFocus={onFocus}
        renderFocus={renderMatchups}
      />
    </>
  )
}
