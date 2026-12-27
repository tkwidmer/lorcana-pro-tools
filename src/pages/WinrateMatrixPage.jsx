import { useState, useEffect } from 'react'
import { fetchStats } from '../lib/duelsApi'
import { aggregateArchetypes, archetypeMatchupSummary, archetypeMatrix, archetypeTurnOrder } from '../lib/metaSynthesis'
import { splitRates } from '../lib/turnOrder'
import { RANK_BANDS, bandLabel, bandRanks, loadFilters, parseMatrixFilters } from '../lib/metaFilters'
import { inkPairList, inkPairMatrix, matchupUnit } from '../lib/inkPairMatrix'
import { ARCHETYPE_CELL_MIN_GAMES, ARCHETYPE_MATRIX_MIN_META_SHARE, TURN_ORDERS, winRatesDescription } from '../lib/winrateMatrixView'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterPill, FilterPills } from '../components/ui/FilterPill'
import { SectionHeader } from '../components/winrateMatrix/SectionHeader'
import { MatrixGrid } from '../components/winrateMatrix/MatrixGrid'
import { WinRateList } from '../components/winrateMatrix/WinRateList'
import { MetaDrift } from '../components/winrateMatrix/MetaDrift'
import { writeJson } from '../lib/localJson'

const QUEUES = [
  { id: 'infinity-bo1', label: 'Infinity BO1' },
  { id: 'infinity-bo3', label: 'Infinity BO3' },
  { id: 'core-bo1', label: 'Core BO1' },
  { id: 'core-bo3', label: 'Core BO3' },
]

const BANDS = RANK_BANDS.map(band => ({ id: band, label: bandLabel(band, 'All Ranks') }))
const GROUPINGS = [{ id: 'archetypes', label: 'Archetypes' }, { id: 'colors', label: 'Ink pairs' }]
const LAYOUTS = [{ id: 'matrix', label: 'Matrix' }, { id: 'list', label: 'List' }]

const FILTERS_KEY = 'lorcana_winrate_matrix_filters'

// Meta Drift compares weeks within roughly the last month.
const DRIFT_WEEKS = 5

const toggled = key => prev => (prev === key ? null : key)

