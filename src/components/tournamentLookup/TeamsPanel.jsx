import { Link } from 'react-router-dom'
import { TeamLogo } from '../TeamLogo'
import { ShareDownloadLink } from '../ShareDownloadLink'
import { RosterTable } from './PlayersTable'
import { renderTeamsShareImage } from '../../lib/tournamentLookupShareImage'
import { shareFilename } from '../../lib/tournamentShareParts'
import { teamLiveSummary, topTeamsByBestPlacement } from '../../lib/teams'

function TeamName({ team }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium text-gray-900">
      <TeamLogo name={team.name} logoUrl={team.logoUrl} size="h-6 w-6" className="text-xs" />
      {team.name}
    </span>
  )
}

function SummaryTile({ value, label }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-3 text-center">
      <div className="font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  )
}

// Every directory team with a member in the event (`teamRows`, from
// teamsAtEvent()), ranked, with the share image of the top ones.
function TeamList({ teamRows, structure, onPickTeam }) {
  const topCut = structure?.topCutSize
  const top = topTeamsByBestPlacement(teamRows)
  return (
    <>
      <p className="text-sm text-gray-500">
        Every <Link to="/teams" className="text-forge-ink hover:underline">Team Tracker</Link> team with a member in this event,
        by combined match points. Tap a team to see its players.
      </p>
      {teamRows.length === 0 ? (
        <p className="text-sm text-gray-500 py-10 text-center px-4 border border-dashed border-gray-300 rounded-lg bg-white">
          No directory team has a member in this event.
        </p>
      ) : (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="text-left px-4 py-2 w-12">#</th>
                <th className="text-left px-4 py-2">Team</th>
                <th className="text-right px-4 py-2">Members</th>
                <th className="text-right px-4 py-2">Record</th>
                <th className="text-right px-4 py-2">Pts</th>
                <th className="text-right px-4 py-2">Best</th>
                {topCut && <th className="text-right px-4 py-2">In top {topCut}</th>}
              </tr>
            </thead>
            <tbody>
              {teamRows.map((row, i) => (
                <tr
                  key={row.slug}
                  onClick={() => onPickTeam(row.slug)}
                  className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-2.5 text-gray-500 font-medium">{i + 1}</td>
                  <td className="px-4 py-2.5"><TeamName team={row} /></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {row.inEvent}<span className="text-gray-400"> / {row.rosterSize}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-gray-900">
                    {row.summary.wins}-{row.summary.losses}-{row.summary.draws}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{row.points}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">
                    {row.summary.bestRank === null ? '—' : `#${row.summary.bestRank}`}
                  </td>
                  {topCut && <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.summary.inCut}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {top.length > 0 && (
        <ShareDownloadLink
          render={(video) => renderTeamsShareImage({ rows: top, structure, video })}
          filename={shareFilename(structure, 'teams')}
        />
      )}
    </>
  )
}

// One team at the event: its combined record, rank spread and members.
// `table` is the rest of RosterTable's props.
function TeamAtEvent({ team, entries, structure, onPickTeam, table }) {
  const topCut = structure?.topCutSize
  const summary = teamLiveSummary(entries, topCut)
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => onPickTeam(null)} className="text-sm font-medium text-forge-ink hover:underline">
          ← All teams
        </button>
        <TeamName team={team} />
        <Link to={`/teams/${team.slug}`} className="text-sm text-forge-ink hover:underline">Team page →</Link>
        <span className="ml-auto text-sm text-gray-500">
          {entries.length} of {team.members.length} members in this event
        </span>
      </div>
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SummaryTile value={`${summary.wins}-${summary.losses}-${summary.draws}`} label="Combined W-L-D" />
          <SummaryTile value={summary.bestRank === null ? '—' : `#${summary.bestRank}–#${summary.worstRank}`} label="Rank spread" />
          <SummaryTile value={entries.length} label="Members playing" />
          {topCut && <SummaryTile value={`${summary.inCut} / ${entries.length}`} label={`In top ${topCut}`} />}
        </div>
      )}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <RosterTable {...table} entries={entries} emptyMessage="None of this team's current members are in this event." />
      </div>
    </>
  )
}

// Tournament Lookup's Teams tab: the ranked team list, or the team picked
// from it (`selectedTeam`, with its `teamEntries` in the event).
export function TeamsPanel({ teamRows, selectedTeam, teamEntries, structure, onPickTeam, table }) {
  return (
    <div className="space-y-3">
      {selectedTeam
        ? <TeamAtEvent team={selectedTeam} entries={teamEntries} structure={structure} onPickTeam={onPickTeam} table={table} />
        : <TeamList teamRows={teamRows} structure={structure} onPickTeam={onPickTeam} />}
    </div>
  )
}
