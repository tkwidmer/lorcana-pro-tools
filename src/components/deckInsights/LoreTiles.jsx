import { pct } from '../../lib/drawOddsMath'
import { questPressureChart } from '../../lib/deckInsights'
import { SIM_TURNS } from '../../lib/questPressureSim'
import { InsightTile } from './InsightTile'
import { ThresholdBars } from './ThresholdBars'

function loreBarColor(lore) {
  if (lore === 0) return 'bg-gray-200'
  if (lore === 1) return 'bg-blue-300'
  if (lore === 2) return 'bg-blue-500'
  if (lore === 3) return 'bg-blue-700'
  return 'bg-blue-900'
}

function loreTextColor(lore) {
  if (lore === 0) return 'text-gray-400'
  if (lore === 1) return 'text-blue-400'
  if (lore === 2) return 'text-blue-500'
  if (lore === 3) return 'text-blue-700'
  return 'text-blue-900'
}

// Copies of characters and locations at each lore value.
export function LoreDensityTile({ loreDensity }) {
  const { distribution, totalQuesters, questingCopies, avgLore } = loreDensity
  const maxCount = Math.max(...distribution.map(d => d.count), 1)
  const questingPct = totalQuesters > 0 ? Math.round((questingCopies / totalQuesters) * 100) : 0
  return (
    <InsightTile title="Lore Density" note={<>avg {avgLore.toFixed(2)} ◆ per quester</>}>
      <div className="flex items-end gap-1.5 mb-3">
        {distribution.map(({ lore, count }) => (
          <div key={lore} className="flex flex-col items-center gap-0.5 flex-1">
            <span className={`text-xs font-semibold tabular-nums ${loreTextColor(lore)}`}>{count}</span>
            <div
              className={`w-full rounded-t min-h-[3px] ${loreBarColor(lore)}`}
              style={{ height: `${Math.max(3, Math.round((count / maxCount) * 52))}px` }}
            />
            <span className="text-xs text-gray-500">{lore}◆</span>
          </div>
        ))}
      </div>
      <div className="text-xs text-gray-500 space-y-0.5">
        <div className="flex justify-between">
          <span>Questing characters &amp; locations</span>
          <span className="tabular-nums font-medium text-gray-700">{questingCopies} / {totalQuesters} ({questingPct}%)</span>
        </div>
      </div>
    </InsightTile>
  )
}

const CHART = { W: 300, H: 96, padL: 22, padR: 6, padT: 6, padB: 18 }

// Average cumulative lore by turn, with the 10th–90th percentile band.
export function QuestPressureTile({ questPressure, hasScry }) {
  const { avgLore, estWinTurn, loreBands } = questPressure
  const { W, H, padL, padR, padB } = CHART
  const { tx, ty, linePoints, bandPoints } = questPressureChart(avgLore, loreBands, CHART)
  const callouts = [3, 7, 11].map(i => ({ turn: i + 1, lore: avgLore[i].toFixed(1) }))
  return (
    <InsightTile
      title="Quest Pressure"
      headerClass="mb-1"
      note={estWinTurn != null ? <>avg win ~T{estWinTurn}</> : <>avg &lt;20 by T{SIM_TURNS}</>}
    >
      <div className="flex gap-3 mb-2">
        {callouts.map(({ turn, lore }) => (
          <div key={turn} className="text-center">
            <div className="text-xs text-gray-400">T{turn}</div>
            <div className="text-xs font-semibold tabular-nums text-gray-700">{lore}</div>
          </div>
        ))}
        <div className="text-xs text-gray-300 self-end pb-px ml-0.5">avg lore</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: '96px' }}>
        {[5, 10, 15, 20].map(v => (
          <g key={v}>
            <line x1={padL} y1={ty(v).toFixed(1)} x2={W - padR} y2={ty(v).toFixed(1)}
              stroke={v === 20 ? '#ef4444' : '#e5e7eb'}
              strokeWidth={v === 20 ? 1 : 0.5}
              strokeDasharray={v === 20 ? '3 3' : undefined}
            />
            <text x={padL - 3} y={ty(v)} textAnchor="end" fontSize="6" fill={v === 20 ? '#ef4444' : '#9ca3af'} dominantBaseline="middle">{v}</text>
          </g>
        ))}
        {avgLore.map((_, i) => (
          <text key={i} x={tx(i).toFixed(1)} y={H - padB + 9} textAnchor="middle" fontSize="6" fill="#9ca3af">T{i + 1}</text>
        ))}
        <polygon points={bandPoints} fill="#1d4ed8" fillOpacity="0.12" stroke="none" />
        <polyline points={linePoints} fill="none" stroke="#1d4ed8" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        {avgLore.map((v, i) => (
          <circle key={i} cx={tx(i).toFixed(1)} cy={ty(v).toFixed(1)} r="2" fill="#1d4ed8" />
        ))}
      </svg>
      <p className="text-xs text-gray-400 mt-1">
        Line = average · shaded = 10th–90th percentile
        {hasScry && <> · doesn&apos;t model scry or other Action/Item effects</>}
      </p>
    </InsightTile>
  )
}

function winBarColor(p) {
  if (p >= 0.75) return 'bg-green-500'
  if (p >= 0.50) return 'bg-yellow-400'
  if (p >= 0.25) return 'bg-orange-400'
  return 'bg-red-500'
}

const FIRST_WIN_TURN = 5

// P(reached 20 lore by each turn), from the same simulation as Quest Pressure.
export function WinTurnTile({ questPressure }) {
  const { winTurnCdf, medianWinTurn, neverWinRate } = questPressure
  const bars = winTurnCdf.slice(FIRST_WIN_TURN - 1).map((p, i) => ({ turn: FIRST_WIN_TURN + i, p }))
  return (
    <InsightTile
      title="Win Turn"
      note={medianWinTurn != null ? <>median ~T{medianWinTurn}</> : <>&lt;50% by T{SIM_TURNS}</>}
    >
      <ThresholdBars bars={bars} threshold={0.50} barColor={winBarColor} textColor={() => 'text-gray-600'} />
      <p className="text-xs text-gray-400 mt-2">
        P(reach 20 lore by turn) · dashed = 50%
        {neverWinRate > 0.005 && <> · {pct(neverWinRate)} not by T{SIM_TURNS}</>}
      </p>
    </InsightTile>
  )
}