export function WinrateMatrixPage() {
  const stored = loadFilters(FILTERS_KEY, parseMatrixFilters)
  const [selectedQueue, setSelectedQueue] = useState(stored?.queue ?? 'core-bo1')
  const [selectedPeriod, setSelectedPeriod] = useState(stored?.period ?? 'all_time')
  const [selectedBand, setSelectedBand] = useState(stored?.band ?? 'ALL')
  const [availableWeeks, setAvailableWeeks] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [compareOpen, setCompareOpen] = useState(false)
  const [driftWeeks, setDriftWeeks] = useState([])
  const [driftLoading, setDriftLoading] = useState(false)
  const [driftError, setDriftError] = useState(null)
  const [driftFocusKey, setDriftFocusKey] = useState(null)
  const [driftSort, setDriftSort] = useState('games')

  const [matrixOpen, setMatrixOpen] = useState(true)
  const [groupBy, setGroupBy] = useState('archetypes')
  // Phones open on the list: the matrix is 30+ columns wide.
  const [layout, setLayout] = useState(() => (window.matchMedia('(max-width: 639px)').matches ? 'list' : 'matrix'))
  const [turn, setTurn] = useState('all')
  const [focusedArchetypeKey, setFocusedArchetypeKey] = useState(null)

  useEffect(() => {
    writeJson(FILTERS_KEY, {
      queue: selectedQueue,
      period: selectedPeriod,
      band: selectedBand,
    })
  }, [selectedQueue, selectedPeriod, selectedBand])

  useEffect(() => {
    const loadStats = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchStats({
          queue: selectedQueue,
          period: selectedPeriod,
          ranks: bandRanks(selectedBand),
        })
        setStats(data)
        if (data.meta?.availableWeeks) {
          setAvailableWeeks(data.meta.availableWeeks)
        }
      } catch (err) {
        // A restored "week:<date>" filter can point at a week duels.ink no longer
        // serves (weeks roll off over time) — fall back to All Time rather than
        // leaving a returning user stuck on a permanent error.
        if (selectedPeriod !== 'all_time') {
          setSelectedPeriod('all_time')
        } else {
          setError(err.message)
        }
      } finally {
        setLoading(false)
      }
    }

    loadStats()
  }, [selectedQueue, selectedPeriod, selectedBand])

  // Meta Drift fetches each of the last DRIFT_WEEKS weeks for this queue/rank
  // filter straight from duels.ink, so it works on a first visit — no locally
  // accumulated history needed. Independent of the selected period.
  useEffect(() => {
    if (!compareOpen || availableWeeks.length === 0) return
    let cancelled = false
    const loadDrift = async () => {
      setDriftLoading(true)
      setDriftError(null)
      try {
        const weeks = await Promise.all(availableWeeks.slice(-DRIFT_WEEKS).map(async week => ({
          week,
          stats: await fetchStats({ queue: selectedQueue, period: `week:${week.startDate}`, ranks: bandRanks(selectedBand) }),
        })))
        if (!cancelled) setDriftWeeks(weeks)
      } catch (err) {
        if (!cancelled) setDriftError(err.message)
      } finally {
        if (!cancelled) setDriftLoading(false)
      }
    }
    loadDrift()
    return () => { cancelled = true }
  }, [compareOpen, selectedQueue, selectedBand, availableWeeks])

  const status = loading ? <p className="text-gray-500">Loading stats...</p>
    : error ? (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-900 font-medium">Error loading stats:</p>
        <p className="text-red-700 text-sm">{error}</p>
      </div>
    )
    : !stats ? <p className="text-gray-500">No data available</p>
    : null
  if (status) {
    return (
      <div className="w-full px-6 py-8">
        <PageHeader title="Winrate Matrix" />
        {status}
      </div>
    )
  }

  // duels.ink also breaks each color pair down into named archetypes
  // (e.g. amber/emerald -> "Princess Aggro" vs "Elinor Circle") with their
  // own win rates and head-to-head records against other archetypes. Its
  // per-variant rows are grouped into the archetypes a player can actually
  // tell apart (see aggregateArchetypes).
  const turnOrder = archetypeTurnOrder(stats)
  const archetypes = aggregateArchetypes(stats.profiles)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed)
    .map(a => ({ ...a, ...(turnOrder.get(a.key) ?? splitRates(null)) }))
  const archetypeGrid = archetypeMatrix(stats, { minMetaShare: ARCHETYPE_MATRIX_MIN_META_SHARE })
  const inkPairGrid = inkPairMatrix(stats)
  const unit = matchupUnit(stats)
  const focusedMatchups = archetypes.some(a => a.key === focusedArchetypeKey)
    ? archetypeMatchupSummary(stats, focusedArchetypeKey, { minGames: 1 }).rows
    : []

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Winrate Matrix"
        description={`Head-to-head matchup winrates for ${stats.meta?.queue?.name || selectedQueue}`}
      />

      <div className="mb-8">
        <div className="flex flex-col sm:flex-row gap-6 mb-6">
          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-3">Queue</label>
            <div className="flex gap-2 flex-wrap">
              <FilterPills options={QUEUES} value={selectedQueue} onChange={setSelectedQueue} size="md" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-3">Period</label>
            <div className="flex gap-2 flex-wrap">
              <FilterPill size="md" active={selectedPeriod === 'all_time'} onClick={() => setSelectedPeriod('all_time')}>
                All Time
              </FilterPill>
              {availableWeeks.map(week => {
                const periodKey = `week:${week.startDate}`
                return (
                  <FilterPill
                    key={periodKey}
                    size="md"
                    className="whitespace-nowrap"
                    active={selectedPeriod === periodKey}
                    onClick={() => setSelectedPeriod(periodKey)}
                  >
                    {week.label}
                  </FilterPill>
                )
              })}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-3">Rank</label>
          <div className="flex gap-2 flex-wrap">
            <FilterPills options={BANDS} value={selectedBand} onChange={setSelectedBand} size="md" />
          </div>
        </div>
      </div>

      <div className="mb-8">
        <p className="text-sm text-gray-600">
          Total games: <span className="font-semibold text-gray-900">{stats.activity?.totalGames.toLocaleString() || 0}</span>
          {' '} • Unique players: <span className="font-semibold text-gray-900">{stats.activity?.uniquePlayers.toLocaleString() || 0}</span>
        </p>
      </div>

      {/* Win rates — archetypes (duels.ink's named archetypes, grouped) or ink
          pairs, as a head-to-head matrix or a list. */}
      <div className="mb-8">
        <SectionHeader
          title="Win Rates"
          description={winRatesDescription(layout, groupBy, unit, turn)}
          open={matrixOpen}
          onToggle={() => setMatrixOpen(o => !o)}
        />
        {matrixOpen && (
          <div className="mt-6">
            <div className="flex flex-wrap gap-4 mb-4">
              <div className="flex gap-2">
                <FilterPills options={GROUPINGS} value={groupBy} onChange={setGroupBy} />
              </div>
              <div className="flex gap-2">
                <FilterPills options={LAYOUTS} value={layout} onChange={setLayout} />
              </div>
              {layout === 'matrix' && (
                <div className="flex gap-2">
                  <FilterPills options={TURN_ORDERS} value={turn} onChange={setTurn} />
                </div>
              )}
            </div>
            {layout === 'matrix' && groupBy === 'archetypes' && (
              <MatrixGrid
                items={archetypeGrid.archetypes.map(a => ({ key: a.key, colors: a.colors, label: a.archetypeName }))}
                getCell={archetypeGrid.cell}
                minGames={ARCHETYPE_CELL_MIN_GAMES}
                unit={unit}
                turn={turn}
              />
            )}
            {layout === 'matrix' && groupBy === 'colors' && (
              <MatrixGrid items={inkPairGrid.pairs} getCell={inkPairGrid.cell} minGames={0} unit={unit} turn={turn} />
            )}
            {layout === 'list' && (
              <WinRateList
                groupBy={groupBy}
                inkPairs={inkPairList(stats)}
                archetypes={archetypes}
                totalGames={stats.activity?.totalGames ?? 0}
                unit={unit}
                focusedKey={focusedArchetypeKey}
                focusedMatchups={focusedMatchups}
                onFocus={key => setFocusedArchetypeKey(toggled(key))}
              />
            )}
          </div>
        )}
      </div>

      {/* Meta drift — each archetype's win rate and share of games, week by week over
          the last month, with a drill-in to its matchups. */}
      <div className="mb-8">
        <SectionHeader
          title="Archetype Meta Drift"
          description="How each archetype's win rate and % of the meta moved week by week over the last month. Click an archetype to see its matchups over the same weeks."
          open={compareOpen}
          onToggle={() => setCompareOpen(o => !o)}
        />
        {compareOpen && (
          <div className="mt-6">
            <MetaDrift
              weeks={driftWeeks}
              loading={driftLoading}
              loadingCount={DRIFT_WEEKS}
              error={driftError}
              unit={unit}
              sort={driftSort}
              onSort={setDriftSort}
              focusKey={driftFocusKey}
              onFocus={key => setDriftFocusKey(toggled(key))}
            />
          </div>
        )}
      </div>
    </div>
  )
}
