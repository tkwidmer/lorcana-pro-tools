import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQualifications } from '../hooks/useQualifications'
import { qualificationGroups, ordinal } from '../lib/resultsArchive'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { ArchiveFootnote, ArchiveLoading } from '../components/ResultsArchive'

// Who has earned an invite to Worlds or a region's championship at this
// season's DLCs and CCQs, by what the invite is for.
export function ResultsQualificationsPage() {
  const data = useQualifications()
  const groups = useMemo(() => (data ? qualificationGroups(data.list) : null), [data])

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Qualified Players"
        description="Invites to Worlds and each region's championship earned at this season's Disney Lorcana Challenges and Challenge Championship Qualifiers."
      />
      <Link to="/results" className="text-sm text-gray-500 hover:underline">← All results</Link>

      <p className="text-sm text-gray-500 my-6 max-w-3xl">
        Worked out from the final standings of every qualifier in the archive, and updated as events are imported.
        North America and Europe: everyone level on points with 32nd place in a DLC's Main Event 1, the top 8 of its
        Main Event 2 and each CCQ's winner. Asia: the top 16 of a DLC and each CCQ's winner. Oceania: the top 8 of a
        CCQ. A Main Event 1 or Asian DLC winner is invited to Worlds. An invite is for the region the event was held
        in. Invites that pass down are not tracked, and events that are not on Play Hub are listed only where their
        result was announced, so this is not an official list.
      </p>

      {!groups ? (
        <ArchiveLoading />
      ) : (
        <>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm mb-6">
            {groups.map((g) => (
              <a key={g.key} href={`#${g.key}`} className="hover:underline">{g.year} {g.title} ({g.players.length})</a>
            ))}
          </nav>
          <div className="grid gap-6 xl:grid-cols-2 items-start">
            {groups.map((g) => (
              <section key={g.key} id={g.key}><Card className="p-4">
                <h2 className="font-display uppercase tracking-wide text-lg mb-3">
                  {g.year} {g.title} <span className="text-gray-500">· {g.players.length}</span>
                </h2>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                      <th className="py-2 pr-4">Player</th>
                      <th className="py-2">Earned at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.players.map((p) => (
                      <tr key={p.playerId ?? p.playerName} className="border-b border-gray-100 align-top">
                        <td className="py-2 pr-4 font-semibold">
                          {p.playerId ? <Link to={`/results/players/${p.playerId}`} className="hover:underline">{p.playerName}</Link> : p.playerName}
                        </td>
                        <td className="py-2">
                          {p.earned.map((e, i) => (
                            <span key={e.event}>
                              {i > 0 && ', '}
                              {e.eventId ? <Link to={`/results/events/${e.eventId}`} className="hover:underline">{e.event}</Link> : e.event} ({ordinal(e.rank)})
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card></section>
            ))}
          </div>
        </>
      )}
      <ArchiveFootnote />
    </div>
  )
}
