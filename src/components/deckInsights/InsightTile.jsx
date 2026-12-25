// One tile of the Deck Insights grid: a small caps title, something on the right of it
// (`note` for the usual gray caption, `aside` for anything else) and the tile's body.
export function InsightTile({ title, note, aside, headerClass = 'mb-3', className = '', children }) {
  return (
    <div className={`border border-gray-200 rounded-lg p-4${className && ` ${className}`}`}>
      <div className={`flex items-center justify-between ${headerClass}`}>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
        {aside ?? <span className="text-xs text-gray-400">{note}</span>}
      </div>
      {children}
    </div>
  )
}
