import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchRatingsBefore } from '../../lib/tournamentHistoryApi'
import { fieldStrength } from '../../lib/tournamentLookup'
import { WORLDS_2026_PLAYER_IDS, WORLDS_EVENT_ID } from '../../lib/worldsHub'
import { useQualifications } from '../../hooks/useQualifications'

// The field's strength, from the Tournament History archive: the average
// rating going into the event of the players who have one, and how many have
// played a championship or a Worlds. `entries` are standings or roster rows;
// nothing shows until both archive reads are in (and nothing if one fails).
export function FieldStrength({ entries, eventId, eventDate }) {
  const ids = useMemo(() => entries.map((e) => String(e.player.id)).sort().join(','), [entries])
  const played = useQualifications()?.playedByPlayer
  const [rated, setRated] = useState(null)
  useEffect(() => {
    if (!ids || !eventDate) return
    let live = true
    fetchRatingsBefore(ids.split(','), eventDate)
      .then((ratings) => { if (live) setRated({ ids, ratings }) })
      .catch((err) => console.error('Failed to load field ratings:', err))
    return () => { live = false }
  }, [ids, eventDate])

  if (!ids || !played || rated?.ids !== ids) return null
  const atWorlds = String(eventId) === WORLDS_EVENT_ID
  const s = fieldStrength(ids.split(','), rated.ratings, played, WORLDS_2026_PLAYER_IDS, eventId)
  const of = (n) => <><strong className="text-gray-900">{n}</strong>/{s.players}</>
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 mb-6 p-3 bg-gray-50 rounded-lg border border-gray-200">
      <span className="font-display uppercase tracking-wide text-gray-900">Field strength</span>
      <span title="The average archive rating, going into this event, of the players who have one">
        {s.averageRating === null ? 'No rated players' : (
          <>
            <strong className="text-gray-900">{Math.round(s.averageRating).toLocaleString('en-US')}</strong> average{' '}
            <Link to="/results/ratings" className="text-forge-ink hover:underline">rating</Link>
          </>
        )}
        <span className="text-gray-400"> · {s.rated}/{s.players} players in the archive</span>
      </span>
      <span>{of(s.championships)} have played a championship</span>
      {!atWorlds && <span>{of(s.worlds)} have played Worlds</span>}
    </div>
  )
}
