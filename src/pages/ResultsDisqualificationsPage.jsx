import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchDisqualifiedPlayers } from '../lib/tournamentHistoryApi'
import { formatEventDate } from '../lib/resultsArchive'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { ArchiveFootnote, ArchiveLoading } from '../components/ResultsArchive'

// Every disqualification marked in the archive, newest event first.
export function ResultsDisqualificationsPage() {
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchDisqualifiedPlayers().then((r) => setList(r.list)).catch((err) => setError(err.message))
  }, [])

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Disqualified Players"
        description="Players disqualified from an event in the Tournament History archive."
      />
      <Link to="/results" className="text-sm text-gray-500 hover:underline">← All results</Link>

      <Card className="p-4 mt-6">
        {error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : !list ? (
          <ArchiveLoading />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-4">Player</th>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2">Date</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={`${d.playerId}-${d.eventId}`} className="border-b border-gray-100">
                  <td className="py-2 pr-4 font-semibold">
                    <Link to={`/results/players/${d.playerId}`} className="hover:underline">{d.playerName}</Link>
                  </td>
                  <td className="py-2 pr-4">
                    <Link to={`/results/events/${d.eventId}`} className="hover:underline">{d.eventName}</Link>
                  </td>
                  <td className="py-2 text-gray-500 whitespace-nowrap">{formatEventDate(d.eventDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <ArchiveFootnote />
    </div>
  )
}
