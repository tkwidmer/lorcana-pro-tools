import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCards } from '../hooks/useCards'
import { getAllGamelogs } from '../lib/gamelogHistory'
import { buildCardIdToCard } from '../lib/cardIdResolver'
import { cardRules } from '../lib/boardState'
import { puzzlesFromGames, judge, CLEAN_KILL_EVIDENCE } from '../lib/puzzles'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'

// ponytail: puzzles are rebuilt on the main thread, about 4 ms a game, so only the newest games are read. A worker lifts the cap.
const MAX_GAMES = 300

function BoardCard({ entry, card, mine }) {
  const r = cardRules(card)
  return (
    <div className={`w-28 shrink-0 ${entry.exerted ? 'opacity-60' : ''}`}>
      {card?.images?.thumbnail
        ? <img src={card.images.thumbnail} alt={card.fullName} loading="lazy" className="w-full rounded-lg border border-gray-200" />
        : <div className="aspect-[5/7] flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 p-2 text-center text-xs text-gray-600">{card?.fullName ?? entry.cardId}</div>}
      <p className="mt-1 text-xs font-semibold text-gray-900 truncate" title={card?.fullName}>{card?.fullName ?? entry.cardId}</p>
      <p className="text-xs text-gray-600">
        {r.type === 'Location' ? `Location · ${r.willpower - entry.damage}/${r.willpower} will` : `${r.strength} str · ${r.willpower - entry.damage}/${r.willpower} will · ${r.lore} lore`}
      </p>
      <div className="mt-1 flex flex-wrap gap-1">
        {entry.exerted && <Badge tone="neutral">Exerted</Badge>}
        {mine && entry.dry && <Badge tone="neutral">Drying</Badge>}
        {entry.damage > 0 && <Badge tone="alert">{entry.damage} damage</Badge>}
      </div>
    </div>
  )
}

// `dry` only means something on the mover's side: it clears at the owner's turn start.
function BoardRow({ label, lore, entries, cardById, mine }) {
  return (
    <div>
      <p className="mb-2 text-sm text-gray-600"><span className="font-display uppercase tracking-wide text-gray-900">{label}</span> · {lore} lore</p>
      {entries.length
        ? <div className="flex flex-wrap gap-3">{entries.map((e, i) => <BoardCard key={i} entry={e} card={cardById[e.cardId]} mine={mine} />)}</div>
        : <p className="text-sm text-gray-500">No characters or locations in play.</p>}
    </div>
  )
}

