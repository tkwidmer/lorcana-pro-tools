import { InkIcons } from '../InkIcons'

// The bordered table of the Win Rates list and Meta Drift: `head` is the
// header row's cells, the first column left-aligned and the rest right.
export function StatsTable({ head, className = '', children }) {
  return (
    <div className={`overflow-x-auto border border-gray-200 rounded-lg ${className}`.trimEnd()}>
      <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
        <thead>
          <tr className="text-left text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-200 bg-gray-50">
            {head}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

// An archetype's inks and name in a table's first column; `strong` for a
// row of the main table rather than of a drill-in.
export function ArchetypeCell({ colors, name, strong = false }) {
  return (
    <td className="py-1.5 px-3">
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <InkIcons colors={colors} size={16} />
        <span className={strong ? 'font-medium text-gray-900' : 'text-gray-900'}>{name}</span>
      </span>
    </td>
  )
}

// The drill-in under a clicked row: a full-width cell with a forge edge.
export function DrillInRow({ colSpan, title, children }) {
  return (
    <tr className="border-b border-gray-200">
      <td colSpan={colSpan} className="p-0">
        <div className="p-3 bg-gray-50 border-l-4 border-forge">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">{title}</h3>
          {children}
        </div>
      </td>
    </tr>
  )
}
