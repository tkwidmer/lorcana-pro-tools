import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { FavoriteStar, TeamBadge, QualBadges, DqBadge } from '../PlayerTags'
import { InkIcons } from '../InkIcons'
import { InkToggles } from '../InkToggles'
import { Input } from '../ui/Field'
import { LiveRoundNote } from './LiveRoundNote'
import { TIEBREAKER_ABBR, formatTiebreakers } from '../../lib/tournamentStandings'

const SCOUTED_INKS = 'rounded-full border border-dashed border-gray-400 px-1 py-0.5'

// Tournament Lookup's table of standings rows (or registered players): a
// favorite star and team mark, rank, the player with their badges and deck
// inks, record and points. A row opens the player through `onSelect` (rows
// are inert without it). The Standings tab adds the tiebreakers column
// (`tiebreakers`, the event's order), the cut line under rank `cutSize`, the
// archive trophy (`hasPedigree`) and, given Play Hub's own inks
// (`rawInksById`), a dashed ring around scouted ones.
export function PlayersTable({ entries, favorites, team, toggleFavorite, onSelect, inksById, eventId, tiebreakers, cutSize, hasPedigree, rawInksById, stickyHead = false }) {
  const columns = tiebreakers ? 6 : 5
  return (
    <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[480px]">
      <thead className={`bg-gray-50 text-xs uppercase tracking-wide text-gray-500${stickyHead ? ' sticky top-0' : ''}`}>
        <tr>
          <th className="text-center px-2 py-2 w-8 sm:w-16"></th>
          <th className="text-left px-4 py-2 w-12"><span className="max-sm:hidden">Rank</span><span className="sm:hidden">#</span></th>
          <th className="text-left px-4 py-2">Player</th>
          <th className="text-right px-4 py-2">Record</th>
          <th className="text-right px-4 py-2">Pts</th>
          {tiebreakers && (
            <th className="text-right px-4 py-2 whitespace-nowrap">{formatTiebreakers({}, tiebreakers).ordered.map((t) => TIEBREAKER_ABBR[t.key] ?? t.label).join(' / ')}</th>
          )}
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const id = String(entry.player.id)
          const dropped = entry.user_event_status.registration_status === 'DROPPED'
          const isFavorite = Boolean(favorites[id])
          const onTeam = Boolean(team[id])
          return (
            <Fragment key={entry.id}>
              <tr
                onClick={onSelect && (() => onSelect(entry))}
                className={`border-t border-gray-100 transition-colors${onSelect ? ' hover:bg-gray-50 cursor-pointer' : ''}${dropped ? ' opacity-50' : ''}${isFavorite || onTeam ? ' bg-yellow-50' : ''}`}
              >
                <td className="px-2 py-2.5">
                  <div className="flex items-center justify-center gap-1">
                    <FavoriteStar
                      active={isFavorite}
                      onToggle={() => toggleFavorite(entry.player.id, entry.user_event_status.best_identifier)}
                    />
                    {onTeam && <TeamBadge />}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-gray-500 font-medium">{entry.rank ?? '—'}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 max-sm:max-w-40 wrap-anywhere">
                    {hasPedigree?.(entry.player.id) && (
                      <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>
                    )}
                    <Link
                      to={`/results/players/${entry.player.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-gray-900 hover:underline"
                    >
                      {entry.user_event_status.best_identifier}
                    </Link>
                    <QualBadges playerId={entry.player.id} eventId={eventId} />
                    <DqBadge playerId={entry.player.id} eventId={eventId} />
                    <InkIcons colors={inksById?.get(id)} size={16} className={rawInksById && !rawInksById.has(id) ? SCOUTED_INKS : ''} />
                    {dropped && (
                      <span className="text-xs text-gray-400 font-normal">dropped</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400">{entry.player.best_identifier}</div>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-900 whitespace-nowrap">{entry.match_record}</td>
                <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{entry.match_points}</td>
                {tiebreakers && (
                  <td className="px-4 py-2.5 text-right font-mono text-gray-500 whitespace-nowrap">{formatTiebreakers(entry, tiebreakers).ordered.map((t) => t.value).join(' / ')}</td>
                )}
              </tr>
              {cutSize && entry.rank === cutSize && (
                <tr className="bg-forge-soft">
                  <td colSpan={columns} className="px-4 py-1 text-xs text-forge-ink font-semibold">
                    — Top {cutSize} cut line —
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

// A flat list for the Roster, Favorites and Teams tabs: the table, or
// `emptyMessage` when there is nobody to list.
export function RosterTable({ emptyMessage, ...table }) {
  if (table.entries.length === 0) {
    return <p className="text-sm text-gray-500 py-8 text-center px-4">{emptyMessage}</p>
  }
  return (
    <div className="overflow-x-auto">
      <PlayersTable {...table} />
    </div>
  )
}

function NameSearch({ value, onChange, className }) {
  return <Input type="text" placeholder="Search by name…" value={value} onChange={(e) => onChange(e.target.value)} className={className} />
}

// The Standings tab: the name search, the ink filter (given `onInksChange`,
// for events with deck inks), the live-round note and the table, whose props
// are `table`.
export function StandingsPanel({ search, onSearchChange, inks, onInksChange, liveRound, table }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <NameSearch value={search} onChange={onSearchChange} className="flex-1 min-w-48" />
        {onInksChange && <InkToggles inks={inks} onChange={onInksChange} />}
      </div>
      <LiveRoundNote liveRound={liveRound} />

      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="max-h-[32rem] overflow-y-auto overflow-x-auto">
          <PlayersTable {...table} stickyHead />
        </div>
      </div>
    </div>
  )
}

// The Roster tab, before the event has standings: `note` says why, then the
// name search and the registered players (`table`, RosterTable's props).
export function RosterPanel({ note, search, onSearchChange, table }) {
  return (
    <div className="space-y-3">
      <div className="text-sm text-gray-700 border border-gray-200 bg-gray-50 rounded-lg p-4">{note}</div>
      <NameSearch value={search} onChange={onSearchChange} className="w-full" />
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <div className="max-h-[32rem] overflow-y-auto">
          <RosterTable {...table} emptyMessage="No registered players found." />
        </div>
      </div>
    </div>
  )
}
