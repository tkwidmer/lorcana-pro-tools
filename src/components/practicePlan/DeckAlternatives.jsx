import { InkIcons } from '../InkIcons'

// "Better deck for this meta?": the expected event win rate of each deck the
// player has reps on (practicePlan's deckAlternatives(), best first). A deck
// is suggested only against the deck being planned for: nothing without one,
// and no gap when that deck has too few games to be ranked.
export function DeckAlternatives({ decks, currentKey }) {
  if (!currentKey) return null
  const best = decks[0]
  const current = decks.find(d => d.key === currentKey)
  return (
    <div className="mb-6 border border-gray-200 rounded-lg p-5 bg-white">
      <h2 className="text-lg font-semibold text-gray-900 mb-1">Better deck for this meta?</h2>
      <p className="text-xs text-gray-500 mb-3">
        Expected match WR for each ink pair you've played ≥20 games on, vs the meta above (shrunk to public-WR prior where personal data is thin).
      </p>
      <div className="space-y-1.5">
        {decks.slice(0, 6).map((d, i) => {
          const isCurrent = d.key === currentKey
          const barW = best.expectedWR > 0 ? (d.expectedWR / best.expectedWR) * 100 : 0
          return (
            <div key={d.key} className={`flex items-center gap-3 text-sm ${isCurrent ? 'font-semibold' : ''}`}>
              <div className="w-44 flex items-center gap-2 flex-shrink-0">
                <div className="flex-shrink-0">
                  <InkIcons colors={d.colors} size={18} />
                </div>
                <span className="text-gray-700 truncate">{d.colors.join('/')}</span>
              </div>
              <div className="flex-1 bg-gray-100 rounded h-5 relative overflow-hidden">
                <div
                  className={`h-full ${i === 0 ? 'bg-green-300' : 'bg-gray-300'}`}
                  style={{ width: `${barW}%` }}
                />
                <div className="absolute inset-0 flex items-center px-2 text-xs text-gray-800">
                  {d.expectedWR.toFixed(1)}% · {d.sampleN} games on deck
                </div>
              </div>
              {isCurrent && <span className="text-xs text-gray-500 w-16">(current)</span>}
              {!isCurrent && <span className="w-16" />}
            </div>
          )
        })}
      </div>
      {current && best !== current && (
        <p className="text-xs text-amber-700 mt-3">
          <strong>{best.colors.join('/')}</strong> projects{' '}
          {(best.expectedWR - current.expectedWR).toFixed(1)} pp higher
          against this meta. Worth a few test sets before locking in.
        </p>
      )}
    </div>
  )
}
