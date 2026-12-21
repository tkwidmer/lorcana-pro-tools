// One event's pairings, round by round (latest expanded), with search, a
// reported/unreported filter, the favorites/team filter, pedigree and rivalry badges and a caster notes link
// per match. Used by Tournament Lookup and the Worlds Hub; the favorites and
// team filter shows only with `toggleFavorite` (Worlds has neither), its Team
// option only with a `team` (the DLC Hub has none). With
// `renderMatchDetail(match, p1, p2)` each paired match gets a Decks toggle
// that opens the returned content in a row beneath it (the Worlds Hub's decks).
import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Input } from './ui/Field'
import { Badge } from './ui/Badge'
import { InkIcons } from './InkIcons'
import { FavoriteStar, TeamBadge, WorldsBadge, DqBadge } from './PlayerTags'
import { pairKeyOf } from '../lib/tournamentHistoryApi'
import { inksOfRelationship } from '../lib/tournamentInks'
import { scoutedBy } from '../lib/scoutedInks'
import { ScoutInks } from './ScoutInks'

// A pairing "involves" a search query if either player's name matches, and
// "involves" a favorites/team filter if either player's id is in that map —
// used to prune huge rounds (a 2000-player DLC is ~1000 matches/round) down
// to what a caster is actually looking for.
function matchInvolvesQuery(match, query) {
  if (!query) return true
  const q = query.toLowerCase()
  return match.player_match_relationships.some((r) =>
    r.user_event_status?.best_identifier?.toLowerCase().includes(q)
  )
}

function matchInvolvesFilter(match, filterMode, favorites, team) {
  if (filterMode === 'all') return true
  const map = filterMode === 'favorites' ? favorites : team
  return match.player_match_relationships.some((r) => map[String(r.player.id)])
}

// Bubbles matches involving a tagged player to the top of a round's table so
// a caster doesn't have to scan hundreds of rows to find them — team members
// outrank plain favorites since the picked team is the more deliberate signal.
// RPH's feature match (is_feature_match, set while the round is live) goes
// above both.
function matchPriority(match, favorites, team) {
  if (match.is_feature_match) return -1
  if (match.player_match_relationships.some((r) => team[String(r.player.id)])) return 0
  if (match.player_match_relationships.some((r) => favorites[String(r.player.id)])) return 1
  return 2
}

// Reported = COMPLETE, the same test as a round's "left to report" count.
function matchInvolvesReport(match, reportMode) {
  if (reportMode === 'all') return true
  return (match.status === 'COMPLETE') === (reportMode === 'reported')
}

const REPORT_FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'reported', label: 'Reported' },
  { key: 'unreported', label: 'Unreported' },
]

const MATCH_FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'favorites', label: '★ Favorites' },
  { key: 'team', label: 'Team' },
]

const NO_TEAM = {}

