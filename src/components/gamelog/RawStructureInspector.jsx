function Sample({ label, value, maxHeight = 'max-h-48' }) {
  return (
    <div>
      <div className="font-semibold text-gray-700 mb-1">{label}</div>
      <pre className={`bg-gray-50 rounded p-2 overflow-auto ${maxHeight} font-mono whitespace-pre-wrap break-all`}>
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  )
}

// A collapsed look at a raw gamelog's shape: its event types and the first entry of the kinds
// the parsers lean on. `children` go at the top of the body (the drilldown's export buttons).
export function RawStructureInspector({ rawLogs, className = '', children }) {
  if (!rawLogs || rawLogs.length === 0) return null
  const first = (type) => rawLogs.find(l => l.type === type)
  const uniqueTypes = [...new Set(rawLogs.map(l => l.type))].sort()

  return (
    <details className={`border border-dashed border-gray-300 rounded-lg p-4 text-xs text-gray-600 ${className}`.trim()}>
      <summary className="cursor-pointer font-medium text-gray-700 select-none">Raw structure inspector</summary>
      <div className="mt-3 space-y-3">
        {children}
        <div>
          <span className="font-semibold text-gray-700">Event types ({uniqueTypes.length}): </span>
          <span className="font-mono">{uniqueTypes.join(', ')}</span>
        </div>
        <Sample label="GAME_START entry (player names, setup):" value={first('GAME_START') ?? 'none: no GAME_START event found'} />
        <Sample label="GAME_END entry (winner, final lore):" value={first('GAME_END') ?? 'none'} />
        <Sample label="First CARD_DRAWN entry:" value={first('CARD_DRAWN') ?? 'none: no CARD_DRAWN events found'} />
        <Sample label="First MULLIGAN entry:" value={first('MULLIGAN') ?? 'none'} />
        <Sample label="First 3 raw entries (top-level structure):" value={rawLogs.slice(0, 3)} maxHeight="max-h-64" />
      </div>
    </details>
  )
}
