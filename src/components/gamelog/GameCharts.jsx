import { loreCurve, decisiveRound } from '../../lib/turningPoints'
import { inkwellCurve, chartFrame } from '../../lib/gamelogView'

const LEGEND = 'flex items-center gap-1 text-xs text-gray-500'

// Both players' lore after each round, the decisive round marked (turningPoints.js).
export function LoreRaceChart({ gamelog, p1Name, p2Name }) {
  const curve = loreCurve(gamelog)
  const decisive = decisiveRound(gamelog)
  const lastRound = curve[1].length - 1
  const maxLore = Math.max(20, ...curve[1], ...curve[2])
  const { W, H, PAD, chartW, chartH, x, y, path } = chartFrame(lastRound, maxLore)
  const step = Math.max(1, Math.floor(lastRound / 8))

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Lore Race</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 140 }}>
        {[0, 5, 10, 15, 20].map(v => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-gray-200" strokeWidth="0.5" />
            <text x={PAD.left - 4} y={y(v) + 3.5} textAnchor="end" fontSize="7" className="fill-gray-400">{v}</text>
          </g>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(20)} y2={y(20)} className="stroke-emerald-500" strokeWidth="1" strokeDasharray="3,3" opacity="0.6" />
        {decisive && (
          <g>
            <line x1={x(decisive.round)} x2={x(decisive.round)} y1={PAD.top} y2={PAD.top + chartH} className="stroke-gray-500" strokeWidth="1" strokeDasharray="2,2" />
            <text x={x(decisive.round) + 3} y={PAD.top + 7} fontSize="7" className="fill-gray-500">decided</text>
          </g>
        )}
        <path d={path(curve[2])} fill="none" className="stroke-forge" strokeWidth="2" strokeLinejoin="round" />
        <path d={path(curve[1])} fill="none" className="stroke-gray-900" strokeWidth="2" strokeLinejoin="round" />
        {curve[1].map((_, r) => r > 0 && r % step === 0 && (
          <text key={r} x={x(r)} y={H - 4} textAnchor="middle" fontSize="7" className="fill-gray-400">{r}</text>
        ))}
        <text x={PAD.left + chartW / 2} y={H - 4} textAnchor="middle" fontSize="7" className="fill-gray-300">round</text>
      </svg>
      <div className="flex items-center gap-4 mt-1 flex-wrap">
        <span className={LEGEND}><span className="inline-block w-3 h-0.5 bg-gray-900" />{p1Name}</span>
        <span className={LEGEND}><span className="inline-block w-3 h-0.5 bg-forge" />{p2Name}</span>
        <span className="flex items-center gap-1 text-xs text-gray-400 ml-auto"><span className="inline-block w-3 h-0.5 border-t border-dashed border-emerald-500" />win (20)</span>
      </div>
      <p className="text-xs text-gray-500 mt-2">
        Final score {curve[1][lastRound]}–{curve[2][lastRound]}.{' '}
        {decisive
          ? `Decided on round ${decisive.round}, when the winner went ${decisive.winnerLead} ahead for good.`
          : 'No decisive round: the game has no winner, or the winner did not finish ahead on lore.'}
      </p>
    </div>
  )
}

// Each player's inkwell size round by round, against the one-ink-a-turn line.
export function InkwellChart({ turns, turnCount, p1Name, p2Name }) {
  const curve = inkwellCurve(turns, turnCount)
  if (!curve) return null
  const { maxTurn, p1Ink, p2Ink } = curve

  const maxInk = Math.max(1, maxTurn, ...p1Ink, ...p2Ink)
  const { W, H, PAD, chartW, x, y, path } = chartFrame(maxTurn, maxInk)
  const step = Math.max(1, Math.floor(maxTurn / 8))
  const gridSteps = [...new Set([0, Math.round(maxInk / 4), Math.round(maxInk / 2), Math.round(3 * maxInk / 4), maxInk])]

  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Inkwell Over Time</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 140 }}>
        {gridSteps.map(v => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e5e7eb" strokeWidth="0.5" />
            <text x={PAD.left - 4} y={y(v) + 3.5} textAnchor="end" fontSize="7" fill="#9ca3af">{v}</text>
          </g>
        ))}
        <path d={`M${x(0)},${y(0)} L${x(maxTurn)},${y(maxTurn)}`} fill="none" stroke="#9ca3af" strokeWidth="1" strokeDasharray="3,3" opacity="0.6" />

        <path d={path(p2Ink)} fill="none" stroke="#f87171" strokeWidth="2" strokeLinejoin="round" />
        <path d={path(p1Ink)} fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinejoin="round" />

        {p1Ink.map((_, t) => t > 0 && t % step === 0 && (
          <text key={t} x={x(t)} y={H - 4} textAnchor="middle" fontSize="7" fill="#9ca3af">{t}</text>
        ))}
        <text x={PAD.left + chartW / 2} y={H - 4} textAnchor="middle" fontSize="7" fill="#d1d5db">turn</text>
      </svg>
      <div className="flex items-center gap-4 mt-1">
        <span className={LEGEND}><span className="inline-block w-3 h-0.5 bg-blue-400" />{p1Name}</span>
        <span className={LEGEND}><span className="inline-block w-3 h-0.5 bg-red-400" />{p2Name}</span>
        <span className="flex items-center gap-1 text-xs text-gray-400 ml-auto"><span className="inline-block w-3 h-0.5 border-t border-dashed border-gray-400" />1 ink/turn</span>
      </div>
    </div>
  )
}
