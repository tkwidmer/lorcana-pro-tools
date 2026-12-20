import { useEffect, useMemo, useState } from 'react'
import { cutOutlook } from '../lib/cutOutlook'
import { Card } from './ui/Card'

const ROW_LABEL = { win: 'Win', draw: 'Draw', loss: 'Loss', in: 'Result in' }
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`
const percent = (x) => (x > 0 && x < 0.005 ? '<1%' : x < 1 && x > 0.995 ? '>99%' : `${Math.round(x * 100)}%`)
const tone = (x) => (x >= 0.995 ? 'text-green-700 font-semibold' : x <= 0.005 ? 'text-gray-400' : 'text-gray-900 font-semibold')

// A player's chance of finishing inside each line for a win, a draw and a
// loss in the round being played (cutOutlook()). The simulation takes about a
// quarter of a second, so it runs after paint, and again only when a result
// comes in, not on every live refetch.
export function CutOutlook({ standings, matches, structure, playerId }) {
  const reported = useMemo(() => (matches ?? []).filter((m) => m.status === 'COMPLETE').length, [matches])
  const key = `${structure?.eventId}:${structure?.activeRoundNumber}:${playerId}:${matches?.length}:${reported}:${standings?.length}`
  const [done, setDone] = useState(null) // { key, outlook }
  useEffect(() => {
    const id = setTimeout(() => setDone({ key, outlook: cutOutlook({ standings, matches, structure, playerId }) }), 0)
    return () => clearTimeout(id)
    // `key` stands for the inputs: a refetch with no new result keeps the same numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const outlook = done?.outlook
  if (!outlook) return null
  const { rows, lines, cutLine, overall, needs } = outlook
  return (
    <Card className="p-5" title="Cut outlook" description={
      <>Round {outlook.roundNumber} of {outlook.totalRounds} · {outlook.opponentName ? `vs ${outlook.opponentName}` : outlook.paired ? 'your result is in' : 'not yet paired'}</>
    }>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left py-2 pr-3 font-medium">This round</th>
              {lines.map((n) => (
                <th key={n} className={`text-right py-2 px-3 font-medium whitespace-nowrap ${n === cutLine ? 'text-forge-ink' : ''}`}>Top {n}{n === cutLine && '*'}</th>
              ))}
              <th className="text-right py-2 pl-3 font-medium whitespace-nowrap">Likely finish</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            <tr className="bg-forge-soft">
              <td className="py-2 pr-3 pl-2 font-display uppercase tracking-wide text-gray-900">Chance now</td>
              {lines.map((n) => (
                <td key={n} className={`py-2 px-3 text-right font-mono ${tone(overall[n])}`}>{percent(overall[n])}</td>
              ))}
              <td />
            </tr>
            {rows.map((row) => (
              <tr key={row.result}>
                <td className="py-2 pr-3 font-display uppercase tracking-wide text-gray-900">{ROW_LABEL[row.result]}</td>
                {lines.map((n) => (
                  <td key={n} className={`py-2 px-3 text-right font-mono ${tone(row.chance[n])}`}>{percent(row.chance[n])}</td>
                ))}
                <td className="py-2 pl-3 text-right text-gray-600 whitespace-nowrap">
                  {row.finish[0] === row.finish[1] ? ordinal(row.finish[0]) : `${ordinal(row.finish[0])}–${ordinal(row.finish[1])}`}
                </td>
              </tr>
            ))}
            <tr>
              <td className="py-2 pr-3 font-display uppercase tracking-wide text-gray-900">Likely needs</td>
              {lines.map((n) => (
                <td key={n} className="py-2 px-3 text-right whitespace-nowrap">
                  {needs[n] ? <><span className="font-mono font-semibold text-gray-900">{needs[n].record}</span> <span className="text-xs text-gray-500">({percent(needs[n].chance)})</span></> : '—'}
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500 mt-3">
        {cutLine && lines.includes(cutLine) && <>* this event’s top cut · </>}
        Likely needs: the worst final record that makes the line at least half the time, with how often it does. From {outlook.runs.toLocaleString('en-US')} simulated finishes of the remaining Swiss rounds: real pairings where they exist, Play Hub tiebreakers, coin-flip matches, and draws at the rate tables like these have drawn in past events.
      </p>
    </Card>
  )
}
