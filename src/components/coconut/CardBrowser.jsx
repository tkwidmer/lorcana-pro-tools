import { useState, useMemo } from 'react'
import {
  EMPTY_FILTERS, SORT_OPTIONS, browsableCards, filterOptions, browseResults,
  hasActiveFilters, countModalFilters, toggleValue,
} from '../../lib/coconutCardFilters'
import { INK_LABELS } from '../../lib/coconutFormat'
import { CardFilterModal } from './CardFilterModal'
import { CardResults } from './CardResults'
import { InkIcon } from './InkIcon'
import { chipTone, segmentTone } from './toggleStyles'

const RESULT_CAP = 1000

function GridIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}

function ListIcon() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  )
}

function LayoutButton({ title, active, onClick, children }) {
  return (
    <button onClick={onClick} title={title} className={`p-1.5 transition-colors ${segmentTone(active, 'text-gray-500')}`}>
      {children}
    </button>
  )
}

// Search, filter and sort the cards legal in the deck's inks, and step each
// one's copies in the deck.
export function CardBrowser({ cards, coconutCard, lockedInks, deckEntries, onAdd, onChangeQty }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [sortBy, setSortBy] = useState('set-number')
  const [layout, setLayout] = useState('list')
  const [filtersModalOpen, setFiltersModalOpen] = useState(false)
  const setFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }))
  const resetAll = () => setFilters(EMPTY_FILTERS)

  const legalCards = useMemo(() => browsableCards(cards, lockedInks), [cards, lockedInks])
  const options = useMemo(() => filterOptions(legalCards), [legalCards])
  const results = useMemo(() => browseResults(legalCards, filters, sortBy), [legalCards, filters, sortBy])
  const deckQty = useMemo(() => new Map(deckEntries.map(e => [e.fullName.toLowerCase(), e.qty])), [deckEntries])

  const modalFilterCount = countModalFilters(filters)

  return (
    <div>
      <input
        type="text"
        value={filters.query}
        onChange={e => setFilter('query', e.target.value)}
        placeholder="Search by name…"
        className="w-full border border-gray-300 rounded px-4 py-2 text-sm mb-3 focus:outline-none focus:ring-1 focus:ring-gray-500"
      />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {lockedInks.map(ink => (
          <button
            key={ink}
            onClick={() => setFilter('inks', toggleValue(filters.inks, ink))}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded border transition-colors ${chipTone(filters.inks.includes(ink))}`}
          >
            <InkIcon ink={ink} size={14} />
            {INK_LABELS[ink]}
          </button>
        ))}
        {options.types.map(type => (
          <button
            key={type}
            onClick={() => setFilter('types', toggleValue(filters.types, type))}
            className={`text-xs px-3 py-1.5 rounded border transition-colors ${chipTone(filters.types.includes(type))}`}
          >
            {type}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Sort by</label>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className="border border-gray-300 rounded px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-gray-500"
          >
            {SORT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setFiltersModalOpen(true)}
            className={`text-xs px-3 py-1.5 rounded border transition-colors ${chipTone(modalFilterCount > 0)}`}
          >
            Filters{modalFilterCount > 0 ? ` (${modalFilterCount})` : ''}
          </button>
          {hasActiveFilters(filters) && (
            <button onClick={resetAll} className="text-xs text-gray-400 hover:text-gray-700 underline">
              Reset all
            </button>
          )}
          <div className="flex border border-gray-300 rounded overflow-hidden">
            <LayoutButton title="List view" active={layout === 'list'} onClick={() => setLayout('list')}><ListIcon /></LayoutButton>
            <LayoutButton title="Grid view" active={layout === 'grid'} onClick={() => setLayout('grid')}><GridIcon /></LayoutButton>
          </div>
        </div>
      </div>

      {filtersModalOpen && (
        <CardFilterModal
          filters={filters}
          setFilter={setFilter}
          options={options}
          onReset={resetAll}
          onClose={() => setFiltersModalOpen(false)}
        />
      )}

      <p className="text-xs text-gray-400 mb-2">
        {results.length} card{results.length === 1 ? '' : 's'} match{results.length > RESULT_CAP ? `, showing the first ${RESULT_CAP}` : ''}
      </p>

      <CardResults
        cards={results.slice(0, RESULT_CAP)}
        layout={layout}
        coconutCard={coconutCard}
        deckQty={deckQty}
        onAdd={onAdd}
        onChangeQty={onChangeQty}
      />
    </div>
  )
}
