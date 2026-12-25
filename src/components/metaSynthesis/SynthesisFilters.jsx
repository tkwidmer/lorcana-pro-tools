import { FORMATS, MATCH_MODES, RANK_BANDS, bandLabel, latestWeekStart } from '../../lib/metaFilters'
import { FilterPill, FilterPills } from '../ui/FilterPill'

const BANDS = RANK_BANDS.map(band => ({ id: band, label: bandLabel(band) }))

function Filter({ label, hint, children }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-900 mb-2">
        {label}
        {hint && <span className="ml-2 font-normal text-xs text-gray-400">{hint}</span>}
      </label>
      {children}
    </div>
  )
}

// Meta Synthesis's filter bar: format, match format, period (All Time, the
// last-N-weeks presets and every week, several of which can be on at once),
// rank band and the deck to focus on. `detectedTier` is the signed-in
// player's own tier, named beside the bands.
export function SynthesisFilters({
  format, onFormat, mode, onMode,
  periodMode, selectedWeeks, availableWeeks, onAllTime, onLastWeeks, onToggleWeek,
  band, onBand, detectedTier,
  deckOptions, focusArchetypeKey, onFocusArchetype,
}) {
  const latest = latestWeekStart(availableWeeks)
  return (
    <div className="mb-6 flex flex-wrap gap-6">
      <Filter label="Format">
        <div className="flex gap-2">
          <FilterPills options={FORMATS} value={format} onChange={onFormat} />
        </div>
      </Filter>

      <Filter label="Match Format">
        <div className="flex gap-2">
          <FilterPills options={MATCH_MODES} value={mode} onChange={onMode} />
        </div>
      </Filter>

      <Filter label="Period" hint="(click multiple weeks to combine them)">
        <div className="flex gap-2 flex-wrap max-w-2xl">
          <FilterPill active={periodMode === 'all_time'} onClick={onAllTime}>All Time</FilterPill>
          {availableWeeks.length > 1 && <FilterPill onClick={() => onLastWeeks(2)}>Last 2 Weeks</FilterPill>}
          {availableWeeks.length > 3 && <FilterPill onClick={() => onLastWeeks(4)}>Last Month</FilterPill>}
          {availableWeeks.map(week => (
            <FilterPill
              key={week.startDate}
              className="whitespace-nowrap"
              active={periodMode === 'weeks' && selectedWeeks.includes(week.startDate)}
              onClick={() => onToggleWeek(week.startDate)}
            >
              {week.startDate === latest ? `${week.label} (latest)` : week.label}
            </FilterPill>
          ))}
        </div>
      </Filter>

      <Filter label="Rank Band" hint={detectedTier && `(you're ${detectedTier})`}>
        <div className="flex gap-2 flex-wrap max-w-xl">
          <FilterPills options={BANDS} value={band} onChange={onBand} />
        </div>
      </Filter>

      <Filter label="Your Deck">
        <select
          value={focusArchetypeKey}
          onChange={e => onFocusArchetype(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white max-w-xs"
        >
          <option value="">None (overall snapshot)</option>
          {deckOptions.map(a => (
            <option key={a.key} value={a.key}>{a.name} ({a.metaShare.toFixed(1)}%)</option>
          ))}
        </select>
      </Filter>
    </div>
  )
}
