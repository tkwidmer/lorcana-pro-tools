const QUIET_BUTTON = 'text-xs text-gray-400 hover:text-gray-700 transition-colors'

// The deck list textarea with its card count, share link, sample loader and reset.
// `warning` is the deck-size mismatch message, if any.
export function DeckListInput({ deckText, totalCards, uniqueCards, warning, copied, onChange, onCopyLink, onLoadSample, onReset }) {
  return (
    <div className="border border-gray-200 rounded-lg p-6 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Deck List</h2>
        <div className="flex items-center gap-3">
          {totalCards > 0 && (
            <span className={`text-xs ${warning ? 'text-orange-600' : 'text-gray-400'}`}>
              {totalCards} cards · {uniqueCards} unique
            </span>
          )}
          {deckText && (
            <button onClick={onCopyLink} className={QUIET_BUTTON}>
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          )}
          {!deckText && (
            <button onClick={onLoadSample} className={`${QUIET_BUTTON} underline`}>
              Load sample
            </button>
          )}
        </div>
      </div>
      <textarea
        value={deckText}
        onChange={e => onChange(e.target.value)}
        placeholder={'4 John Silver - Alien Pirate\n2 Mother Knows Best\n...'}
        rows={8}
        className="w-full border border-gray-200 rounded px-3 py-2 text-sm font-mono focus:outline-none focus:border-gray-900 resize-y"
      />
      {warning && (
        <p className="text-xs text-orange-600 mt-1">{warning}</p>
      )}
      {deckText && (
        <div className="mt-3 pt-3 border-t border-gray-100 flex justify-end">
          <button
            onClick={onReset}
            className="text-xs text-red-400 hover:text-red-600 transition-colors"
          >
            Reset deck &amp; clear groups
          </button>
        </div>
      )}
    </div>
  )
}
