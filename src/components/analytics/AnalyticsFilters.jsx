import { InkIcon as InkImg } from '../InkIcons'
import { DATE_PRESETS } from '../../lib/analyticsOverview'

const LABEL = 'text-xs font-semibold text-gray-400 uppercase tracking-wide'

function Row({ label, wide, className = 'mb-3', children }) {
  return (
    <div className={`flex items-center gap-2 flex-wrap ${className}`}>
      <span className={wide ? `${LABEL} w-20 flex-shrink-0` : LABEL}>{label}</span>
      {children}
    </div>
  )
}

function Chip({ selected, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${selected ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-300 text-gray-600 hover:border-gray-500'}`}
    >{children}</button>
  )
}

function InkChips({ options, selected, onToggle }) {
  return options.map(k => (
    <button
      key={k}
      onClick={() => onToggle(k)}
      className={`flex items-center gap-1 px-2 py-1 rounded-full border transition-colors ${selected === k ? 'bg-gray-900 border-gray-900' : 'border-gray-300 hover:border-gray-500'}`}
    >
      {k.split('/').map(c => <InkImg key={c} color={c} size="w-5 h-5" />)}
    </button>
  ))
}

// The filter rows above the deck cards. `filters` is the page's filter state
// and `options` what filterGames() still offers; onChange(key, value) sets one
// filter, and choosing the selected chip again clears it.
export function AnalyticsFilters({ hasGames, filters, options, playerOptions, onChange }) {
  const toggle = key => value => onChange(key, filters[key] === value ? null : value)
  const { afkCount, queues, myColorOptions, oppColorOptions } = options

  return (
    <>
      {hasGames && (
        <Row label="Period" wide>
          {DATE_PRESETS.map(p => (
            <Chip key={p.key} selected={filters.date === p.key} onClick={() => toggle('date')(p.key)}>{p.label}</Chip>
          ))}
        </Row>
      )}

      {afkCount > 0 && (
        <Row label="AFK" wide>
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.excludeAfk}
              onChange={e => onChange('excludeAfk', e.target.checked)}
              className="rounded border-gray-300"
            />
            Exclude AFK/timeout-decided games ({afkCount})
          </label>
        </Row>
      )}

      {playerOptions.length > 1 && (
        <Row label="Player" className="mb-4">
          <Chip selected={filters.player === null} onClick={() => onChange('player', null)}>All</Chip>
          {playerOptions.map(p => (
            <Chip key={p.userId} selected={filters.player === p.userId} onClick={() => toggle('player')(p.userId)}>{p.label}</Chip>
          ))}
        </Row>
      )}

      {hasGames && queues.length > 1 && (
        <Row label="Queue" className="mb-4">
          <Chip selected={filters.queue === null} onClick={() => onChange('queue', null)}>All</Chip>
          {queues.map(q => (
            <Chip key={q} selected={filters.queue === q} onClick={() => toggle('queue')(q)}>{q}</Chip>
          ))}
        </Row>
      )}

      {hasGames && myColorOptions.length > 0 && (
        <Row label="My Colors" wide>
          <InkChips options={myColorOptions} selected={filters.myColors} onToggle={toggle('myColors')} />
        </Row>
      )}

      {hasGames && oppColorOptions.length > 1 && (
        <Row label="Opp Colors" wide>
          <InkChips options={oppColorOptions} selected={filters.oppColors} onToggle={toggle('oppColors')} />
        </Row>
      )}
    </>
  )
}
