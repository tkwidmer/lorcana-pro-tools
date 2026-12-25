import { toSimpleName } from '../../lib/cardAnalysis'

const clamp = (value, max) => Math.max(1, Math.min(max, parseInt(value) || 1))
const NUMBER_INPUT = 'border border-gray-200 rounded px-3 py-2 text-sm text-center focus:outline-none focus:border-gray-900'

function ModeButton({ active, activeClass, title, onClick, children }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`text-xs px-2 py-1 rounded border transition-colors ${active ? activeClass : 'border-gray-200 text-gray-400 hover:border-gray-400'}`}
    >
      {children}
    </button>
  )
}

function ScrySourceRow({ source, cards, costMap, onUpdate, onRemove }) {
  const nameFoundInDeck = !source.name || cards.some(c => c.name === source.name)
  const toggleMode = mode => onUpdate({ mulliganMode: source.mulliganMode === mode ? 'default' : mode })
  return (
    <div className="flex items-center gap-2">
      <select
        value={source.name}
        onChange={e => {
          const name = e.target.value
          const inferredCost = costMap.get(toSimpleName(name))
          onUpdate(inferredCost != null ? { name, cost: inferredCost } : { name })
        }}
        className={`flex-1 border rounded px-3 py-2 text-sm bg-white focus:outline-none focus:border-gray-900 ${nameFoundInDeck ? 'border-gray-200' : 'border-orange-300 text-orange-600'}`}
      >
        <option value="">Select card…</option>
        {!nameFoundInDeck && <option value={source.name}>{source.name} (not in deck list)</option>}
        {cards.map(c => (
          <option key={c.name} value={c.name}>{c.name} ({c.count})</option>
        ))}
      </select>
      <input
        type="number"
        min="1"
        max="10"
        value={source.cost ?? 1}
        title="Ink cost to cast this scry source. It can't fire before you can afford to play it"
        onChange={e => onUpdate({ cost: clamp(e.target.value, 10) })}
        className={`w-16 ${NUMBER_INPUT}`}
      />
      <input
        type="number"
        min="1"
        max="10"
        value={source.lookAt}
        onChange={e => {
          const lookAt = clamp(e.target.value, 10)
          onUpdate(source.keep > lookAt ? { lookAt, keep: lookAt } : { lookAt })
        }}
        className={`w-24 ${NUMBER_INPUT}`}
      />
      <input
        type="number"
        min="1"
        max={source.lookAt}
        value={source.keep}
        onChange={e => onUpdate({ keep: clamp(e.target.value, source.lookAt) })}
        className={`w-24 ${NUMBER_INPUT}`}
      />
      <div className="w-44 flex items-center justify-center gap-1">
        <ModeButton
          active={source.mulliganMode === 'keep'}
          activeClass="border-green-400 bg-green-50 text-green-700"
          title="Always keep this scry source in your opening hand. It's never sent back on mulligan"
          onClick={() => toggleMode('keep')}
        >
          Keep
        </ModeButton>
        <ModeButton
          active={source.mulliganMode === 'mulligan'}
          activeClass="border-red-400 bg-red-50 text-red-700"
          title="Always mulligan this scry source away. It never counts toward the opening hand"
          onClick={() => toggleMode('mulligan')}
        >
          Toss
        </ModeButton>
      </div>
      <button
        onClick={onRemove}
        className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-red-500 transition-colors text-lg leading-none"
      >
        ×
      </button>
    </div>
  )
}

// The deck's scry sources (look at N, keep K) and how each is treated on a mulligan.
// `onUpdate(id, patch)` merges fields into one source.
export function ScrySources({ sources, cards, costMap, onAdd, onUpdate, onRemove }) {
  return (
    <div className="border border-gray-200 rounded-lg p-6 mb-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Scry Sources</h2>
        <span className="text-xs text-gray-400">Develop Your Brain &amp; similar</span>
      </div>
      <div className="border-l-2 border-yellow-400 pl-3 mb-4 text-xs text-gray-500 leading-relaxed">
        A <strong>scry source</strong> looks at the top <em>N</em> cards of your deck, lets you keep <em>K</em> in hand, and bottoms the rest.
        Example: <em>Develop Your Brain</em> = look at 2, keep 1. It&apos;s simulated the way you&apos;d play it: held in hand (from your
        opener, a mulligan, or a draw) and cast on the first turn you can afford its <strong>cost</strong>, which is why a cheap source helps on an
        early turn and an expensive one doesn&apos;t. Copies come from your deck list. Listing a card here doesn&apos;t remove it from a card group:
        if it&apos;s in both, it counts as both.
      </div>
      {sources.length > 0 && (
        <div className="mb-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="flex-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Source Name</span>
            <span className="w-16 text-center text-xs font-semibold uppercase tracking-wide text-gray-400">Cost</span>
            <span className="w-24 text-center text-xs font-semibold uppercase tracking-wide text-gray-400">Look At</span>
            <span className="w-24 text-center text-xs font-semibold uppercase tracking-wide text-gray-400">Keep</span>
            <span className="w-44 text-center text-xs font-semibold uppercase tracking-wide text-gray-400">Mulligan</span>
            <span className="w-6" />
          </div>
          <div className="space-y-2">
            {sources.map(source => (
              <ScrySourceRow
                key={source.id}
                source={source}
                cards={cards}
                costMap={costMap}
                onUpdate={patch => onUpdate(source.id, patch)}
                onRemove={() => onRemove(source.id)}
              />
            ))}
          </div>
        </div>
      )}
      <button
        onClick={onAdd}
        className="w-full border border-dashed border-gray-300 rounded py-2 text-sm text-gray-500 hover:border-gray-500 hover:text-gray-700 transition-colors"
      >
        + Add scry source
      </button>
    </div>
  )
}
