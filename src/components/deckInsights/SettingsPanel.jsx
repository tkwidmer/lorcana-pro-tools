function Stepper({ value, min, max, onChange }) {
  const button = 'w-8 h-8 rounded border border-gray-200 hover:border-gray-900 transition-colors disabled:opacity-30 text-lg leading-none'
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value === min} className={button}>
        −
      </button>
      <span className="text-xl font-bold w-6 text-center tabular-nums">{value}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value === max} className={button}>
        +
      </button>
    </div>
  )
}

// Deck size, turn order, mulligan size and bonus draws: the inputs every simulation shares.
// `onChange(name, value)` names the setting as it is stored.
export function SettingsPanel({ deckSize, goingFirst, maxMulligan, additionalDraws, onChange }) {
  return (
    <div className="border border-gray-200 rounded-lg p-6 mb-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-4">Settings</h2>
      <div className="flex flex-wrap gap-6 items-end mb-6">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Deck Size</label>
          <input
            type="number"
            min="7"
            max="120"
            inputMode="numeric"
            value={deckSize}
            onChange={e => onChange('deckSize', Math.max(7, parseInt(e.target.value) || 60))}
            className="w-24 border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:border-gray-900"
          />
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">Turn Order</label>
          <div className="flex rounded border border-gray-200 overflow-hidden text-sm">
            <button
              onClick={() => onChange('goingFirst', true)}
              className={`px-4 py-2 transition-colors ${goingFirst ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              Going First
            </button>
            <button
              onClick={() => onChange('goingFirst', false)}
              className={`px-4 py-2 border-l border-gray-200 transition-colors ${!goingFirst ? 'bg-gray-900 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              Going Second
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-6 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">
            Max Mulligan <span className="text-gray-400">(max cards replaced)</span>
          </label>
          <Stepper value={maxMulligan} min={0} max={7} onChange={v => onChange('maxMulligan', v)} />
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">
            Additional Draws
          </label>
          <Stepper value={additionalDraws} min={0} max={20} onChange={v => onChange('additionalDraws', v)} />
        </div>
      </div>
    </div>
  )
}
