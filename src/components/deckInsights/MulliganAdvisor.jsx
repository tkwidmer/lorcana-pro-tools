import { pct } from '../../lib/drawOddsMath'
import { oddsColor } from '../../lib/statColors'

const TIERS = [
  { key: 'keep', label: 'Keep', dot: 'bg-green-500', text: 'text-green-700', border: 'border-green-200', bg: 'bg-green-50' },
  { key: 'flexible', label: 'Flexible', dot: 'bg-yellow-400', text: 'text-yellow-700', border: 'border-yellow-200', bg: 'bg-yellow-50' },
  { key: 'toss', label: 'Toss', dot: 'bg-red-500', text: 'text-red-700', border: 'border-red-200', bg: 'bg-red-50' },
]

function TierColumn({ tier, cards }) {
  const copies = cards.reduce((s, c) => s + c.count, 0)
  return (
    <div className={`border ${tier.border} rounded-lg overflow-hidden`}>
      <div className={`flex items-center justify-between px-3 py-2 ${tier.bg} border-b ${tier.border}`}>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${tier.dot}`} />
          <span className={`text-xs font-semibold uppercase tracking-wide ${tier.text}`}>{tier.label}</span>
        </div>
        <span className="text-xs text-gray-400 tabular-nums">
          {copies} cop{copies === 1 ? 'y' : 'ies'}
        </span>
      </div>
      <div className="divide-y divide-gray-100">
        {cards.length === 0 && (
          <div className="px-3 py-3 text-xs text-gray-400 italic">No cards</div>
        )}
        {cards.map(card => (
          <div key={card.name} className="px-3 py-2" title={card.reason}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-gray-800 truncate">
                <span className="text-gray-400 tabular-nums">{card.count}×</span> {card.name}
              </span>
              <span className="text-xs text-gray-400 tabular-nums shrink-0">
                {card.cost == null ? '?' : `${card.cost}⬡`}
                {card.inkable === false && <span className="text-orange-500 ml-0.5" title="Non-inkable">◇</span>}
              </span>
            </div>
            <div className="text-xs text-gray-400 mt-0.5">{card.reason}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Keep / flexible / toss guidance for the opening hand (buildMulliganAdvice in cardAnalysis.js).
export function MulliganAdvisor({ advice }) {
  const { keepThreshold, keepCopies, pAtLeast1, pAtLeast2 } = advice
  return (
    <div className="mt-3">
      <div className="border border-gray-200 rounded-lg p-4 mb-3 bg-gray-50">
        <p className="text-sm text-gray-700">
          Aim to keep an opening hand with <span className="font-semibold">at least one early play</span> (cost ≤ {keepThreshold})
          and enough inkable cards to ramp. Throw back slow, high-cost cards unless your hand already curves into them.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3 text-xs text-gray-500">
          <span><span className="font-semibold text-gray-700">{keepCopies}</span> keep-tier copies in deck</span>
          <span>P(≥1 in opener): <span className={`font-semibold tabular-nums ${oddsColor(pAtLeast1)}`}>{pct(pAtLeast1)}</span></span>
          <span>P(≥2 in opener): <span className={`font-semibold tabular-nums ${oddsColor(pAtLeast2)}`}>{pct(pAtLeast2)}</span></span>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {TIERS.map(tier => <TierColumn key={tier.key} tier={tier} cards={advice[tier.key]} />)}
      </div>
    </div>
  )
}
