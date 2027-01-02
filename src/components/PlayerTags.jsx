import { useState } from 'react'
import { Link } from 'react-router-dom'
import { WORLDS_2026_PLAYER_IDS, WORLDS_EVENT_ID } from '../lib/worldsHub'
import { useDisqualifiedPlayers } from '../hooks/useDisqualifiedPlayers'
import { useQualifications } from '../hooks/useQualifications'
import { championshipBadges, championshipRegion } from '../lib/resultsArchive'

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
// reason is recorded. Disqualified from `eventId` itself: a red "DQ". From
// another event only (or with no `eventId`): an amber warning icon whose note
// opens on hover, and on a tap for phones, and points to their player page.
export function DqBadge({ playerId, eventId, className = '' }) {
  const events = useDisqualifiedPlayers()?.get(String(playerId))
  const [at, setAt] = useState(null) // the note's viewport position while it shows
  const [pinned, setPinned] = useState(false) // opened by a tap: stays until focus leaves
  if (!events) return null
  if (eventId && events.includes(String(eventId))) {
    return (
      <span
        title="Disqualified from this event"
        className={`shrink-0 rounded-sm bg-red-50 px-1 text-xs font-bold uppercase leading-4 tracking-wide text-red-700 ${className}`}
      >
        DQ
      </span>
    )
  }
  // Fixed, not absolute: the bracket and the scrolling tables clip their overflow.
  const show = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt({ top: r.bottom, left: Math.max(8, Math.min(r.left, window.innerWidth - 264)) })
  }
  const hide = () => { setAt(null); setPinned(false) }
  return (
    <span
      tabIndex={-1}
      className={`inline-flex shrink-0 ${className}`}
      onMouseEnter={show}
      onMouseLeave={() => { if (!pinned) setAt(null) }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) hide() }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Previously disqualified"
        aria-expanded={Boolean(at)}
        onClick={(e) => { if (pinned) hide(); else { show(e); setPinned(true) } }}
        className="leading-none text-amber-600 hover:text-amber-700"
      >
        ⚠
      </button>
      {at && (
        <span
          role="note"
          style={at}
          className="fixed z-50 w-64 rounded border border-gray-200 bg-white p-2 text-left font-sans text-xs font-normal normal-case tracking-normal whitespace-normal text-gray-700 shadow-lg"
        >
          This player has previously been disqualified from an event.{' '}
          <Link to={`/results/players/${playerId}`} className="text-forge-ink hover:underline">See their player page</Link> to learn more.
        </span>
      )}
    </span>
  )
}

// A player's invites and championships, wherever they show up: one gold Worlds
// badge listing the years ("Worlds 26, 27": played Worlds 2026, invited to
// Worlds 2027) and one dark badge per region's championship ("EU 26, 27":
// played the 2026 European Championship, invited to 2027's). Worlds 26 is left
// off at Worlds 2026 itself, and a championship at its own event, where
// everyone has one.
const TAG = 'shrink-0 rounded-sm px-1 text-xs font-bold uppercase leading-4 tracking-wide'
export function QualBadges({ playerId, eventId, className = '' }) {
  const data = useQualifications()
  const invites = data?.byPlayer.get(String(playerId)) ?? []
  const played26 = WORLDS_2026_PLAYER_IDS.has(String(playerId))
  const worlds = [...new Set([
    ...(played26 && String(eventId) !== WORLDS_EVENT_ID ? [2026] : []),
    ...invites.filter((q) => q.worlds).map((q) => q.year),
  ])].sort()
  const worldsTitle = worlds.map((y) => (y === 2026 && played26 ? 'Played Worlds 2026' : `Qualified for Worlds ${y}`)).join(' · ')
  const championships = championshipBadges(data?.playedByPlayer.get(String(playerId)) ?? [], invites, eventId)
  return (
    <>
      {worlds.length > 0 && (
        <span title={worldsTitle} className={`${TAG} bg-forge text-on-forge ${className}`}>
          Worlds {worlds.map((y) => y % 100).join(', ')}
        </span>
      )}
      {championships.map(({ region, years }) => {
        const { code, championship } = championshipRegion(region)
        const title = years.map((y) => `${y.played ? 'Played' : 'Qualified for'} the ${y.year} ${championship}`).join(' · ')
        return (
          <span key={region} title={title} className={`${TAG} bg-gray-900 text-white ${className}`}>
            {code} {years.map((y) => y.year % 100).join(', ')}
          </span>
        )
      })}
    </>
  )
}
