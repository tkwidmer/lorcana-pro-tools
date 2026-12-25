import {
  turnDistribution, rollingWinRate, mmrSeries, inkwellSeries,
  paddedRange, niceGridLines, wholeGridLines, labelIndexes, linePath, formatShortDate, CHART_H as H, CHART_PAD,
} from '../../lib/analyticsTrends'
import { useChartWidth } from '../../hooks/useChartWidth'
import { ChartStat, GridLine, AxisLabels, LineSeries, ResultDots } from './chartParts'

const BAR_H = 120
const WIN_RATE_WINDOW = 10

export function TurnDistributionView({ games }) {
  const { turns, maxGames } = turnDistribution(games)
  if (turns.length === 0) return <div className="text-sm text-gray-500">No turn data available.</div>

  return (
    <div>
      <div className="text-xs text-gray-400 mb-4">Green = wins, red = losses</div>
      <div className="flex items-end gap-1.5">
        {turns.map(({ turn, wins, losses }) => (
          <div key={turn} className="flex flex-col items-center gap-1 flex-1 min-w-0">
            <div className="text-xs text-gray-500 font-medium">{wins + losses}</div>
            <div className="w-full flex flex-col justify-end rounded-sm overflow-hidden" style={{ height: `${BAR_H}px` }}>
              <div className="w-full bg-emerald-400" style={{ height: `${Math.round((wins / maxGames) * BAR_H)}px` }} />
              <div className="w-full bg-red-300" style={{ height: `${Math.round((losses / maxGames) * BAR_H)}px` }} />
            </div>
            <div className="text-xs text-gray-500">{turn}</div>
          </div>
        ))}
      </div>
      <div className="text-xs text-gray-400 mt-1 text-center">Turn count</div>
    </div>
  )
}

export function WinRateTrendView({ games }) {
  const [chartRef, W] = useChartWidth()
  const { sorted, won, rates } = rollingWinRate(games, WIN_RATE_WINDOW)

  if (sorted.length < 2) {
    return <div className="text-sm text-gray-500">Not enough games to show a trend.</div>
  }

  const PAD = CHART_PAD
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom
  const xPos = (i) => PAD.left + (i / (sorted.length - 1)) * chartW
  const yPos = (rate) => PAD.top + (1 - rate) * chartH

  return (
    <div>
      <div className="text-xs text-gray-400 mb-2">Rolling {WIN_RATE_WINDOW}-game win rate</div>
      <svg ref={chartRef} viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
        {[0.25, 0.5, 0.75].map(r => (
          <GridLine
            key={r} y={yPos(r)} width={W} label={<>{r * 100}%</>}
            stroke={r === 0.5 ? '#9ca3af' : '#e5e7eb'} strokeWidth={r === 0.5 ? 1.5 : 1} dash={r === 0.5 ? '6 3' : ''}
          />
        ))}
        <ResultDots dots={won.map((w, i) => ({ x: xPos(i), y: yPos(w ? 1 : 0), won: w }))} />
        <LineSeries path={linePath(rates, xPos, yPos)} points={rates.map((r, i) => [xPos(i), yPos(r)])} color="#3b82f6" />
        <AxisLabels labels={labelIndexes(0, sorted.length - 1).map(i => ({ x: xPos(i), text: formatShortDate(sorted[i].playedAt) }))} />
      </svg>
    </div>
  )
}

