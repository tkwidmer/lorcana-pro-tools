import { InkIcon as InkImg } from '../InkIcons'
import { Button } from '../ui/Button'
import { DecklistDisplay } from './GamesList'

function DeckCard({ stat, selected, expanded, onSelect, onToggleCards, onLoadInsights }) {
  const { colors, name, wins, losses, loreTotal, loreGames, latestDecklist } = stat
  const total = wins + losses
  const wr = total > 0 ? wins / total : null
  const avgLore = loreGames > 0 ? (loreTotal / loreGames).toFixed(1) : null
  const quiet = selected ? 'border-gray-600 text-gray-300 hover:border-gray-400' : 'border-gray-200 text-gray-500 hover:border-gray-400'
  const pressed = selected ? 'bg-gray-600 border-gray-500 text-white' : 'bg-gray-100 border-gray-300 text-gray-700'
  return (
    <div
      onClick={onSelect}
      className={`flex-shrink-0 text-left border rounded-lg px-3 py-2.5 cursor-pointer transition-colors min-w-[140px] ${selected ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-200 hover:border-gray-400 bg-white'}`}
    >
      <div className="flex items-center gap-1.5 mb-1.5">
        {colors.map(c => <InkImg key={c} color={c} size="w-5 h-5" />)}
      </div>
      {name && <div className={`text-xs font-medium truncate max-w-[130px] mb-1 ${selected ? 'text-gray-300' : 'text-gray-600'}`}>{name}</div>}
      <div className={`text-sm font-bold ${selected ? 'text-white' : wr != null && wr >= 0.5 ? 'text-emerald-600' : 'text-red-500'}`}>
        {wins}–{losses}
        {wr != null && <span className="ml-1.5 text-xs font-normal text-gray-400">{Math.round(wr * 100)}%</span>}
      </div>
      {avgLore && <div className="text-xs text-gray-400">{avgLore} avg lore</div>}
      {latestDecklist?.length > 0 && (
        <div
          className={`flex gap-1.5 mt-2 pt-2 border-t ${selected ? 'border-gray-700' : 'border-gray-100'}`}
          onClick={e => e.stopPropagation()}
        >
          <button onClick={onToggleCards} className={`text-xs px-1.5 py-0.5 rounded border transition-colors ${expanded ? pressed : quiet}`}>
            Cards
          </button>
          <button onClick={onLoadInsights} className={`text-xs px-1.5 py-0.5 rounded border transition-colors disabled:opacity-40 ${quiet}`}>
            → Insights
          </button>
        </div>
      )}
    </div>
  )
}

// One card per deck: click to filter the page to it, "Cards" to open its
// latest list below the row, "→ Insights" to take that list to Deck Insights.
export function DeckPicker({ deckStats, selectedKey, expandedKey, cardIdToName, onSelect, onExpand, onLoadInsights }) {
  const toggle = (current, key) => (current === key ? null : key)
  const expanded = deckStats.find(d => d.fp === expandedKey)

  return (
    <div className="mb-6">
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">By Deck</div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {deckStats.map(stat => (
          <DeckCard
            key={stat.fp}
            stat={stat}
            selected={selectedKey === stat.fp}
            expanded={expandedKey === stat.fp}
            onSelect={() => onSelect(toggle(selectedKey, stat.fp))}
            onToggleCards={() => onExpand(toggle(expandedKey, stat.fp))}
            onLoadInsights={() => onLoadInsights(stat)}
          />
        ))}
      </div>

      {expanded?.latestDecklist?.length > 0 && (
        <div className="mt-3 border border-gray-200 rounded-lg bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-gray-900 text-sm">{expanded.name ?? 'Deck'}</span>
              {expanded.colors.map(c => <InkImg key={c} color={c} size="w-4 h-4" />)}
            </div>
            <button onClick={() => onExpand(null)} className="text-xs text-gray-400 hover:text-gray-700 ml-4 flex-shrink-0">✕</button>
          </div>
          <div className="p-4">
            <DecklistDisplay decklist={expanded.latestDecklist} cardIdToName={cardIdToName} />
            <Button size="sm" className="mt-4" onClick={() => onLoadInsights(expanded)}>
              → Load into Deck Insights
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
