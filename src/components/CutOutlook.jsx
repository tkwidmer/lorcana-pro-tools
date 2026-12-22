import { useEffect, useMemo, useState } from 'react'
import { cutForecast, cutOutlook } from '../lib/cutOutlook'
import { Card } from './ui/Card'

const ROW_LABEL = { win: 'Win', draw: 'Draw', loss: 'Loss', in: 'Result in' }
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`
const percent = (x) => (x > 0 && x < 0.005 ? '<1%' : x < 1 && x > 0.995 ? '>99%' : `${Math.round(x * 100)}%`)
// A line's column heading: * the event's top cut, † a line that takes ties.
const lineHead = (n, { cutLine, tied }) => `Top ${n}${n === cutLine ? '*' : ''}${tied.includes(n) ? '†' : ''}`
const lineNotes = ({ lines, cutLine, tied }) => [
  lines.includes(cutLine) && '* this event’s top cut · ',
  ...tied.filter((n) => lines.includes(n)).map((n) => `† Top ${n} takes everyone level on match points with ${ordinal(n)} place · `),
]
const tone = (x) => (x >= 0.995 ? 'text-green-700 font-semibold' : x <= 0.005 ? 'text-gray-400' : 'text-gray-900 font-semibold')

// The simulation takes about a quarter of a second, so `simulate(args)` runs
// after paint, and again only when a result comes in, not on every live refetch.
function useSimulation(simulate, { standings, matches, structure, playerId }) {
  const reported = useMemo(() => (matches ?? []).filter((m) => m.status === 'COMPLETE').length, [matches])
  const key = `${structure?.eventId}:${structure?.activeRoundNumber}:${playerId}:${matches?.length}:${reported}:${standings?.length}`
  const [done, setDone] = useState(null) // { key, result }
  useEffect(() => {
    const id = setTimeout(() => setDone({ key, result: simulate({ standings, matches, structure, playerId }) }), 0)
    return () => clearTimeout(id)
    // `key` stands for the inputs: a refetch with no new result keeps the same numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return done?.result
}

// A player's chance of finishing inside each line for a win, a draw and a
// loss in the round being played (cutOutlook()).
export function CutOutlook({ standings, matches, structure, playerId }) {
  const outlook = useSimulation(cutOutlook, { standings, matches, structure, playerId })
  if (!outlook) return null
  const { rows, lines, cutLine, overall, needs, ids } = outlook
  const mine = ids ? lines.filter((n) => ids[n]?.mine) : []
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
                <th key={n} className={`text-right py-2 px-3 font-medium whitespace-nowrap ${n === cutLine ? 'text-forge-ink' : ''}`}>{lineHead(n, outlook)}</th>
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
      {ids && (
        <div className="mt-4">
          <h3 className="font-display uppercase tracking-wide text-sm text-gray-900">ID check</h3>
          {mine.length === 0
            ? <p className="mt-1 text-sm text-gray-700">A draw at your table does not put both of you inside any line for certain.</p>
            : (
              <ul className="mt-1 space-y-1 text-sm text-gray-700">
                {mine.map((n) => {
                  const { total, tables, drawn, room, mineSafe } = ids[n]
                  return (
                    <li key={n}>
                      <span className="font-semibold text-gray-900">{lineHead(n, outlook)}</span>{' '}
                      {mineSafe
                        ? <><span className="font-semibold text-green-700">A draw is safe:</span> it puts both of you inside on {total}+ pts, whatever the tables still playing do. {tables} table{tables === 1 ? '' : 's'} can ID into it, {drawn} drawn, room for {room} more.</>
                        : <><span className="font-semibold text-red-700">A draw is no longer safe:</span> with the {drawn} draw{drawn === 1 ? '' : 's'} already in, a player who draws can miss.</>}
                    </li>
                  )
                })}
              </ul>
            )}
          <p className="text-xs text-gray-500 mt-2">Counted from the pairings and the results in, with every other table playing to its worst result{mine.some((n) => !outlook.tied.includes(n)) ? '; on a line without ties, finishing level on points with the cut counts as able to miss' : ''}. The Draw row above gives your chance when a draw is not certain.</p>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-3">
        {lineNotes(outlook)}
        Likely needs: the worst final record that makes the line at least half the time, with how often it does. From {outlook.runs.toLocaleString('en-US')} simulated finishes of the remaining Swiss rounds: real pairings where they exist, Play Hub tiebreakers, coin-flip matches, and draws at the rate tables like these have drawn in past events.
      </p>
    </Card>
  )
}

// Where each line will land for the whole room (cutForecast()): of the players
// finishing on each match-point total, the share inside each line.
// One line's ID check (cutForecast().ids[n]): the tables that can draw into
// it, how many it holds, the draws in so far, and where the line lands if the
// rest of them draw.
function IdLine({ n, check, forecast }) {
  const { tables, total, holds, drawn, open, room, over, ifAllDraw } = check
  const count = (k) => `${k} table${k === 1 ? '' : 's'}`
  const now = forecast.lastSeat[n].points
  const sizeNow = forecast.size[n]
  const range = ([low, high]) => (low === high ? low : `${low} to ${high}`)
  return (
    <li>
      <span className="font-semibold text-gray-900">{lineHead(n, forecast)}</span>{' '}
      {count(tables)} can ID into it on {total}+ pts, and {holds === tables ? (tables === 1 ? 'it fits' : `all ${tables} fit`) : `only ${holds} can before a player who drew can miss`}.
      {(drawn > 0 || open < tables) && (
        <> {drawn} drawn, {open} still playing: {over
          ? <span className="font-semibold text-red-700">past the limit, a player who drew can miss.</span>
          : open === 0 ? 'the draws in are safe.' : room === 0
            ? <span className="font-semibold text-amber-700">one more draw can cost a player who drew.</span>
            : `room for ${room} more.`}</>
      )}
      {ifAllDraw && (
        <> If the {open === 1 ? '1 table still playing draws' : `${open} tables still playing all draw`}, the cut {ifAllDraw.lastSeat.points === now ? `stays on ${now} pts` : <span className="font-semibold text-gray-900">moves from {now} to {ifAllDraw.lastSeat.points} pts</span>}
          {ifAllDraw.size && sizeNow && <>, with {range(ifAllDraw.size)} players in (now {range(sizeNow)})</>}.</>
      )}
    </li>
  )
}

export function CutForecast({ standings, matches, structure }) {
  const forecast = useSimulation(cutForecast, { standings, matches, structure })
  if (!forecast) return null
  const { rows, lines, cutLine, lastSeat, size, ids, draws } = forecast
  return (
    <Card className="p-5 mb-4" title="Cut line forecast" description={
      <>Round {forecast.roundNumber} of {forecast.totalRounds} · {forecast.paired ? 'paired' : 'not yet paired'} · {forecast.players} players still in</>
    }>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="text-left py-2 pr-3 font-medium whitespace-nowrap">Finish on</th>
              <th className="text-right py-2 px-3 font-medium">Players</th>
              <th className="text-right py-2 px-3 font-medium">Cumulative</th>
              {lines.map((n) => (
                <th key={n} className={`text-right py-2 px-3 font-medium whitespace-nowrap ${n === cutLine ? 'text-forge-ink' : ''}`}>{lineHead(n, forecast)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((row) => (
              <tr key={row.points}>
                <td className="py-2 pr-3 whitespace-nowrap">
                  <span className="font-mono font-semibold text-gray-900">{row.points}{row.plus && '+'}</span> <span className="text-xs text-gray-500">pts · {row.record}{row.plus && ' or better'}</span>
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-600">{row.plus ? '' : `~${Math.round(row.players)}`}</td>
                <td className="py-2 px-3 text-right font-mono text-gray-600">~{Math.round(row.cumulative)}</td>
                {lines.map((n) => (
                  <td key={n} className={`py-2 px-3 text-right font-mono ${tone(row.chance[n])}`}>{percent(row.chance[n])}</td>
                ))}
              </tr>
            ))}
            <tr className="bg-forge-soft">
              <td className="py-2 pr-3 pl-2 font-display uppercase tracking-wide text-gray-900" colSpan={3}>Cut falls on</td>
              {lines.map((n) => (
                <td key={n} className="py-2 px-3 text-right whitespace-nowrap">
                  <span className="font-mono font-semibold text-gray-900">{lastSeat[n].points}</span> <span className="text-xs text-gray-500">pts ({percent(lastSeat[n].chance)})</span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {ids && Object.keys(ids).length > 0 && (
        <div className="mt-4">
          <h3 className="font-display uppercase tracking-wide text-sm text-gray-900">ID check</h3>
          <p className="mt-1 text-sm text-gray-700">
            <span className="font-semibold text-gray-900">{draws.intentional} ID{draws.intentional === 1 ? '' : 's'}</span> so far this round, of {draws.all} draw{draws.all === 1 ? '' : 's'} reported: flagged intentional by Play Hub, or reported within {draws.minutes} minutes of pairings.
          </p>
          <ul className="mt-1 space-y-1 text-sm text-gray-700">
            {lines.filter((n) => ids[n]).map((n) => <IdLine key={n} n={n} check={ids[n]} forecast={forecast} />)}
          </ul>
          <p className="text-xs text-gray-500 mt-2">
            A table can ID into a line when a draw puts both its players inside it for certain if no other table draws. Counted from the pairings, with every other table playing to its worst result{lines.some((n) => ids[n] && !forecast.tied.includes(n)) ? '; on a line without ties, a player level on points with the cut counts as able to miss' : ''}.
          </p>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-3">
        {lineNotes(forecast)}
        {Object.entries(size).map(([n, [low, high]]) => `likely ${low === high ? low : `${low} to ${high}`} players in the Top ${n} · `)}
        Players: how many are expected to finish on that many match points; Cumulative: on that many or more. Each cell: of the players who finish on that total, the share inside the line. Cut falls on: the match points the line’s final place (8th for a Top 8) most often finishes on, and how often. From {forecast.runs.toLocaleString('en-US')} simulated finishes of the remaining Swiss rounds: real pairings where they exist, coin-flip matches, and draws at the rate tables like these have drawn in past events.
      </p>
    </Card>
  )
}