export function PuzzlesPage() {
  const { cards, loading: cardsLoading } = useCards()
  const [games, setGames] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState({})   // puzzle index → option index

  useEffect(() => {
    getAllGamelogs().then(all => setGames(all.filter(g => g._rawLogs?.length).slice(0, MAX_GAMES))).catch(err => setLoadError(err.message))
  }, [])

  const cardById = useMemo(() => buildCardIdToCard(cards), [cards])
  const built = useMemo(() => (games && !cardsLoading ? puzzlesFromGames(games, cardById) : null), [games, cardById, cardsLoading])

  const name = (ref) => {
    const n = cardById[ref.cardId]?.fullName ?? ref.cardId
    return ref.damage ? `${n} (${ref.damage} damage)` : n
  }
  const label = (o) => o.kind === 'end' ? 'End the turn'
    : o.kind === 'quest' ? `Quest with ${name(o.attacker)}`
      : `Challenge ${name(o.target)} with ${name(o.attacker)}`

  const puzzles = built?.puzzles ?? []
  const puzzle = puzzles[index]
  const answer = answers[index]
  const answered = answer != null
  const verdict = answered ? judge(puzzle, answer) : null
  const right = Object.entries(answers).filter(([i, a]) => judge(puzzles[i], a).correct).length
  const best = puzzle?.options[puzzle.best]
  const go = (i) => setIndex(Math.max(0, Math.min(puzzles.length - 1, i)))

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Play Puzzles"
        description="Turns from your own imported games where a clean kill was open: a challenge that banishes a character and survives. Find it, then see what you played."
      />

      {loadError && <p className="text-red-700">Couldn't read your saved games ({loadError}).</p>}
      {!loadError && !built && <p className="text-gray-500">Rebuilding the boards of your saved games…</p>}
      {built && !puzzles.length && (
        <p className="text-gray-600">
          {games.length
            ? `No turn with an open clean kill in your ${games.length} imported games yet. `
            : 'No imported games yet. '}
          Import gamelogs in <Link to="/match-history" className="underline">Match History</Link> and they turn into puzzles here.
        </p>
      )}

      {puzzle && (
        <div className="space-y-6">
          <p className="text-sm text-gray-600">
            {puzzles.length.toLocaleString()} puzzles from your {games.length.toLocaleString()} most recent imported games.
            You ended the turn with a clean kill still open on {built.left.toLocaleString()} of them ({Math.round(100 * built.left / puzzles.length)}%); those come first.
            {Object.keys(answers).length > 0 && ` This session: ${right} of ${Object.keys(answers).length} right.`}
          </p>

          <Card className="p-5 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-base font-medium uppercase tracking-wide text-gray-900">Puzzle {index + 1} of {puzzles.length}</h2>
              <span className="text-sm text-gray-500">Round {puzzle.round}{puzzle.playedAt ? ` · game of ${new Date(puzzle.playedAt).toLocaleDateString()}` : ''} · your turn, after your plays</span>
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="quiet" disabled={index === 0} onClick={() => go(index - 1)}>Previous</Button>
                <Button size="sm" variant={answered ? 'primary' : 'quiet'} disabled={index === puzzles.length - 1} onClick={() => go(index + 1)}>Next</Button>
              </div>
            </div>

            <BoardRow label="Opponent" lore={puzzle.lore.opp} entries={puzzle.board.opp} cardById={cardById} />
            <BoardRow label="You" lore={puzzle.lore.me} entries={puzzle.board.me} cardById={cardById} mine />
            <p className="text-xs text-gray-500">Printed stats. Hands, ink, items and temporary buffs are not in the rebuilt board.</p>

            <div>
              <p className="mb-2 font-display uppercase tracking-wide text-gray-900">What do you do first?</p>
              <div className="flex flex-col items-start gap-2">
                {puzzle.options.map((o, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={answered && i === answer ? 'secondary' : 'quiet'}
                      disabled={answered}
                      onClick={() => setAnswers({ ...answers, [index]: i })}
                      className={answered && i === answer ? 'disabled:opacity-100' : ''}
                    >
                      {label(o)}
                    </Button>
                    {answered && o.clean && <span className="text-sm font-semibold text-green-700">{i === puzzle.best ? 'Clean kill, the biggest one' : 'Clean kill'}</span>}
                    {answered && i === answer && !o.clean && <span className="text-sm font-semibold text-red-700">Your pick</span>}
                    {answered && i === puzzle.firstPlayed && <span className="text-sm text-gray-500">What you played first</span>}
                  </div>
                ))}
              </div>
            </div>

            {answered && (
              <div className="border-t border-gray-200 pt-5 space-y-2 text-sm text-gray-700">
                <p className={`font-semibold ${verdict.correct ? 'text-green-700' : 'text-red-700'}`}>
                  {verdict.best ? 'Right: that is the clean kill.' : verdict.correct ? 'Right: a clean kill, though a more expensive character was also there to take.' : 'There was a clean kill to take.'}
                </p>
                <p>
                  By printed stats, {name(best.attacker)} banishes {name(best.target)} ({cardById[best.target.cardId]?.cost ?? best.target.cost} ink) and survives.{' '}
                  {puzzle.played === 'took'
                    ? 'In the game you took a clean kill this turn.'
                    : 'In the game you ended the turn with it still open.'}
                </p>
                <p className="text-gray-500">
                  Why it counts: across {CLEAN_KILL_EVIDENCE.turns.toLocaleString()} turns like this in the team's ranked games, taking the kill went with a win rate {CLEAN_KILL_EVIDENCE.low} to {CLEAN_KILL_EVIDENCE.high} points higher than ending the turn with it open, matched on round, lore, board and play/draw.
                  That is a pattern across many games, not a verdict on this one: your hand is not in the log, so holding a sweeper or keeping the character ready on purpose looks the same here, and a buff the log does not record can change the combat.
                </p>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
