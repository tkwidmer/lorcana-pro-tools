import { useMemo } from 'react'
import { TYPE_ORDER } from '../../lib/coconutCardFilters'
import { CURVE_BUCKETS, byCostThenName, cardImageUrl, deckInsights } from '../../lib/coconutDeck'
import { INK_LABELS } from '../../lib/coconutFormat'
import { VALID_INKS } from '../../lib/inkColors'
import { InkIcon } from './InkIcon'

function Panel({ children }) {
  return <div className="border border-gray-200 rounded-lg bg-white p-4">{children}</div>
}

function PanelLabel({ children }) {
  return <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{children}</p>
}

function ManaCurveBar({ label, curve, barClassName }) {
  const max = Math.max(1, ...CURVE_BUCKETS.map(b => curve[b] ?? 0))
  return (
    <div>
      <PanelLabel>{label}</PanelLabel>
      <div className="flex items-end gap-2">
        {CURVE_BUCKETS.map(b => {
          const count = curve[b] ?? 0
          return (
            <div key={b} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-xs text-gray-400">{count || ''}</span>
              <div className="w-full h-20 bg-gray-100 rounded flex items-end overflow-hidden">
                <div className={`w-full rounded-t ${barClassName}`} style={{ height: `${(count / max) * 100}%` }} />
              </div>
              <span className="text-xs text-gray-400">{b === 7 ? '7+' : b}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Read-only gallery of every card in the deck plus its insights: ink
// breakdown, type breakdown, and mana curve (overall and characters only).
export function DeckOverview({ deck, cardsByFullName }) {
  const insights = useMemo(() => deckInsights(deck.cards), [deck.cards])
  const sortedEntries = useMemo(() => [...deck.cards].sort(byCostThenName), [deck.cards])

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Panel>
          <PanelLabel>By Ink</PanelLabel>
          <div className="space-y-1.5">
            {VALID_INKS.filter(ink => insights.inkCounts[ink]).map(ink => (
              <div key={ink} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5"><InkIcon ink={ink} size={16} />{INK_LABELS[ink]}</span>
                <span className="text-gray-500">{insights.inkCounts[ink]}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <PanelLabel>By Type</PanelLabel>
          <div className="space-y-1.5">
            {TYPE_ORDER.filter(t => insights.typeCounts[t]).map(t => (
              <div key={t} className="flex items-center justify-between text-sm">
                <span className="text-gray-700">{t}</span>
                <span className="text-gray-500">{insights.typeCounts[t]}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <Panel>
          <ManaCurveBar label="Mana Curve" curve={insights.curveAll} barClassName="bg-gray-900" />
        </Panel>
        <Panel>
          <ManaCurveBar label="Mana Curve: Characters Only" curve={insights.curveChar} barClassName="bg-forge" />
        </Panel>
      </div>

      <p className="text-xs text-gray-400 mb-2">
        {sortedEntries.length} unique card{sortedEntries.length === 1 ? '' : 's'} · sorted by cost
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
        {sortedEntries.map(entry => {
          const imageUrl = cardImageUrl(cardsByFullName.get(entry.fullName.toLowerCase()))
          return (
            <div key={entry.fullName} className="border border-gray-200 rounded-lg overflow-hidden flex flex-col">
              <div className="aspect-[2.5/3.5] bg-gray-100">
                {imageUrl && <img src={imageUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="p-2">
                <div className="text-xs font-medium text-gray-900 truncate" title={entry.fullName}>{entry.fullName}</div>
                <div className="text-xs text-gray-400">{entry.qty}× · Cost {entry.cost}</div>
              </div>
            </div>
          )
        })}
        {sortedEntries.length === 0 && (
          <div className="col-span-full text-center text-gray-400 text-sm py-16 border-2 border-dashed border-gray-200 rounded-lg">
            No cards in this deck yet.
          </div>
        )}
      </div>
    </div>
  )
}
