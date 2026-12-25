const BAR_HEIGHT = 52

// One bar per turn for a probability, with a dashed line at `threshold`.
// bars: [{ turn, p }]; barColor and textColor map p to a class.
export function ThresholdBars({ bars, threshold, barColor, textColor }) {
  return (
    <div className="flex items-end gap-1.5">
      {bars.map(({ turn, p }) => (
        <div key={turn} className="flex flex-col items-center gap-0.5 flex-1">
          <span className={`text-xs font-semibold tabular-nums ${textColor(p)}`}>
            {Math.round(p * 100)}%
          </span>
          <div className="relative w-full" style={{ height: `${BAR_HEIGHT}px` }}>
            <div
              className="absolute w-full border-t border-dashed border-gray-300"
              style={{ bottom: `${threshold * BAR_HEIGHT}px` }}
            />
            <div
              className={`absolute bottom-0 w-full rounded-t ${barColor(p)}`}
              style={{ height: `${Math.max(2, p * BAR_HEIGHT)}px` }}
            />
          </div>
          <span className="text-xs text-gray-500">T{turn}</span>
        </div>
      ))}
    </div>
  )
}
