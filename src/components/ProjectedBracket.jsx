import { Link } from 'react-router-dom'
import { InkIcons } from './InkIcons'
import { QUARTERFINAL_HALVES } from '../lib/bracket'

// A Top 8 not yet paired, projected from the live standings: the top 8
// players who haven't dropped, in QUARTERFINAL_HALVES' seeding.
export function ProjectedBracket({ rows, inksOf, hrefOf, note }) {
  const seeds = rows.filter((e) => e.user_event_status.registration_status !== 'DROPPED').slice(0, 8)
  if (seeds.length < 8) return <p className="text-sm text-gray-500">The bracket shows once there are standings.</p>
  const seat = (n) => {
    const e = seeds[n - 1]
    return (
      <div className="flex items-center gap-3 px-3 py-2">
        <span className="w-5 font-mono text-gray-500">{n}</span>
        <Link to={hrefOf(e.player.id)} className="flex-1 font-medium text-gray-900 hover:text-forge-ink hover:underline">{e.user_event_status.best_identifier}</Link>
        <InkIcons colors={inksOf(e.player.id)} size={16} />
        <span className="font-mono text-gray-700">{e.match_record}</span>
      </div>
    )
  }
  return (
    <div>
      <p className="text-sm text-gray-500 mb-4">Projected from the live standings: the Top 8 isn&apos;t paired yet. Quarterfinals pair seeds 1v8, 4v5, 2v7, 3v6, and each half&apos;s winners meet in a semifinal. {note}</p>
      <div className="grid gap-6 md:grid-cols-2">
        {QUARTERFINAL_HALVES.map((half, i) => (
          <div key={i} className="space-y-3">
            <div className="text-xs uppercase tracking-wide text-gray-500">Semifinal {i + 1}</div>
            {half.map(([a, b]) => (
              <div key={a} className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100 text-sm">{seat(a)}{seat(b)}</div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
