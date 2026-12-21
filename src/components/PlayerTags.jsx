import { WORLDS_2026_PLAYER_IDS, WORLDS_EVENT_ID } from '../lib/worldsHub'
import { useDisqualifiedPlayers } from '../hooks/useDisqualifiedPlayers'

// The favorite toggle and the team-member mark, used by TournamentLookupPage
// (Standings/Matches/Roster/Favorites/Team tabs) and EliminationBracket —
// pulled out to a standalone file so both can import it without a
// page <-> component circular import. Favorites are the caster's own
// (localStorage); team membership comes from the Team Tracker directory
// (the team picked on the Team tab), so the badge is display-only.

export function FavoriteStar({ active, onToggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggle() }}
      title={active ? 'Unfavorite' : 'Favorite'}
      className={`text-lg leading-none transition-colors ${active ? 'text-yellow-500 hover:text-yellow-600' : 'text-gray-300 hover:text-gray-400'} ${className}`}
    >
      {active ? '★' : '☆'}
    </button>
  )
}

export function TeamBadge({ className = '' }) {
  return (
    <span
      title="Team member"
      className={`w-5 h-5 rounded-sm text-xs font-bold leading-none flex items-center justify-center bg-gray-900 text-white ${className}`}
    >
      T
    </span>
  )
}

// A player an admin marked disqualified in the archive. The fact only: no
// reason is recorded. With `eventId` (standings) it shows only for a
// disqualification at that event; without (pairings) for one at any event.
export function DqBadge({ playerId, eventId, className = '' }) {
  const events = useDisqualifiedPlayers()?.get(String(playerId))
  if (!events || (eventId && !events.includes(String(eventId)))) return null
  return (
    <span
      title={eventId ? 'Disqualified from this event' : 'Disqualified from an event (see their results page)'}
      className={`shrink-0 rounded-sm bg-red-50 px-1 text-xs font-bold uppercase leading-4 tracking-wide text-red-700 ${className}`}
    >
      DQ
    </span>
  )
}

// A Worlds 2026 player, wherever they show up; left off at Worlds itself, where everyone is one.
export function WorldsBadge({ playerId, eventId, className = '' }) {
  if (!WORLDS_2026_PLAYER_IDS.has(String(playerId)) || String(eventId) === WORLDS_EVENT_ID) return null
  return (
    <span title="Played Worlds 2026" className={`shrink-0 rounded-sm bg-forge px-1 text-xs font-bold uppercase leading-4 tracking-wide text-on-forge ${className}`}>
      Worlds 26
    </span>
  )
}
