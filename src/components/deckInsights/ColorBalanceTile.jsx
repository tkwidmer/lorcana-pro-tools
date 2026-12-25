import { colorBalanceLabel } from '../../lib/deckInsights'
import { InsightTile } from './InsightTile'

const INK_BAR = {
  amber: 'bg-amber-400',
  amethyst: 'bg-purple-500',
  emerald: 'bg-emerald-500',
  ruby: 'bg-red-500',
  sapphire: 'bg-blue-500',
  steel: 'bg-slate-500',
}

// Copies per ink color, with each color's non-inkable share and any splashes marked.
export function ColorBalanceTile({ colorBalance }) {
  const { entries, splashes, total, unknown } = colorBalance
  const maxTotal = Math.max(...entries.map(e => e.total))
  return (
    <InsightTile title="Ink Color Balance" note={colorBalanceLabel(colorBalance)}>
      <div className="space-y-2">
        {entries.map(({ color, total: ct, nonInkable, pct }) => {
          const barW = Math.round((ct / maxTotal) * 100)
          const nonInkW = ct > 0 ? Math.round((nonInkable / ct) * barW) : 0
          const isSplash = splashes.some(s => s.color === color)
          return (
            <div key={color}>
              <div className="flex items-center gap-2 mb-0.5">
                <img src={`/ink/${color}.png`} alt={color} className="w-3.5 h-3.5 shrink-0" />
                <span className={`text-xs font-medium capitalize ${isSplash ? 'text-gray-400' : 'text-gray-700'}`}>
                  {color}{isSplash ? ' (splash)' : ''}
                </span>
                <span className="ml-auto text-xs text-gray-400 tabular-nums">
                  {ct} cop{ct === 1 ? 'y' : 'ies'} · {Math.round(pct * 100)}%
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full flex">
                  <div className={`h-full ${INK_BAR[color] || 'bg-gray-400'} rounded-full`} style={{ width: `${barW - nonInkW}%` }} />
                  {nonInkW > 0 && <div className="h-full bg-orange-300" style={{ width: `${nonInkW}%` }} />}
                </div>
              </div>
              {nonInkable > 0 && (
                <div className="text-xs text-orange-500 mt-0.5">
                  {nonInkable} non-inkable · can't use as ink if flooded
                </div>
              )}
            </div>
          )
        })}
      </div>
      {unknown > 0 && (
        <p className="text-xs text-gray-400 mt-2 pt-2 border-t border-gray-100">
          {unknown} cop{unknown === 1 ? 'y' : 'ies'} not in database, so color data may be incomplete.
        </p>
      )}
      {splashes.length > 0 && (
        <p className="text-xs text-gray-400 mt-2 pt-2 border-t border-gray-100">
          Splash colors (&lt;{Math.round(total * 0.10)}–4 copies) may be inconsistent to draw.
        </p>
      )}
    </InsightTile>
  )
}
