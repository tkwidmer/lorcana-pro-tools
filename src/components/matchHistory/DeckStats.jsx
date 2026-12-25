import { useState } from 'react'
import { isDeckModified } from '../../lib/deckFingerprint'
import { expandDecklist, sortedCardCounts } from '../../lib/matchHistory'
import { Button } from '../ui/Button'
import { Inks } from './Inks'

const HEADING = 'text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2'

function DeckCardList({ cardIds, cardIdToName }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-0.5">
      {sortedCardCounts(cardIds, cardIdToName).map(([id, count]) => (
        <div key={id} className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-xs text-gray-400 flex-shrink-0 w-4 text-right">{count}×</span>
          <span className="text-xs text-gray-800 truncate" title={id}>{cardIdToName[id] ?? id}</span>
        </div>
      ))}
    </div>
  )
}

// True when the deck on duels.ink has changed since its last game here.
const isModified = (stat, detail) => detail?.status === 'loaded' && isDeckModified(stat.latestDecklist, detail.deck?.cardIds)

function DeckCard({ stat, name, detail, selected, expanded, onSelect, onToggleCards, onLoadInsights }) {
  const { deckId, colors, wins, losses, loreTotal, loreGames, latestDecklist } = stat
  const total = wins + losses
  const wr = total > 0 ? wins / total : null
  const avgLore = loreGames > 0 ? (loreTotal / loreGames).toFixed(1) : null
  const quiet = selected ? 'border-gray-600 text-gray-300 hover:border-gray-400' : 'border-gray-200 text-gray-500 hover:border-gray-400'
  return (
    <div
      onClick={onSelect}
      className={`flex-shrink-0 text-left border rounded-lg px-3 py-2.5 cursor-pointer transition-colors min-w-[140px] ${selected ? 'bg-gray-900 border-gray-900 text-white' : 'border-gray-200 hover:border-gray-400 bg-white'}`}
    >
      <div className="flex items-center gap-1.5 mb-1.5">
        <Inks colors={colors} />
        {isModified(stat, detail) && <span className="ml-auto text-xs text-amber-500 font-medium flex-shrink-0">updated</span>}
      </div>
      {name && <div className={`text-xs font-medium truncate max-w-[130px] mb-1 ${selected ? 'text-gray-300' : 'text-gray-600'}`}>{name}</div>}
      <div className={`text-sm font-bold ${selected ? 'text-white' : wr != null && wr >= 0.5 ? 'text-emerald-600' : 'text-red-500'}`}>
        {wins}–{losses}
        {wr != null && <span className="ml-1.5 text-xs font-normal text-gray-400">{Math.round(wr * 100)}%</span>}
      </div>
      {avgLore && <div className="text-xs text-gray-400">{avgLore} avg lore</div>}
      {(deckId || latestDecklist?.length > 0) && (
        <div
          className={`flex gap-1.5 mt-2 pt-2 border-t ${selected ? 'border-gray-700' : 'border-gray-100'}`}
          onClick={e => e.stopPropagation()}
        >
          {deckId && (
            <button
              onClick={onToggleCards}
              className={`text-xs px-1.5 py-0.5 rounded border transition-colors ${expanded ? (selected ? 'bg-gray-600 border-gray-500 text-white' : 'bg-gray-100 border-gray-300 text-gray-700') : quiet}`}
            >
              Cards
            </button>
          )}
          <button
            onClick={onLoadInsights}
            className={`text-xs px-1.5 py-0.5 rounded border transition-colors disabled:opacity-40 ${quiet}`}
          >
            → Insights
          </button>
        </div>
      )}
    </div>
  )
}

// A deck's cards: its current list on duels.ink, and the list last played
// when the two differ.
function DeckCardsPanel({ stat, name, detail, cardIdToName, onClose, onLoadInsights }) {
  const modified = isModified(stat, detail)
  const gameCardIds = expandDecklist(stat.latestDecklist)
  return (
    <div className="mt-3 border border-gray-200 rounded-lg bg-white overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-gray-900 text-sm">{name ?? 'Deck'}</span>
          <Inks colors={stat.colors} />
          {detail?.deck?.legalFormats?.map(f => (
            <span key={f} className="text-xs px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded">{f.replace('Constructed', '')}</span>
          ))}
          {modified && (
            <span className="text-xs px-1.5 py-0.5 bg-amber-50 text-amber-600 rounded border border-amber-200">updated since last game</span>
          )}
        </div>
        <button onClick={onClose} className="text-xs text-gray-400 hover:text-gray-700 ml-4 flex-shrink-0">✕</button>
      </div>
      <div className="p-4">
        {detail?.status === 'loading' && <div className="text-sm text-gray-400">Loading deck…</div>}
        {detail?.status === 'error' && <div className="text-sm text-red-400">Failed to load deck list</div>}
        {modified && gameCardIds.length > 0 && (
          <div className="mb-4">
            <div className={HEADING}>Used in games</div>
            <DeckCardList cardIds={gameCardIds} cardIdToName={cardIdToName} />
          </div>
        )}
        {detail?.deck?.cardIds && (
          <div>
            {modified && <div className={HEADING}>Current deck</div>}
            <DeckCardList cardIds={detail.deck.cardIds} cardIdToName={cardIdToName} />
          </div>
        )}
        <Button size="sm" className="mt-4" onClick={onLoadInsights}>
          → Load into Deck Insights
        </Button>
      </div>
    </div>
  )
}

// "By Deck": one card per deck with its record, which filters the games when
// clicked, and one deck's cards underneath. Hidden with fewer than two decks.
export function DeckStats({ deckStats, deckNames, deckDetails, selectedKey, cardIdToName, onSelect, onLoadInsights }) {
  const [expandedKey, setExpandedKey] = useState(null)
  if (deckStats.length <= 1) return null
  const expanded = deckStats.find(d => d.key === expandedKey)
  return (
    <div className="mb-6">
      <div className={HEADING}>By Deck</div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {deckStats.map(stat => (
          <DeckCard
            key={stat.key}
            stat={stat}
            name={deckNames[stat.key] ?? null}
            detail={stat.deckId ? deckDetails[stat.deckId] : null}
            selected={selectedKey === stat.key}
            expanded={expandedKey === stat.key}
            onSelect={() => onSelect(stat.key)}
            onToggleCards={() => setExpandedKey(prev => prev === stat.key ? null : stat.key)}
            onLoadInsights={() => onLoadInsights(stat)}
          />
        ))}
      </div>
      {expanded?.deckId && (
        <DeckCardsPanel
          stat={expanded}
          name={deckNames[expandedKey]}
          detail={deckDetails[expanded.deckId]}
          cardIdToName={cardIdToName}
          onClose={() => setExpandedKey(null)}
          onLoadInsights={() => onLoadInsights(expanded)}
        />
      )}
    </div>
  )
}
