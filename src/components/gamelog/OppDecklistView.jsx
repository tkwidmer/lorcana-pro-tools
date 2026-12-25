import { oppDecklistRows } from '../../lib/gamelogView'

export function OppDecklistView({ oppDecklist, isInferred, oppCards }) {
  const rows = oppDecklistRows(oppDecklist, oppCards)
  if (!rows.length) return null

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Opponent Decklist</h3>
        {isInferred && <span className="text-xs text-gray-400">(inferred from gamelog; counts are minimums)</span>}
      </div>
      <div className="grid grid-cols-2 gap-x-4 text-xs font-mono">
        {rows.map(r => (
          <div key={r.cardId} className={`flex items-center gap-1.5 py-0.5 border-b border-gray-50 ${r.seen ? 'text-gray-800' : 'text-gray-400'}`}>
            <span className="w-5 text-right flex-shrink-0 font-semibold">{isInferred && r.count != null ? `≥${r.count}` : (r.count ?? '?')}</span>
            <span className="truncate">{r.name}</span>
            {r.seen && <span className="text-emerald-500 flex-shrink-0 ml-auto">●</span>}
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-400 mt-1">● = observed in game</p>
    </div>
  )
}
