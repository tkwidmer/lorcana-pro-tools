import { pct } from '../../lib/drawOddsMath'
import { brickGradeColor, brickRiskColor, brickBarColor } from '../../lib/statColors'
import { InsightTile } from './InsightTile'
import { ThresholdBars } from './ThresholdBars'

// Copies at each ink cost as stacked inkable / non-inkable bars.
export function InkCurveTile({ curve }) {
  const { bars, maxCount, avgCost, hasNonInkable } = curve
  return (
    <InsightTile title="Ink Curve" note={`avg ${avgCost.toFixed(1)}`}>
      <div className="flex items-end gap-1.5">
        {bars.map(({ cost, count, nonInkable }) => {
          const totalH = Math.round((count / maxCount) * 52)
          const nonInkH = count > 0 ? Math.round((nonInkable / count) * totalH) : 0
          const inkH = totalH - nonInkH
          return (
            <div key={cost} className="flex flex-col items-center gap-0.5 flex-1">
              <span className="text-xs font-medium text-gray-600">{count}</span>
              <div className="w-full flex flex-col-reverse min-h-[3px]" style={{ height: `${totalH}px` }}>
                {inkH > 0 && <div className={`w-full bg-gray-900 ${nonInkH === 0 ? 'rounded-t' : ''}`} style={{ height: `${inkH}px` }} />}
                {nonInkH > 0 && <div className="w-full bg-orange-400 rounded-t" style={{ height: `${nonInkH}px` }} />}
              </div>
              <span className="text-xs text-gray-500">{cost}</span>
            </div>
          )
        })}
      </div>
      {hasNonInkable && (
        <div className="flex items-center gap-3 mt-2">
          <span className="flex items-center gap-1 text-xs text-gray-400">
            <span className="inline-block w-2 h-2 rounded-sm bg-gray-900" /> inkable
          </span>
          <span className="flex items-center gap-1 text-xs text-orange-500">
            <span className="inline-block w-2 h-2 rounded-sm bg-orange-400" /> non-inkable
          </span>
        </div>
      )}
    </InsightTile>
  )
}

function curveBarColor(p) {
  if (p >= 0.90) return 'bg-green-500'
  if (p >= 0.75) return 'bg-yellow-400'
  if (p >= 0.55) return 'bg-orange-400'
  return 'bg-red-500'
}

function curveTextColor(p) {
  if (p >= 0.90) return 'text-green-600'
  if (p >= 0.75) return 'text-yellow-600'
  if (p >= 0.55) return 'text-orange-500'
  return 'text-red-600'
}

// P(a playable card by each turn). curveProbability: [{ turn, prob }].
export function CurveProbabilityTile({ curveProbability, maxMulligan, hasScry }) {
  return (
    <InsightTile title="Curve Probability" note="P(playable by turn)">
      <ThresholdBars
        bars={curveProbability.map(({ turn, prob }) => ({ turn, p: prob }))}
        threshold={0.80}
        barColor={curveBarColor}
        textColor={curveTextColor}
      />
      <p className="text-xs text-gray-400 mt-2">
        Mull {maxMulligan} · dashed = 80%
        {hasScry && <> · scry not included</>}
      </p>
    </InsightTile>
  )
}

// A risk as a bar that fills at 30%.
function RiskMeter({ label, risk, caption }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-gray-500">{label}</span>
        <span className={`text-xs font-semibold tabular-nums ${brickRiskColor(risk)}`}>
          {pct(risk)}
        </span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${brickBarColor(risk)}`}
          style={{ width: `${Math.min(100, risk / 0.30 * 100).toFixed(1)}%` }}
        />
      </div>
      <div className="text-xs text-gray-400 mt-0.5">{caption}</div>
    </div>
  )
}

export function BrickabilityTile({ brickability }) {
  const { grade, uninkableRisk, curveRisk, uninkableCount, playableCount, curveThreshold, unknownCount } = brickability
  return (
    <InsightTile
      title="Brickability"
      aside={<div className={`text-2xl font-black leading-none ${brickGradeColor(grade)}`}>{grade}</div>}
    >
      <div className="space-y-3">
        <RiskMeter label="Uninkable hand" risk={uninkableRisk} caption={<>{uninkableCount} non-inkable · 3+ after mull</>} />
        <RiskMeter label="Dead draw" risk={curveRisk} caption={<>{playableCount} playable (≤{curveThreshold} cost) · after mull</>} />
      </div>
      {unknownCount > 0 && (
        <p className="text-xs text-gray-400 mt-3 pt-2 border-t border-gray-100">
          {unknownCount} cop{unknownCount === 1 ? 'y' : 'ies'} not in database, so ink data may be incomplete.
        </p>
      )}
    </InsightTile>
  )
}
