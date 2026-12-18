import { Link } from 'react-router-dom'
import { InkIcons } from './InkIcons'
import { QUARTERFINAL_HALVES } from '../lib/bracket'

// A Top 8 not yet paired, projected from the live standings: the top 8
// players who haven't dropped, in QUARTERFINAL_HALVES' seeding, drawn in
// EliminationBracket's columns with the later rounds still to be decided.
export function ProjectedBracket({ rows, inksOf, hrefOf, note }) {
  const seeds = rows.filter((e) => e.user_event_status.registration_status !== 'DROPPED').slice(0, 8)
  if (seeds.length < 8) return <p className="text-sm text-gray-500">The bracket shows once there are standings.</p>
  const seat = (n) => {
    const e = seeds[n - 1]
    return (
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        <span className="w-4 font-mono text-gray-400">{n}</span>
        <Link to={hrefOf(e.player.id)} className="flex-1 truncate font-medium text-gray-900 hover:text-forge-ink hover:underline">{e.user_event_status.best_identifier}</Link>
        <InkIcons colors={inksOf(e.player.id)} size={14} />
        <span className="font-mono text-gray-500">{e.match_record}</span>
      </div>
    )
  }
  const pending = (label) => <div className="px-2.5 py-1.5 text-gray-400">{label}</div>
  const quarterfinals = QUARTERFINAL_HALVES.flat()
  const columns = [
    ['Quarterfinals', quarterfinals.map(([a, b]) => [seat(a), seat(b)])],
    ['Semifinals', QUARTERFINAL_HALVES.map((half) => half.map(([a, b]) => pending(`Winner of ${a} v ${b}`)))],
    ['Final', [[pending('Winner of semifinal 1'), pending('Winner of semifinal 2')]]],
  ]
  return (
    <div>
      <p className="text-sm text-gray-500 mb-2">Projected from the live standings: the Top 8 isn&apos;t paired yet. Quarterfinals pair seeds 1v8, 4v5, 2v7, 3v6, and each half&apos;s winners meet in a semifinal. {note}</p>
      <div className="overflow-x-auto pb-2">
        <div className="flex gap-8 min-w-max px-1 py-2">
          {columns.map(([label, matches], roundIndex) => (
            <div key={label} className="flex flex-col w-64 shrink-0">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 text-center">{label}</p>
              <div className="flex-1 flex flex-col justify-around gap-4">
                {matches.map(([top, bottom], i) => (
                  // flexGrow doubles each round, as in EliminationBracket.
                  <div key={i} style={{ flexGrow: 2 ** roundIndex }} className="flex items-center">
                    <div className="w-full border border-gray-200 rounded-lg bg-white text-xs divide-y divide-gray-100 overflow-hidden">{top}{bottom}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
