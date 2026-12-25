import { INK_HEX } from '../../lib/inkColors'

const PIE = { r: 42, cx: 50, cy: 50 }

function pointAt(angle) {
  const rad = (angle * Math.PI) / 180
  return [PIE.cx + PIE.r * Math.cos(rad), PIE.cy + PIE.r * Math.sin(rad)]
}

// data: [{ label, value, color }] → the same with each slice's SVG path,
// drawn clockwise from 12 o'clock. A slice that is the whole pie is a circle.
function pieSlices(data, total) {
  const { r, cx, cy } = PIE
  let cursor = -90
  return data.map(d => {
    const frac = d.value / total
    const sweep = frac * 360
    const [x1, y1] = pointAt(cursor)
    const [x2, y2] = pointAt(cursor + sweep)
    cursor += sweep
    const path = frac >= 0.9999
      ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
      : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x2} ${y2} Z`
    return { ...d, path }
  })
}

// data: [{ label, value, color }]
export function PieChart({ data }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  if (total === 0) return <p className="text-xs text-gray-400">No data</p>
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="w-24 h-24 flex-shrink-0">
        {pieSlices(data, total).map(s => (
          <path key={s.label} d={s.path} fill={s.color} stroke="var(--color-white)" strokeWidth="1" />
        ))}
      </svg>
      <div className="space-y-1">
        {data.map(d => (
          <div key={d.label} className="flex items-center gap-1.5 text-xs">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: d.color }} />
            <span className="text-gray-600">{d.label}</span>
            <span className="font-semibold text-gray-900 tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// data: [{ label, value, color }]
export function BarChart({ data }) {
  const max = Math.max(1, ...data.map(d => d.value))
  return (
    <div className="space-y-1.5">
      {data.map(d => (
        <div key={d.label} className="flex items-center gap-2">
          <span className="w-24 flex-shrink-0 text-xs text-gray-600 truncate">{d.label}</span>
          <div className="flex-1 bg-gray-100 rounded h-4 overflow-hidden">
            <div
              className="h-full rounded"
              style={{ width: `${(d.value / max) * 100}%`, background: d.color }}
            />
          </div>
          <span className="w-6 flex-shrink-0 text-xs font-semibold text-gray-900 tabular-nums text-right">
            {d.value}
          </span>
        </div>
      ))}
    </div>
  )
}

const CURVE_HEIGHT = 140

// buckets: [{ label, total, segments: [{ ink, value }] }], as costCurve() gives.
export function CostCurveChart({ buckets, inks }) {
  const max = Math.max(1, ...buckets.map(b => b.total))
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height: CURVE_HEIGHT }}>
        {buckets.map(b => (
          <div key={b.label} className="flex-1 flex flex-col items-center justify-end h-full">
            <div className="w-full flex flex-col-reverse justify-start" style={{ height: '100%' }}>
              {b.total === 0 ? null : (
                <div style={{ height: `${(b.total / max) * 100}%` }} className="w-full flex flex-col-reverse">
                  {b.segments.map(seg => seg.value > 0 && (
                    <div
                      key={seg.ink}
                      style={{ height: `${(seg.value / b.total) * 100}%`, background: INK_HEX[seg.ink] || '#9ca3af' }}
                      className="w-full"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1">
        {buckets.map(b => (
          <span key={b.label} className="flex-1 text-center text-xs text-gray-500">{b.label}</span>
        ))}
      </div>
      {inks.length > 1 && (
        <div className="flex flex-wrap gap-3 mt-2">
          {inks.map(ink => (
            <div key={ink} className="flex items-center gap-1.5 text-xs">
              <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: INK_HEX[ink] }} />
              <span className="text-gray-600 capitalize">{ink}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
