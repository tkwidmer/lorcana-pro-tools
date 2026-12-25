import { Select } from '../ui/Field'
import { QUEUES, DATE_RANGES } from '../../lib/practicePlan'

function Segment({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-xs ${active ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
    >
      {children}
    </button>
  )
}

// The plan's inputs: the public-stats queue, the deck, the practice budget,
// and the date range and queue that scope the player's own history.
export function PlanControls({
  queue, onQueue, deckKey, onDeck, pairs, budget, onBudget,
  historyRange, onHistoryRange, historyQueue, onHistoryQueue,
}) {
  const deckOptions = pairs.slice().sort((a, b) => (b.games ?? 0) - (a.games ?? 0))
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-4">
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Queue (public stats)</label>
          <Select value={queue} onChange={e => onQueue(e.target.value)} className="w-full">
            {QUEUES.map(q => <option key={q.id} value={q.id}>{q.name}</option>)}
          </Select>
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Your deck</label>
          <Select value={deckKey} onChange={e => onDeck(e.target.value)} className="w-full">
            <option value="">Select ink pair</option>
            {deckOptions.map(cp => (
              <option key={cp.key} value={cp.key}>
                {cp.colors.join(' / ')} ({cp.winRate?.toFixed?.(1) ?? '?'}% pub WR)
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">
            Total practice games: <span className="text-gray-700 font-bold">{budget}</span>
          </label>
          <input
            type="range" min="10" max="200" step="5"
            value={budget}
            onChange={e => onBudget(Number(e.target.value))}
            className="w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8 p-4 bg-gray-50 border border-gray-200 rounded-lg">
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Personal history: date range</label>
          <div className="inline-flex rounded border border-gray-200 overflow-hidden bg-white">
            {DATE_RANGES.map(dr => (
              <Segment key={dr.id} active={historyRange === dr.id} onClick={() => onHistoryRange(dr.id)}>
                {dr.label}
              </Segment>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Personal history: queue</label>
          <div className="inline-flex rounded border border-gray-200 overflow-hidden bg-white flex-wrap">
            <Segment active={historyQueue === ''} onClick={() => onHistoryQueue('')}>All queues</Segment>
            {QUEUES.map(q => (
              <Segment key={q.id} active={historyQueue === q.id} onClick={() => onHistoryQueue(historyQueue === q.id ? '' : q.id)}>
                {q.name}
              </Segment>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