export function MMRTrendView({ games }) {
  const [chartRef, W] = useChartWidth()
  const series = mmrSeries(games)

  if (!series) {
    return <div className="text-sm text-gray-500">No imported games with MMR data available. Import games from match history to see MMR trends.</div>
  }

  const { sorted, start, points, min, max } = series
  const padded = paddedRange(min, max, 0.1, 10)

  // MMR is typically 4 digits (unlike the 2-3 digit values other trend charts
  // plot), so the fixed 40px left pad those charts use isn't wide enough —
  // the leading digit renders off the left edge of the SVG viewBox and gets
  // clipped, silently turning e.g. "1400" into "400". Size it to the widest
  // label actually being drawn instead.
  const maxLabelChars = Math.max(String(Math.round(padded.min)).length, String(Math.round(padded.max)).length)
  const PAD = { ...CHART_PAD, left: 16 + maxLabelChars * 11 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom

  // Index 0 is the rating before the first game; 1..n follow each game.
  const allPoints = [start, ...points]
  const last = allPoints.length - 1
  const xPos = (i) => PAD.left + (i / Math.max(1, last)) * chartW
  const yPos = (mmr) => PAD.top + (1 - (mmr - padded.min) / padded.span) * chartH

  const end = points[points.length - 1]
  const net = end - start

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <ChartStat label="Start MMR" value={start.toFixed(0)} />
        <ChartStat label="End MMR" value={end.toFixed(0)} />
        <ChartStat
          label="Net Change" value={<>{net >= 0 ? '+' : ''}{net.toFixed(0)}</>}
          border={net >= 0 ? 'border-green-200' : 'border-red-200'} color={net >= 0 ? 'text-green-600' : 'text-red-600'}
        />
        <ChartStat label="Highest" value={max.toFixed(0)} />
        <ChartStat label="Lowest" value={min.toFixed(0)} />
      </div>
      <div className="text-xs text-gray-400 mb-2">MMR over time (imported games only)</div>
      <svg ref={chartRef} viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
        {niceGridLines(padded.min, padded.max).map(mmr => (
          <GridLine key={mmr} y={yPos(mmr)} width={W} pad={PAD} label={mmr.toFixed(0)} />
        ))}
        <ResultDots dots={sorted.map((game, i) => ({ x: xPos(i + 1), y: yPos(points[i]), won: game.mmr_delta > 0 }))} />
        <LineSeries path={linePath(allPoints, xPos, yPos)} points={allPoints.map((mmr, i) => [xPos(i), yPos(mmr)])} color="#8b5cf6" />
        <AxisLabels labels={labelIndexes(1, last).map(i => ({ x: xPos(i), text: formatShortDate(sorted[i - 1].playedAt) }))} />
      </svg>
    </div>
  )
}

export function InkwellTrendView({ games }) {
  const [chartRef, W] = useChartWidth()
  const { sorted, inkTotals, turnTotals, avgInk, avgTurns } = inkwellSeries(games)

  if (sorted.length < 2) {
    return <div className="text-sm text-gray-500">Not enough games to show a trend.</div>
  }

  const PAD = CHART_PAD
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom
  const maxVal = Math.max(1, ...inkTotals, ...turnTotals)
  const xPos = (i) => PAD.left + (i / (sorted.length - 1)) * chartW
  const yPos = (v) => PAD.top + (1 - v / maxVal) * chartH
  const overinking = avgInk > avgTurns

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <ChartStat label="Avg Final Inkwell" value={avgInk.toFixed(1)} />
        <ChartStat label="Avg Turns" value={avgTurns.toFixed(1)} />
        <ChartStat
          label="Ink vs Turns" value={<>{overinking ? '+' : ''}{(avgInk - avgTurns).toFixed(1)}</>}
          border={overinking ? 'border-amber-200' : 'border-gray-200'} color={overinking ? 'text-amber-600' : 'text-gray-900'}
        />
      </div>
      <div className="text-xs text-gray-400 mb-2">Final inkwell size and turn count at the end of each game. An inkwell running above the turn count suggests overinking.</div>
      <svg ref={chartRef} viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
        {wholeGridLines(maxVal).map(v => <GridLine key={v} y={yPos(v)} width={W} label={v} />)}
        <LineSeries path={linePath(turnTotals, xPos, yPos)} points={turnTotals.map((v, i) => [xPos(i), yPos(v)])} color="#3b82f6" />
        <LineSeries path={linePath(inkTotals, xPos, yPos)} points={inkTotals.map((v, i) => [xPos(i), yPos(v)])} color="#8b5cf6" />
        <AxisLabels labels={labelIndexes(0, sorted.length - 1).map(i => ({ x: xPos(i), text: formatShortDate(sorted[i].playedAt) }))} />
      </svg>
      <div className="flex items-center gap-4 mt-2">
        <span className="flex items-center gap-1 text-xs text-gray-500"><span className="inline-block w-3 h-0.5 bg-blue-500" />Turns played</span>
        <span className="flex items-center gap-1 text-xs text-gray-500"><span className="inline-block w-3 h-0.5 bg-purple-500" />Final inkwell</span>
      </div>
    </div>
  )
}
