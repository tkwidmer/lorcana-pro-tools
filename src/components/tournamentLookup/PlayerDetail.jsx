import { useMemo } from 'react'
import { CutOutlook } from '../CutOutlook'
import { PlayerMatchHistory } from '../PlayerMatchHistory'
import { FavoriteStar, TeamBadge, QualBadges, DqBadge } from '../PlayerTags'
import { analyzeAdvancement, analyzeId } from '../../lib/cutAnalysis'
import { ordinal } from '../../lib/resultsArchive'
import { playerCutResult, pointsAsRecord } from '../../lib/tournamentLookup'
import { formatTiebreakers } from '../../lib/tournamentStandings'

const GREEN = { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-800' }
const YELLOW = { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-800' }
const RED = { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-800' }
const GRAY = { bg: 'bg-gray-50', border: 'border-gray-200', text: 'text-gray-800' }

const ADVANCEMENT_STYLES = { secured: GREEN, possible: YELLOW, eliminated: RED }

const CUT_STATUS_STYLES = {
  locked:      { ...GREEN,  label: (cut) => `Locked into the top ${cut}`,         detail: (cut) => `Fewer than ${cut} players can still reach your points, even if you lose out.` },
  safe:        { ...GREEN,  label: () => 'Safe to ID',                            detail: (cut) => `Even if everyone who could pass you wins, you stay in the top ${cut}.` },
  borderline:  { ...YELLOW, label: () => 'Borderline: check tiebreakers',        detail: () => 'An ID holds only if enough of the players level with you lose their last round.' },
  danger:      { ...RED,    label: () => 'Do not ID: you need the win',          detail: () => 'Too many players can pass you if you draw.' },
  contending:  { ...GRAY,   label: (cut) => `In contention for the top ${cut}`,   detail: () => 'Projected from the current standings, assuming each remaining round splits every points group in half.' },
  eliminated:  { ...RED,    label: (cut) => `Out of top ${cut} contention`,        detail: (cut) => `${cut} players are already beyond your best possible finish.` },
}

const plural = (n) => (n !== 1 ? 's' : '')

// Where the player stands for the next phase of a multi-phase event
// (analyzeAdvancement()).
function AdvancementCard({ analysis }) {
  const { status, nextPhaseName, winsNeeded, pointsNeeded } = analysis
  const s = ADVANCEMENT_STYLES[status]
  const label = {
    secured:     `Secured advancement to ${nextPhaseName}`,
    possible:    `Need ${winsNeeded} more win${plural(winsNeeded)} (${pointsNeeded} pts) for ${nextPhaseName}`,
    eliminated:  `Eliminated from ${nextPhaseName} contention`,
  }[status]
  return (
    <div className={`rounded-lg border px-4 py-2.5 text-sm font-medium ${s.bg} ${s.border} ${s.text}`}>
      {label}
    </div>
  )
}

function Figure({ value, label }) {
  return (
    <div className="bg-white bg-opacity-60 rounded p-2 text-center">
      <div className="font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  )
}

// The top-cut outlook from analyzeId(): locked, safe to ID, borderline and so
// on, with the projected bubble and the points that lock a seat.
function CutStatusCard({ analysis, points, totalSwissRounds }) {
  const st = CUT_STATUS_STYLES[analysis.status]
  const cut = analysis.topCutSize
  const rem = analysis.swissRoundsRemaining
  const rec = (pts) => pointsAsRecord(pts, totalSwissRounds)
  const finalRound = rem === 1
  const projected = analysis.status === 'contending' || finalRound
  return (
    <div className={`rounded-lg border p-5 ${st.bg} ${st.border}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className={`font-bold text-base ${st.text}`}>
            {rem === 0 && analysis.status === 'contending' ? 'Tied at the cut line: tiebreakers decide' : st.label(cut)}
          </p>
          <p className={`text-sm mt-0.5 ${st.text} opacity-80`}>{st.detail(cut)}</p>
        </div>
        <span className={`text-xs font-semibold px-2 py-1 rounded ${analysis.inCut ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {analysis.inCut ? `In cut (rank #${analysis.myRank})` : `Outside cut (rank #${analysis.myRank})`}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-sm">
        <Figure value={points} label="Your pts" />
        <Figure value={analysis.maxPoints} label="Max possible" />
        <Figure value={analysis.bubblePoints ?? '—'} label="Projected bubble" />
        <Figure value={analysis.lockPoints ?? '—'} label="Locks a seat" />
      </div>

      {projected && (
        <p className="text-xs text-gray-600 mt-3">
          {rem} swiss round{plural(rem)} remaining ·{' '}
          {analysis.bubblePoints !== null && (
            <>
              {rec(analysis.bubblePoints)} is the bubble, about {analysis.bubbleSpots} of {analysis.bubblePlayers} players there make it
              {analysis.winsToBubble > 0 && ` · ${analysis.winsToBubble} more win${plural(analysis.winsToBubble)} to get there`}
            </>
          )}
          {analysis.lockPoints !== null && (
            <> · {rec(analysis.lockPoints)} locks{analysis.winsToLock > 0 && ` (${analysis.winsToLock} more win${plural(analysis.winsToLock)})`}</>
          )}
          {finalRound && <> · an ID takes you to {analysis.afterIdPoints} pts</>}
        </p>
      )}
    </div>
  )
}

// How the cut fell for the player once the bracket is paired (cutResult()).
function CutResultCard({ result, totalSwissRounds }) {
  const { made, seed, points, cutSize, cutPoints, atCutIn, atCutTotal, cleanPoints } = result
  const rec = (pts) => pointsAsRecord(pts, totalSwissRounds)
  const short = cutPoints - points
  const tone = made ? 'bg-green-50 border-green-200 text-green-800' : short ? 'bg-gray-50 border-gray-200 text-gray-800' : 'bg-yellow-50 border-yellow-200 text-yellow-800'
  return (
    <div className={`rounded-lg border px-4 py-3 ${tone}`}>
      <div className="font-semibold">
        {made ? `Made the top ${cutSize} as the ${ordinal(seed)} seed`
          : short ? `Missed the top ${cutSize} by ${short} point${plural(short)}`
          : `Missed the top ${cutSize} on tiebreakers`}
      </div>
      <p className="text-sm mt-1 opacity-90">
        Finished Swiss on {rec(points)}. The cut fell at {rec(cutPoints)}: {atCutIn === atCutTotal ? `all ${atCutTotal}` : `${atCutIn} of the ${atCutTotal}`} player{plural(atCutTotal)} there got in
        {cleanPoints !== null && cleanPoints !== cutPoints && <>, and {rec(cleanPoints)} or better was safe</>}.
      </p>
    </div>
  )
}

// Tournament Lookup's view of one player: `player` is their row in Play
// Hub's published standings. Advancement and top-cut outlook, how the cut
// fell once the bracket is paired, the Cut Outlook simulation, their standing
// with tiebreakers, and their matches.
export function PlayerDetail({ player, structure, allStandings, allMatches, matchesLoading, hasBracket, favorites, team, toggleFavorite, eventId, scout, onBack }) {
  const playerId = player.player.id
  const name = player.user_event_status.best_identifier
  const tiebreakers = formatTiebreakers(player, structure?.tiebreakers)
  const idAnalysis = structure ? analyzeId(player, allStandings, structure) : null
  const advancementAnalysis = structure ? analyzeAdvancement(player, structure) : null
  const cutFell = useMemo(
    () => (hasBracket && allStandings ? playerCutResult(playerId, allStandings, allMatches, structure.eliminationPhaseNames) : null),
    [playerId, hasBracket, allStandings, allMatches, structure]
  )

  return (
    <div className="space-y-4">
      <button
        onClick={onBack}
        className="text-sm font-medium text-forge-ink hover:underline"
      >
        ← Back to standings
      </button>

      {advancementAnalysis && <AdvancementCard analysis={advancementAnalysis} />}
      {idAnalysis && <CutStatusCard analysis={idAnalysis} points={player.match_points} totalSwissRounds={structure.totalSwissRounds} />}
      {cutFell && <CutResultCard result={cutFell} totalSwissRounds={structure.totalSwissRounds} />}

      <CutOutlook standings={allStandings} matches={allMatches} structure={structure} playerId={playerId} />

      <div className="border border-gray-200 rounded-lg p-6 bg-white">
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              {name}
              <FavoriteStar
                active={Boolean(favorites[String(playerId)])}
                onToggle={() => toggleFavorite(playerId, name)}
              />
              {team[String(playerId)] && <TeamBadge />}
              <QualBadges playerId={playerId} eventId={eventId} />
              <DqBadge playerId={playerId} eventId={eventId} />
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Rank #{tiebreakers.rank} of {allStandings?.length}
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-gray-900">{tiebreakers.record}</div>
            <p className="text-xs text-gray-500 mt-1">W-L-D</p>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex justify-between items-center pb-2.5 border-b border-gray-100">
            <span className="text-gray-600 text-sm">Match Points</span>
            <span className="font-mono font-bold text-gray-900">{tiebreakers.matchPoints}</span>
          </div>
          {tiebreakers.ordered.map(({ key, label, value }, i) => (
            <div
              key={key}
              className={`flex justify-between items-center${i < tiebreakers.ordered.length - 1 ? ' pb-2.5 border-b border-gray-100' : ''}`}
            >
              <span className="text-gray-600 text-sm">
                <span className="text-gray-400 text-xs mr-1.5">{i + 1}.</span>{label}
              </span>
              <span className="font-mono text-gray-900">{value}%</span>
            </div>
          ))}
        </div>
      </div>

      <PlayerMatchHistory player={player} allMatches={allMatches} matchesLoading={matchesLoading} structure={structure} scout={scout} />
    </div>
  )
}
