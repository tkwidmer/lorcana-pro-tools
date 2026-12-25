import { CHART_H, CHART_PAD } from '../../lib/analyticsTrends'
import { StatTile } from './StatTile'

export function ChartStat({ label, value, border = 'border-gray-200', color = 'text-gray-900' }) {
  return <StatTile label={label} value={value} className={`bg-gray-50 p-3 ${border}`} valueClassName={`text-lg font-bold ${color}`} />
}

// A horizontal rule across the plot at height y, labelled on the left axis.
export function GridLine({ y, width, pad = CHART_PAD, label, stroke = '#e5e7eb', strokeWidth = 1, dash = '6 3' }) {
  return (
    <g>
      <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={dash} />
      <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize={18} fill="#9ca3af">{label}</text>
    </g>
  )
}

// Labels under the plot; the first and last are anchored to stay inside it.
export function AxisLabels({ labels }) {
  return labels.map(({ x, text }, i) => (
    <text
      key={i} x={x} y={CHART_H - 4}
      textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}
      fontSize={16} fill="#9ca3af"
    >
      {text}
    </text>
  ))
}

export function LineSeries({ path, points, color }) {
  return (
    <>
      <path d={path} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {points.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={4} fill={color} />)}
    </>
  )
}

// A faint dot per game: green for a win, red for a loss.
export function ResultDots({ dots }) {
  return dots.map(({ x, y, won }, i) => (
    <circle key={i} cx={x} cy={y} r={5} fill={won ? '#86efac' : '#fca5a5'} opacity={0.5} />
  ))
}
