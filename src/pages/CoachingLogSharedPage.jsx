import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { sortSessions, filterSessions } from '../lib/coachingLog'
import { loadSharedSessions } from '../lib/coachingLogStore'
import { PageHeader } from '../components/ui/PageHeader'
import { SessionList } from '../components/coachingLog/SessionList'
import { SessionView } from '../components/coachingLog/SessionView'

// A coach's read-only view of someone's Coaching Log, from the share link
// (/coaching-log/shared/:token). No sign-in: get_shared_coaching_log()
// returns the owner's sessions for a live token and null once they stop
// sharing.
export function CoachingLogSharedPage() {
  const { token } = useParams()
  const [sessions, setSessions] = useState(undefined)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    loadSharedSessions(token).then(rows => setSessions(rows && sortSessions(rows))).catch(err => setError(err.message))
  }, [token])

  const shown = useMemo(() => filterSessions(sessions ?? [], query), [sessions, query])
  const selected = shown.find(s => s.id === selectedId) ?? shown[0]

  return (
    <div className="w-full px-6 py-8">
      <PageHeader title="Coaching Log" description="A player's notes, key takeaways and action items from their coaching sessions." />
      {error && <p className="text-red-700">{error}</p>}
      {sessions === null && <p className="text-gray-600">This link isn't shared anymore. Ask the player for a new one.</p>}
      {sessions && (
        <div className="grid grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)] gap-5 items-start">
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <SessionList
              sessions={shown}
              selectedId={selected?.id}
              onSelect={setSelectedId}
              query={query}
              onQuery={setQuery}
              empty={sessions.length === 0 ? 'No sessions logged yet.' : 'No session matches that search.'}
            />
          </div>
          {selected && <SessionView session={selected} />}
        </div>
      )}
    </div>
  )
}
