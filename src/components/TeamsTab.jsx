import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { InkIcons } from './InkIcons'
import { TeamName } from './TeamLogo'
import { ShareDownloadLink } from './ShareDownloadLink'
import { renderTeamsShareImage, shareFilename } from '../lib/tournamentLookupShareImage'
import { fetchTeams } from '../lib/tournamentHistoryApi'
import { activeTeams, teamsAtEvent, topTeamsByBestPlacement } from '../lib/teams'
import { STACK_TABLE, STACK_ROW } from './ui/stackedTable'

// The share image of an event's top teams by best placement, under a team
// ranking (`rows` from teamsAtEvent()); nothing while no team has a ranked player.
export function TeamsShareLink({ rows, structure }) {
  const top = topTeamsByBestPlacement(rows)
  if (!top.length) return null
  return <ShareDownloadLink render={(video) => renderTeamsShareImage({ rows: top, structure, video })} filename={shareFilename(structure, 'teams')} />
}

// Team Tracker teams with a player in an event (the Worlds and DLC hubs),
// ranked like Tournament Lookup's Teams tab (teamsAtEvent(): combined match
// points); a team opens to its players with their deck inks (one column per
// `deckColumns` entry), each linking to `playerHref`. `where` finishes
// "a player ..." ("at Worlds"); `topCut` adds the In top N column.
export function TeamsTab({ standings, structure, topCut, where, playerHref, deckColumns }) {
  const [teams, setTeams] = useState(null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null)
  useEffect(() => {
    fetchTeams().then((data) => setTeams(activeTeams(data.teams))).catch((e) => setError(e.message))
  }, [])
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!teams) return <p className="text-sm text-gray-500">Loading teams…</p>
  const rows = teamsAtEvent(teams, standings, topCut)
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        Every <Link to="/teams" className="text-forge-ink hover:underline">Team Tracker</Link> team with a player {where},
        by combined match points. Tap a team to see its players.
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-10 text-center border border-dashed border-gray-300 rounded-lg bg-white">No Team Tracker team has a player {where}.</p>
      ) : (
        <div className="border border-gray-200 rounded-lg overflow-x-auto bg-white">
          <table className={`w-full text-sm ${STACK_TABLE}`}>
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2 w-12">#</th>
                <th className="text-left px-4 py-2">Team</th>
                <th className="text-right px-4 py-2">Players</th>
                <th className="text-right px-4 py-2">Record</th>
                <th className="text-right px-4 py-2">Pts</th>
                <th className="text-right px-4 py-2">Best</th>
                {topCut && <th className="text-right px-4 py-2">In top {topCut}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <Fragment key={row.slug}>
                  <tr onClick={() => setOpen(open === row.slug ? null : row.slug)} className={`border-t border-gray-100 hover:bg-gray-50 cursor-pointer max-sm:px-3 ${STACK_ROW}`}>
                    <td className="px-4 py-2.5 text-gray-500 font-medium">{i + 1}</td>
                    <td className="px-4 py-2.5 max-sm:basis-[calc(100%-2.5rem)]">
                      <TeamName team={row} />
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{row.inEvent}<span className="text-gray-400"> / {row.rosterSize}</span><span className="sm:hidden text-gray-500"> players</span></td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900">{row.summary.wins}-{row.summary.losses}-{row.summary.draws}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{row.points}<span className="sm:hidden font-sans font-normal text-gray-500"> pts</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-700"><span className="sm:hidden text-gray-500">Best </span>{row.summary.bestRank === null ? '—' : `#${row.summary.bestRank}`}</td>
                    {topCut && <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.summary.inCut}<span className="sm:hidden text-gray-500"> in top {topCut}</span></td>}
                  </tr>
                  {open === row.slug && (
                    <tr className="bg-gray-50 max-sm:block">
                      <td colSpan={topCut ? 7 : 6} className="px-4 py-3 max-sm:block max-sm:px-2">
                        <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
                          <thead className="text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                              <th className="text-left px-2 py-1">#</th>
                              <th className="text-left px-2 py-1">Player</th>
                              <th className="text-right px-2 py-1">Record</th>
                              {deckColumns.map((c) => <th key={c.key} className="text-left px-2 py-1">{c.label}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {[...row.entries].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)).map((e) => (
                              <tr key={e.player.id} className="border-t border-gray-200">
                                <td className="px-2 py-1.5 font-mono text-gray-700">{e.rank ?? '—'}</td>
                                <td className="px-2 py-1.5">
                                  <Link to={playerHref(e)} className="font-medium text-gray-900 hover:text-forge-ink hover:underline">{e.user_event_status.best_identifier}</Link>
                                  {e.user_event_status.registration_status === 'DROPPED' && <span className="ml-2 text-xs text-gray-400">dropped</span>}
                                </td>
                                <td className="px-2 py-1.5 text-right font-mono text-gray-900">{e.match_record}</td>
                                {deckColumns.map((c) => (
                                  <td key={c.key} className="px-2 py-1.5"><InkIcons colors={c.inksOf(String(e.player.id))} size={16} /></td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <TeamsShareLink rows={rows} structure={structure} />
    </div>
  )
}
