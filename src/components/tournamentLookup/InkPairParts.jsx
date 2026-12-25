import { InkIcons } from '../InkIcons'

// A table row's ink pair: its half-and-half icon, with the ink names from sm up.
export function InkPairLabel({ inks }) {
  return (
    <span className="inline-flex items-center gap-2">
      <InkIcons colors={inks} size={26} pair />
      <span className="max-sm:hidden capitalize text-gray-900 font-medium">{inks.join(' / ')}</span>
    </span>
  )
}

// One cell of a matchup matrix: `top` over `bottom` on the `tone` background
// classes; empty without a record (`top` undefined).
export function MatrixCell({ title, tone, top, bottom }) {
  return (
    <td title={title} className={`w-14 h-10 text-center rounded ${tone}`}>
      {top !== undefined && (
        <>
          <div className="font-mono font-semibold text-gray-900">{top}</div>
          <div className="text-xs text-gray-500 font-mono">{bottom}</div>
        </>
      )}
    </td>
  )
}
