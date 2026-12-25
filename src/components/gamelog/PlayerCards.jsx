function HandCards({ cards, label }) {
  if (!cards?.length) return null
  return (
    <div>
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <div className="flex flex-wrap gap-1">
        {cards.map((c, i) => (
          <span key={i} className="text-xs bg-gray-100 text-gray-700 rounded px-2 py-0.5">{c.name}</span>
        ))}
      </div>
    </div>
  )
}

// A player's opening hand and what the mulligan did to it. `data` is a parsed player
// (parseGamelog's p1/p2, or summarizeGamelog's).
export function MulliganHands({ data }) {
  const { initialHand, mulliganSent, mulliganKept } = data
  const mulliganDrawn = data.mulliganDrawn ?? []
  return (
    <div className="space-y-3 mb-5">
      <HandCards cards={initialHand} label="Opening hand" />
      {mulliganSent.length > 0 ? (
        <>
          <HandCards cards={mulliganSent} label="Sent back" />
          <HandCards cards={mulliganKept} label="Kept" />
          <HandCards cards={mulliganDrawn} label="Drew as replacements" />
        </>
      ) : initialHand.length > 0 ? (
        <div className="text-xs text-gray-400">Kept opening hand</div>
      ) : null}
    </div>
  )
}

const TH = 'py-1.5 pr-3 text-xs font-semibold text-gray-500 uppercase tracking-wide text-center'
const TD = 'py-1.5 pr-3 text-center text-gray-600 text-sm'

// One row per card with its drawn / played / inked counts. Lore shows only when a card gained
// some; Discarded and Destroyed always show unless `hideEmptyColumns`, which drops each when
// no card has a count.
export function CardCountsTable({ cardList, hideEmptyColumns = false, className = '' }) {
  if (!cardList.length) return null
  const any = (key) => cardList.some(c => (c[key] ?? 0) > 0)
  const columns = [
    { key: 'drawn', label: 'Drawn' },
    { key: 'played', label: 'Played' },
    { key: 'inked', label: 'Inked' },
    any('loreGained') && { key: 'loreGained', label: 'Lore' },
    (!hideEmptyColumns || any('discarded')) && { key: 'discarded', label: 'Discarded' },
    (!hideEmptyColumns || any('destroyed')) && { key: 'destroyed', label: 'Destroyed' },
  ].filter(Boolean)

  return (
    <table className={`w-full text-left text-sm border-collapse ${className}`.trim()}>
      <thead>
        <tr className="border-b border-gray-200">
          <th className="py-1.5 pr-4 text-xs font-semibold text-gray-500 uppercase tracking-wide">Card</th>
          {columns.map(col => <th key={col.key} className={TH}>{col.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {cardList.map(card => (
          <tr key={card.name} className="border-b border-gray-100 hover:bg-gray-50">
            <td className="py-1.5 pr-4 font-medium text-gray-800 text-sm">{card.name}</td>
            {columns.map(col => <td key={col.key} className={TD}>{card[col.key] || '—'}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
