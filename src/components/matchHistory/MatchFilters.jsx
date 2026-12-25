import { hasActiveFilter } from '../../lib/matchHistory'
import { Inks } from './Inks'

const DATE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom' },
]

const DATE_INPUT = 'text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-gray-400'

function FilterRow({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide w-24 flex-shrink-0">{label}</span>
      {children}
    </div>
  )
}

function TextPill({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${active ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-300 text-gray-600 hover:border-gray-500'}`}
    >
      {children}
    </button>
  )
}

function ColorPills({ label, options, value, onPick }) {
  if (options.length <= 1) return null
  return (
    <FilterRow label={label}>
      {options.map(colors => (
        <button
          key={colors}
          onClick={() => onPick(colors)}
          className={`flex items-center gap-1 px-2 py-1 rounded-full border transition-colors ${value === colors ? 'bg-gray-900 border-gray-900' : 'border-gray-300 hover:border-gray-500'}`}
          title={colors}
        >
          <Inks colors={colors} />
        </button>
      ))}
    </FilterRow>
  )
}

// The date, queue and colour filter pills. `filters` is the page's filter
// state (NO_FILTERS' shape); `onChange(patch)` merges into it. Picking the
// value already chosen clears it.
export function MatchFilters({ filters, queues, myColorOptions, oppColorOptions, shown, total, onChange, onClear }) {
  const toggle = (field, value) => onChange({ [field]: filters[field] === value ? null : value })
  return (
    <div className="mb-4 flex flex-col gap-2.5">
      <FilterRow label="Date">
        {DATE_PRESETS.map(({ key, label }) => (
          <TextPill key={key} active={filters.datePreset === key} onClick={() => toggle('datePreset', key)}>{label}</TextPill>
        ))}
        {filters.datePreset === 'custom' && (
          <>
            <input type="date" value={filters.dateFrom} onChange={e => onChange({ dateFrom: e.target.value })} className={DATE_INPUT} />
            <span className="text-xs text-gray-400">to</span>
            <input type="date" value={filters.dateTo} onChange={e => onChange({ dateTo: e.target.value })} className={DATE_INPUT} />
          </>
        )}
      </FilterRow>
      {queues.length > 1 && (
        <FilterRow label="Queue">
          {queues.map(q => (
            <TextPill key={q} active={filters.queue === q} onClick={() => toggle('queue', q)}>{q}</TextPill>
          ))}
        </FilterRow>
      )}
      <ColorPills label="My Colors" options={myColorOptions} value={filters.myColors} onPick={c => toggle('myColors', c)} />
      <ColorPills label="Opp Colors" options={oppColorOptions} value={filters.oppColors} onPick={c => toggle('oppColors', c)} />
      {hasActiveFilter(filters) && (
        <div className="flex items-center gap-2">
          <button onClick={onClear} className="text-xs text-gray-400 hover:text-gray-700 transition-colors">
            Clear filters
          </button>
          <span className="text-xs text-gray-400">· {shown}/{total} shown</span>
        </div>
      )}
    </div>
  )
}
