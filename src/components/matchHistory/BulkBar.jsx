const BAR = 'flex items-center gap-3 mb-4 px-3 py-2.5 bg-gray-900 text-white rounded-lg text-sm'

// The bar above the filters while games are selected.
export function BulkActionBar({ count, importable, onImport, onClear }) {
  return (
    <div className={BAR}>
      <span className="font-medium">{count} selected</span>
      <span className="text-gray-400">·</span>
      <div className="flex items-center gap-2 ml-auto">
        {importable > 0 && (
          <button
            onClick={onImport}
            className="px-3 py-1 bg-white text-gray-900 rounded text-xs font-semibold hover:bg-gray-100 transition-colors"
          >
            Import Gamelogs ({importable})
          </button>
        )}
        <button
          onClick={onClear}
          className="px-3 py-1 text-gray-300 hover:text-white text-xs transition-colors"
        >
          Clear
        </button>
      </div>
    </div>
  )
}

// The same bar while a bulk import runs: `progress` is { done, total, errors, label }.
export function BulkProgress({ progress }) {
  return (
    <div className={BAR}>
      <span className="font-medium">{progress.label}…</span>
      <span className="text-gray-300">{progress.done}/{progress.total}</span>
      {progress.errors > 0 && <span className="text-red-400">{progress.errors} failed</span>}
      <div className="ml-auto h-1.5 w-32 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-white rounded-full transition-all"
          style={{ width: `${(progress.done / progress.total) * 100}%` }}
        />
      </div>
    </div>
  )
}
