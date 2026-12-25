import { pct } from '../../lib/drawOddsMath'
import { oddsColor } from '../../lib/statColors'
import { TURN_COLS } from '../../lib/targetedOdds'

// Simulated odds at each mulligan count. range: [{ m, p }].
export function MulliganRangeRow({ range }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2">
      {range.map(({ m, p }) => (
        <div key={m} className="text-center min-w-[3rem]">
          <div className={`text-sm font-bold tabular-nums ${oddsColor(p)}`}>{pct(p)}</div>
          <div className="text-xs text-gray-400">Mull {m}</div>
        </div>
      ))}
    </div>
  )
}

// No-mulligan odds for the opening hand and each of TURN_COLS. `twoPlus`, when given, is
// the chance of two or more copies for the same columns (opening hand first).
export function TurnOddsRow({ opening, turns, twoPlus }) {
  const columns = [
    { label: 'Opening', p: opening },
    ...TURN_COLS.map((T, i) => ({ label: `Turn ${T}`, p: turns[i] })),
  ]
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {columns.map(({ label, p }, i) => (
        <div key={label} className="text-center min-w-[4rem]">
          <div className={`text-base font-bold tabular-nums ${oddsColor(p)}`}>{pct(p)}</div>
          <div className="text-xs text-gray-400">{label}</div>
          {twoPlus && (
            <div className="text-xs text-gray-300 tabular-nums">{pct(twoPlus[i])} 2+</div>
          )}
        </div>
      ))}
    </div>
  )
}
