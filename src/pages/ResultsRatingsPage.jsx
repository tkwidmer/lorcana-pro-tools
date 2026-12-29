import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchRatings, searchRatings, SHOW_DISQUALIFICATIONS } from '../lib/tournamentHistoryApi'
import { formatEventDate, formatRating, formatRecord, ratingDelta } from '../lib/resultsArchive'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Field'
import { ArchiveFootnote, ArchiveLoading } from '../components/ResultsArchive'

function deltaClass(delta) {
  if (delta == null || Math.round(delta) === 0) return 'text-gray-500'
  return delta > 0 ? 'text-green-700' : 'text-red-700'
}

const TOP_N = 100
const SEARCH_MIN_CHARS = 3 // matches the server's

export function ResultsRatingsPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)

  useEffect(() => {
    fetchRatings().then(setData).catch((e) => setError(e.message))
  }, [])

  const needle = query.trim()
  const searching = needle.length >= SEARCH_MIN_CHARS

  useEffect(() => {
    if (!searching) return
    let stale = false
    const timer = setTimeout(() => {
      searchRatings(needle)
        .then((r) => !stale && setResults({ needle, players: r.players }))
        .catch((e) => !stale && setError(e.message))
    }, 250)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [needle, searching])

  // A searched player's rank comes from the leaderboard; provisional ones have none.
  const rankById = new Map((data?.players ?? []).map((p) => [p.playerId, p.rank]))
  const searchDone = searching && results?.needle === needle
  const shown = !data
    ? []
    : searching
      ? (searchDone ? results.players : []).map((p) => ({ ...p, rank: rankById.get(p.playerId) ?? null }))
      : data.players.slice(0, TOP_N)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Player Ratings"
        description="The strongest players in the Tournament History archive, by Glicko rating."
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
        <Link to="/results" className="hover:underline">← All results</Link>
        <Link to="/results/qualifications" className="hover:underline">Qualified players</Link>
        {SHOW_DISQUALIFICATIONS && <Link to="/results/disqualifications" className="hover:underline">Disqualified players</Link>}
      </div>

      <p className="text-sm text-gray-500 my-6 max-w-3xl">
        Glicko rating over imported majors and side events; a player is ranked once their rating deviation is 80 or
        under, which takes at least 25 matches or so.
      </p>

      <Card className="p-4">
        {error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : data === null ? (
          <ArchiveLoading />
        ) : data.players.length === 0 ? (
          <p className="text-sm text-gray-500">No ranked players yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search every rated player"
              aria-label="Search players"
              className="mb-4 max-w-sm"
            />
            {searching && !searchDone && <ArchiveLoading />}
            {searchDone && shown.length === 0 && <p className="text-sm text-gray-500">No rated player matches “{needle}”.</p>}
            {searchDone && shown.length === 50 && <p className="text-xs text-gray-500 mb-2">Showing the 50 highest rated matches; type more of the name to narrow it.</p>}
            <table className="w-full text-sm max-sm:[&_:is(th,td)]:pr-2">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-4 text-right">#</th>
                  <th className="py-2 pr-4">Player</th>
                  <th className="py-2 pr-4 text-right">Rating</th>
                  <th className="py-2 pr-4 text-right max-sm:hidden">Matches</th>
                  <th className="py-2 pr-4">Record</th>
                  <th className="py-2 pr-4 max-sm:hidden">Last event</th>
                  <th className="py-2 text-right">Change</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.playerId} className="border-b border-gray-100">
                    <td className="py-2 pr-4 text-right tabular-nums text-gray-500" title={p.rank == null ? 'Provisional: rating deviation above 80' : undefined}>
                      {p.rank ?? '–'}
                    </td>
                    <td className="py-2 pr-4 wrap-anywhere">
                      <Link to={`/results/players/${p.playerId}`} className="font-medium text-gray-900 hover:underline">
                        {p.playerName ?? p.playerId}
                      </Link>
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums whitespace-nowrap font-medium text-gray-900">{formatRating(p)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums max-sm:hidden">{p.matches}</td>
                    <td className="py-2 pr-4 tabular-nums whitespace-nowrap">{formatRecord(p)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap text-gray-500 max-sm:hidden">{formatEventDate(p.lastEventDate)}</td>
                    <td className={`py-2 text-right tabular-nums ${deltaClass(p.delta)}`}>{ratingDelta(p.delta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {data?.updatedAt && (
        <p className="text-xs text-gray-400 mt-3">
          Updated {formatEventDate(data.updatedAt.slice(0, 10))}. Unreported matches are left out, not counted as losses.
        </p>
      )}
      <ArchiveFootnote />
    </div>
  )
}
