import { COST_BUCKETS, STRENGTH_BUCKETS, WILLPOWER_BUCKETS, LORE_BUCKETS, toggleValue } from '../../lib/coconutCardFilters'
import { Button } from '../ui/Button'
import { Modal } from './Modal'
import { chipTone, segmentTone } from './toggleStyles'

const INKABLE_CHOICES = [['any', 'Any'], ['yes', 'Inkable'], ['no', 'Uninkable']]

function FilterGroup({ label, selected, onChange, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
        {selected.length > 0 && (
          <button onClick={() => onChange([])} className="text-xs text-gray-400 hover:text-gray-700 underline">
            Clear
          </button>
        )}
      </div>
      {children}
    </div>
  )
}

function CheckboxGroup({ label, options, selected, onChange }) {
  if (options.length === 0) return null
  return (
    <FilterGroup label={label} selected={selected} onChange={onChange}>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 max-h-40 overflow-y-auto pr-1">
        {options.map(opt => (
          <label key={opt} className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer whitespace-nowrap">
            <input type="checkbox" checked={selected.includes(opt)} onChange={() => onChange(toggleValue(selected, opt))} />
            {opt}
          </label>
        ))}
      </div>
    </FilterGroup>
  )
}

function StatFilterGroup({ label, buckets, selected, onChange }) {
  return (
    <FilterGroup label={label} selected={selected} onChange={onChange}>
      <div className="flex flex-wrap gap-1">
        {buckets.map(b => (
          <button
            key={b.value}
            onClick={() => onChange(toggleValue(selected, b.value))}
            className={`min-w-[2.25rem] px-1.5 py-1 text-xs border rounded transition-colors ${chipTone(selected.includes(b.value))}`}
          >
            {b.label}
          </button>
        ))}
      </div>
    </FilterGroup>
  )
}

// The card browser's secondary filters. `options` is filterOptions() of the
// browsable cards.
export function CardFilterModal({ filters, setFilter, options, onReset, onClose }) {
  return (
    <Modal
      title="Filters"
      maxWidthClass="sm:max-w-md"
      onClose={onClose}
      footerClassName="justify-between"
      footer={<>
        <Button variant="danger" size="sm" onClick={onReset}>
          Reset
        </Button>
        <Button variant="primary" size="sm" onClick={onClose}>
          Done
        </Button>
      </>}
    >
      <div className="overflow-y-auto p-4 space-y-5">
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Inkable</p>
          <div className="flex border border-gray-300 rounded overflow-hidden text-xs w-fit">
            {INKABLE_CHOICES.map(([value, label]) => (
              <button
                key={value}
                onClick={() => setFilter('inkable', value)}
                className={`px-3 py-1.5 transition-colors ${segmentTone(filters.inkable === value)}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <StatFilterGroup label="Cost" buckets={COST_BUCKETS} selected={filters.costBuckets} onChange={v => setFilter('costBuckets', v)} />
        <StatFilterGroup label="Strength" buckets={STRENGTH_BUCKETS} selected={filters.strengthBuckets} onChange={v => setFilter('strengthBuckets', v)} />
        <StatFilterGroup label="Willpower" buckets={WILLPOWER_BUCKETS} selected={filters.willpowerBuckets} onChange={v => setFilter('willpowerBuckets', v)} />
        <StatFilterGroup label="Lore" buckets={LORE_BUCKETS} selected={filters.loreBuckets} onChange={v => setFilter('loreBuckets', v)} />

        <CheckboxGroup label="Set" options={options.sets} selected={filters.sets} onChange={v => setFilter('sets', v)} />
        <CheckboxGroup label="Rarity" options={options.rarities} selected={filters.rarities} onChange={v => setFilter('rarities', v)} />
        <CheckboxGroup label="Keywords" options={options.keywords} selected={filters.keywords} onChange={v => setFilter('keywords', v)} />
        <CheckboxGroup label="Classification" options={options.classifications} selected={filters.classifications} onChange={v => setFilter('classifications', v)} />
        <CheckboxGroup label="Franchise" options={options.franchises} selected={filters.franchises} onChange={v => setFilter('franchises', v)} />
      </div>
    </Modal>
  )
}