function FilterButtons({ options, value, onChange }) {
  return (
    <div className="flex gap-1">
      {options.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
            value === key
              ? 'bg-gray-900 text-white border-gray-900'
              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function MatchesTab({ allMatches, matchesLoading, notesPathFor, favorites, team = NO_TEAM, badges, toggleFavorite, searchTerm, onSearchChange, currentEventId, renderMatchDetail, scout }) {
  // A player's inks: Play Hub's as icons; with `scout` ({ signedIn, save(playerId, inks) },
  // Tournament Lookup), a player Play Hub shows none for gets the scouting button.
  const inkMark = (rel, className) => {
    const inks = inksOfRelationship(rel)
    return scout && (!inks || scoutedBy(rel))
      ? <ScoutInks inks={inks} by={scoutedBy(rel)} signedIn={scout.signedIn} onSave={(next) => scout.save(rel.player.id, next)} className={className} />
      : <InkIcons colors={inks} size={16} className={className} />
  }
  const [filterMode, setFilterMode] = useState('all') // 'all' | 'favorites' | 'team'
  const [reportMode, setReportMode] = useState('all') // 'all' | 'reported' | 'unreported'
  const [openMatch, setOpenMatch] = useState(null)
  // Rounds toggled away from their default expand/collapse state (default:
  // only the latest round expanded — large events can have 1000+ matches
  // in a single round, so earlier rounds start collapsed).
  const [toggledRounds, setToggledRounds] = useState(() => new Set())

  // Badge data is fetched lazily, per expanded round — a caster only pays
  // the query cost for rounds they've actually opened (mirrors the
  // collapse-by-default UI), keeping batches to at most ~500 pairs even for
  // a huge event.
  useEffect(() => {
    if (!badges || !allMatches) return
    const roundsSeen = [...new Set(allMatches.map((m) => m.round_number))].sort((a, b) => a - b)
    const latestRoundSeen = roundsSeen[roundsSeen.length - 1]
    const searchActiveNow = searchTerm.trim() !== '' || filterMode !== 'all' || reportMode !== 'all'
    const expandedRounds = new Set(
      roundsSeen.filter((r) => {
        if (searchActiveNow) return true
        const defaultExpanded = r === latestRoundSeen
        return toggledRounds.has(r) ? !defaultExpanded : defaultExpanded
      })
    )
    const playerIds = []
    const pairKeys = []
    for (const match of allMatches) {
      if (!expandedRounds.has(match.round_number) || match.match_is_bye) continue
      const [p1, p2] = [...match.player_match_relationships].sort((a, b) => a.player_order - b.player_order)
      if (!p1 || !p2) continue
      playerIds.push(p1.player.id, p2.player.id)
      pairKeys.push(pairKeyOf(p1.player.id, p2.player.id))
    }
    badges.ensureBadges(playerIds, pairKeys, currentEventId)
  }, [allMatches, toggledRounds, searchTerm, filterMode, reportMode, badges, currentEventId])

  if (matchesLoading && !allMatches) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500 py-8 justify-center">
        <span className="inline-block w-4 h-4 border-2 border-forge border-t-transparent rounded-full animate-spin" />
        Loading matches…
      </div>
    )
  }
  if (!allMatches || allMatches.length === 0) {
    return <p className="text-sm text-gray-500 py-8 text-center">No match data available.</p>
  }

  // Most recent round first.
  const rounds = [...new Set(allMatches.map((m) => m.round_number))].sort((a, b) => b - a)
  const latestRound = rounds[0]
  const searchActive = searchTerm.trim() !== '' || filterMode !== 'all' || reportMode !== 'all'

  function toggleRound(roundNum) {
    setToggledRounds((prev) => {
      const next = new Set(prev)
      if (next.has(roundNum)) next.delete(roundNum)
      else next.add(roundNum)
      return next
    })
  }

  function isRoundExpanded(roundNum) {
    if (searchActive) return true
    const defaultExpanded = roundNum === latestRound
    return toggledRounds.has(roundNum) ? !defaultExpanded : defaultExpanded
  }

  const roundsWithMatches = rounds.map((roundNum) => {
    const roundMatches = allMatches.filter((m) => m.round_number === roundNum)
    const filteredMatches = roundMatches.filter(
      (m) => matchInvolvesQuery(m, searchTerm) && matchInvolvesFilter(m, filterMode, favorites, team) && matchInvolvesReport(m, reportMode)
    )
    return { roundNum, roundMatches, filteredMatches }
  })
  const totalFiltered = roundsWithMatches.reduce((sum, r) => sum + r.filteredMatches.length, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <Input
          type="text"
          placeholder="Search by player name…"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="flex-1"
        />
        <FilterButtons options={REPORT_FILTER_OPTIONS} value={reportMode} onChange={setReportMode} />
        {toggleFavorite && <FilterButtons options={team === NO_TEAM ? MATCH_FILTER_OPTIONS.filter((o) => o.key !== 'team') : MATCH_FILTER_OPTIONS} value={filterMode} onChange={setFilterMode} />}
      </div>

      {searchActive && totalFiltered === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">No matches found.</p>
      ) : (
        <div className="space-y-6">
          {roundsWithMatches.map(({ roundNum, roundMatches, filteredMatches }) => {
            if (searchActive && filteredMatches.length === 0) return null
            const phaseName = roundMatches[0]?.phase_name
            const expanded = isRoundExpanded(roundNum)
            // RPH marks a match COMPLETE once reported; byes and assigned losses are COMPLETE too.
            const unreported = roundMatches.filter((m) => m.status !== 'COMPLETE').length
            const displayMatches = [...(searchActive ? filteredMatches : roundMatches)].sort(
              (a, b) => matchPriority(a, favorites, team) - matchPriority(b, favorites, team)
            )
            return (
              <div key={roundNum} className="border border-gray-200 rounded-lg overflow-hidden">
                <div
                  onClick={() => toggleRound(roundNum)}
                  className="bg-gray-50 px-4 py-2 border-b border-gray-200 flex items-center gap-2 cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <span className="text-gray-400 text-xs w-3">{expanded ? '▾' : '▸'}</span>
                  <span className="text-sm font-semibold text-gray-800">Round {roundNum}</span>
                  {phaseName && <span className="text-xs text-gray-400">{phaseName}</span>}
                  {unreported > 0 && (
                    <span className="ml-auto text-xs font-medium text-amber-700">{unreported} left to report</span>
                  )}
                  <span className={`${unreported > 0 ? '' : 'ml-auto '}text-xs text-gray-400`}>
                    {searchActive && filteredMatches.length !== roundMatches.length
                      ? `${filteredMatches.length} / ${roundMatches.length} matches`
                      : `${roundMatches.length} matches`}
                  </span>
                </div>
                {/* Phones: each match is two lines, the players stacked with the result and links beside them. */}
                {expanded && (
                  <table className="w-full text-sm max-sm:block">
                    <thead className="max-sm:hidden bg-gray-50 text-xs uppercase tracking-wide text-gray-500 border-b border-gray-200">
                      <tr>
                        <th className="text-left px-4 py-2 w-10">Tbl</th>
                        <th className="text-left px-4 py-2">Player 1</th>
                        <th className="text-center px-4 py-2 w-20">Result</th>
                        <th className="text-right px-4 py-2">Player 2</th>
                        <th className="px-4 py-2 w-16"><span className="sr-only">{renderMatchDetail ? 'Decks and caster notes' : 'Caster notes'}</span></th>
                      </tr>
                    </thead>
                    <tbody className="max-sm:block">
                      {displayMatches.map((match) => {
                        const [p1, p2] = match.player_match_relationships.sort((a, b) => a.player_order - b.player_order)
                        const p1Won = match.winning_player === p1?.player.id
                        const p2Won = match.winning_player === p2?.player.id
                        const isDraw = match.match_is_intentional_draw || match.match_is_unintentional_draw
                        const isBye = match.match_is_bye
                        // An assigned loss (no-show, late entry) is one player, COMPLETE, with no winner.
                        const isLoss = match.match_is_loss
                        const inProgress = !isBye && !isDraw && !isLoss && (match.status !== 'COMPLETE' || match.winning_player == null)
                        // Games from the columns' point of view (Player 1 – Player 2);
                        // RPH reports them winner-first.
                        const p1Games = p1Won ? match.games_won_by_winner : match.games_won_by_loser
                        const p2Games = p1Won ? match.games_won_by_loser : match.games_won_by_winner
                        const paired = !isBye && p1 && p2
                        const isRivalry = !isBye && p1 && p2 && badges?.hasRivalry(pairKeyOf(p1.player.id, p2.player.id), currentEventId)
                        const p1HasPedigree = p1 && badges?.hasPedigree(p1.player.id)
                        const p2HasPedigree = p2 && !isBye && badges?.hasPedigree(p2.player.id)
                        const p1IsFavorite = p1 && Boolean(favorites[String(p1.player.id)])
                        const p1OnTeam = p1 && Boolean(team[String(p1.player.id)])
                        const p2IsFavorite = p2 && !isBye && Boolean(favorites[String(p2.player.id)])
                        const p2OnTeam = p2 && !isBye && Boolean(team[String(p2.player.id)])
                        return (
                          <Fragment key={match.id}>
                          <tr className={`max-sm:[&>td]:p-0 max-sm:grid max-sm:grid-cols-[1.5rem_minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-2 max-sm:px-2 max-sm:py-1.5 border-t border-gray-100${match.is_feature_match ? ' bg-forge-soft' : ''}`}>
                            <td className="px-4 py-2.5 text-gray-400 text-xs max-sm:row-span-2">{match.table_number ?? '—'}</td>
                            <td className="px-4 py-2.5">
                              <span className={`inline-flex items-center gap-1 font-medium ${p1Won ? 'text-green-700' : isDraw ? 'text-gray-700' : 'text-gray-400'}`}>
                                {p1 && toggleFavorite && (
                                  <FavoriteStar
                                    active={p1IsFavorite}
                                    onToggle={() => toggleFavorite(p1.player.id, p1.user_event_status.best_identifier)}
                                  />
                                )}
                                {p1OnTeam && <TeamBadge />}
                                {p1 && <DqBadge playerId={p1.player.id} eventId={currentEventId} />}
                                {p1HasPedigree && (
                                  <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>
                                )}
                                {p1 ? (
                                  <Link to={`/results/players/${p1.player.id}`} className="hover:underline">
                                    {p1.user_event_status.best_identifier}
                                  </Link>
                                ) : '—'}
                                {p1 && <WorldsBadge playerId={p1.player.id} eventId={currentEventId} />}
                                {p1 && inkMark(p1, 'ml-1')}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center font-mono text-xs text-gray-500 max-sm:col-start-3 max-sm:row-start-1 max-sm:text-right">
                              {match.is_feature_match && (
                                <div className="mb-1">
                                  <Badge className="whitespace-nowrap font-sans">Feature Match</Badge>
                                </div>
                              )}
                              {isRivalry && (
                                <span title="These players have met before" className="mr-1">🔁</span>
                              )}
                              {isBye ? 'BYE' : isDraw ? 'DRAW' : isLoss ? 'LOSS' : inProgress ? 'In Progress' : `${p1Games}-${p2Games}`}
                            </td>
                            <td className="px-4 py-2.5 text-right max-sm:col-start-2 max-sm:row-start-2 max-sm:text-left">
                              <span className={`inline-flex items-center justify-end gap-1 font-medium max-sm:flex-row-reverse ${p2Won ? 'text-green-700' : isDraw ? 'text-gray-700' : 'text-gray-400'}`}>
                                {p2 && !isBye && inkMark(p2, 'mr-1')}
                                {p2 && !isBye && <WorldsBadge playerId={p2.player.id} eventId={currentEventId} />}
                                {p2 ? (
                                  <Link to={`/results/players/${p2.player.id}`} className="hover:underline">
                                    {p2.user_event_status.best_identifier}
                                  </Link>
                                ) : '—'}
                                {p2 && !isBye && <DqBadge playerId={p2.player.id} eventId={currentEventId} />}
                                {p2HasPedigree && (
                                  <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>
                                )}
                                {p2OnTeam && <TeamBadge />}
                                {p2 && !isBye && toggleFavorite && (
                                  <FavoriteStar
                                    active={p2IsFavorite}
                                    onToggle={() => toggleFavorite(p2.player.id, p2.user_event_status.best_identifier)}
                                  />
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap max-sm:col-start-3 max-sm:row-start-2">
                              {paired && renderMatchDetail && (
                                <button
                                  type="button"
                                  onClick={() => setOpenMatch(openMatch === match.id ? null : match.id)}
                                  className="mr-3 text-xs text-forge-ink hover:underline"
                                  aria-expanded={openMatch === match.id}
                                >
                                  Decks {openMatch === match.id ? '▴' : '▾'}
                                </button>
                              )}
                              {paired && (
                                <Link
                                  to={notesPathFor(p1, p2, match)}
                                  target="_blank"
                                  rel="noopener"
                                  title="Caster notes for this match"
                                  className="text-xs text-forge-ink hover:underline whitespace-nowrap"
                                >
                                  Notes ↗
                                </Link>
                              )}
                            </td>
                          </tr>
                          {openMatch === match.id && (
                            <tr className="bg-gray-50 max-sm:block">
                              <td colSpan={5} className="px-4 py-4 max-sm:block">{renderMatchDetail(match, p1, p2)}</td>
                            </tr>
                          )}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
