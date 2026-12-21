import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { pairKeyOf } from '../lib/tournamentHistoryApi'
import { FavoriteStar, TeamBadge, WorldsBadge, DqBadge } from './PlayerTags'
import { bracketRoundLabel } from '../lib/bracket'

// RPH's match data has no explicit "advances to" link between rounds — the
// bracket is reconstructed purely from round_number + table_number, sorted
// within each round. That matches the standard seeded-bracket convention
// (table order = bracket slot) that RPH's own elimination pairings follow.

function BracketMatch({ match, notesPathFor, badges, favorites, team, toggleFavorite, currentEventId }) {
  const [p1, p2] = [...match.player_match_relationships].sort((a, b) => a.player_order - b.player_order)
  const isBye = match.match_is_bye
  const isDraw = match.match_is_intentional_draw || match.match_is_unintentional_draw
  const p1Won = match.winning_player === p1?.player.id
  const p2Won = match.winning_player === p2?.player.id
  const inProgress = !isBye && !isDraw && (match.status !== 'COMPLETE' || match.winning_player == null)
  const paired = !isBye && p1 && p2

  const isRivalry = !isBye && p1 && p2 && badges?.hasRivalry(pairKeyOf(p1.player.id, p2.player.id), currentEventId)
  const p1HasPedigree = p1 && badges?.hasPedigree(p1.player.id)
  const p2HasPedigree = p2 && !isBye && badges?.hasPedigree(p2.player.id)
  const p1IsFavorite = p1 && Boolean(favorites?.[String(p1.player.id)])
  const p1OnTeam = p1 && Boolean(team?.[String(p1.player.id)])
  const p2IsFavorite = p2 && !isBye && Boolean(favorites?.[String(p2.player.id)])
  const p2OnTeam = p2 && !isBye && Boolean(team?.[String(p2.player.id)])
  const isTagged = p1IsFavorite || p1OnTeam || p2IsFavorite || p2OnTeam

  return (
    <div className={`border rounded-lg bg-white text-xs overflow-hidden w-48 shrink-0 ${isTagged ? 'border-yellow-300' : 'border-gray-200'}`}>
      <div className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${p1Won ? 'bg-green-50' : isTagged ? 'bg-yellow-50' : ''}`}>
        <span className={`font-medium truncate flex items-center gap-1 ${p1Won ? 'text-green-700' : isDraw ? 'text-gray-700' : 'text-gray-500'}`}>
          {p1 && toggleFavorite && (
            <FavoriteStar active={p1IsFavorite} onToggle={() => toggleFavorite(p1.player.id, p1.user_event_status.best_identifier)} />
          )}
          {p1OnTeam && <TeamBadge />}
          {p1HasPedigree && <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>}
          {p1?.user_event_status.best_identifier ?? '—'}
          {p1 && <WorldsBadge playerId={p1.player.id} eventId={currentEventId} />}
          {p1 && <DqBadge playerId={p1.player.id} eventId={currentEventId} />}
        </span>
        {!isBye && match.games_won_by_winner != null && (
          <span className="font-mono text-gray-400 shrink-0">{p1Won ? match.games_won_by_winner : match.games_won_by_loser}</span>
        )}
      </div>
      <div className={`px-2.5 py-1.5 flex items-center justify-between gap-2 border-t border-gray-100 ${p2Won ? 'bg-green-50' : isTagged ? 'bg-yellow-50' : ''}`}>
        <span className={`font-medium truncate flex items-center gap-1 ${p2Won ? 'text-green-700' : isDraw ? 'text-gray-700' : 'text-gray-500'}`}>
          {p2HasPedigree && <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>}
          {isBye ? 'BYE' : p2?.user_event_status.best_identifier ?? '—'}
          {p2 && !isBye && <WorldsBadge playerId={p2.player.id} eventId={currentEventId} />}
          {p2 && !isBye && <DqBadge playerId={p2.player.id} eventId={currentEventId} />}
          {p2OnTeam && <TeamBadge />}
          {p2 && !isBye && toggleFavorite && (
            <FavoriteStar active={p2IsFavorite} onToggle={() => toggleFavorite(p2.player.id, p2.user_event_status.best_identifier)} />
          )}
        </span>
        {!isBye && match.games_won_by_loser != null && (
          <span className="font-mono text-gray-400 shrink-0">{p2Won ? match.games_won_by_winner : match.games_won_by_loser}</span>
        )}
      </div>
      {isRivalry && (
        <div className="px-2.5 py-0.5 bg-amber-50 text-amber-700 text-xs font-semibold text-center" title="These players have met before">
          🔁 Rivalry
        </div>
      )}
      {inProgress && (
        <div className="px-2.5 py-0.5 bg-forge-soft text-forge-ink text-xs font-semibold uppercase tracking-wider text-center">In Progress</div>
      )}
      {paired && notesPathFor && (
        <Link
          to={notesPathFor(p1, p2, match)}
          target="_blank"
          rel="noopener"
          title="Caster notes for this match"
          className="block px-2.5 py-0.5 border-t border-gray-100 text-xs text-forge-ink text-right hover:underline"
        >
          Notes ↗
        </Link>
      )}
    </div>
  )
}

// Renders the RANKED_SINGLE_ELIMINATION phase of an event as a left-to-right
// bracket instead of a flat matches list. Each pairing links to its caster notes.
export function EliminationBracket({ allMatches, phaseNames, notesPathFor, badges, favorites, team, toggleFavorite, currentEventId }) {
  const rounds = useMemo(() => {
    const bracketMatches = (allMatches ?? []).filter((m) => phaseNames.includes(m.phase_name))
    const roundNumbers = [...new Set(bracketMatches.map((m) => m.round_number))].sort((a, b) => a - b)
    return roundNumbers.map((roundNum) => {
      const roundMatches = bracketMatches
        .filter((m) => m.round_number === roundNum)
        .sort((a, b) => (a.table_number ?? 0) - (b.table_number ?? 0))
      return { roundNum, matches: roundMatches }
    })
  }, [allMatches, phaseNames])

  // The bracket has few rounds and no collapse/expand interaction (unlike
  // MatchesTab), so badges are fetched for the whole thing up front rather
  // than lazily per round.
  useEffect(() => {
    if (!badges) return
    const playerIds = []
    const pairKeys = []
    for (const { matches } of rounds) {
      for (const match of matches) {
        if (match.match_is_bye) continue
        const [p1, p2] = [...match.player_match_relationships].sort((a, b) => a.player_order - b.player_order)
        if (!p1 || !p2) continue
        playerIds.push(p1.player.id, p2.player.id)
        pairKeys.push(pairKeyOf(p1.player.id, p2.player.id))
      }
    }
    badges.ensureBadges(playerIds, pairKeys, currentEventId)
  }, [rounds, badges, currentEventId])

  if (rounds.length === 0) {
    return <p className="text-sm text-gray-500 py-8 text-center">Bracket hasn't started yet.</p>
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex gap-8 min-w-max px-1 py-2">
        {rounds.map(({ roundNum, matches }, roundIndex) => (
          <div key={roundNum} className="flex flex-col w-48 shrink-0">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 text-center">
              {bracketRoundLabel(matches.length, roundNum, matches[0].phase_name)}
            </p>
            <div className="flex-1 flex flex-col justify-around gap-4">
              {matches.map((match) => (
                // flexGrow doubles each round so paired matches from the
                // previous round line up roughly midway with their successor
                // — the classic bracket "funnel" without needing explicit
                // connector lines between columns.
                <div key={match.id} style={{ flexGrow: 2 ** roundIndex }} className="flex items-center">
                  <BracketMatch
                    match={match}
                    notesPathFor={notesPathFor}
                    badges={badges}
                    favorites={favorites}
                    team={team}
                    toggleFavorite={toggleFavorite}
                    currentEventId={currentEventId}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
