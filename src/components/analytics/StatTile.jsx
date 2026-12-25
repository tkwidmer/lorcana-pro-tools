// Bordered label-over-value tile for the Analytics overview and chart summaries.
export function StatTile({ label, value, hint, className = 'border-gray-200 p-4', valueClassName = 'text-2xl font-bold text-gray-900' }) {
  return (
    <div className={`border rounded-lg ${className}`}>
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <div className={valueClassName}>{value}</div>
      {hint != null && <div className="text-xs text-gray-400 mt-0.5">{hint}</div>}
    </div>
  )
}
