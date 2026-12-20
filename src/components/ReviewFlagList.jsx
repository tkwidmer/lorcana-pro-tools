import { useMemo, useState } from 'react'
import { flagKey } from '../lib/reviewFlags'
import { buildCardIdToCard } from '../lib/cardIdResolver'
import { deckInks } from '../lib/streamOverlay'
import { useCards } from '../hooks/useCards'
import { CardGrid } from './CardGrid'
import { Button } from './ui/Button'
import { InkIcons } from './InkIcons'

// Resolved review flags (reviewFlags.js resolveFlags), shared by the owner's
// Review Queue and a coach's shared view. `renderNote` and `renderActions`
// let the owner edit and remove, `renderComment` lets the coach write theirs;
// `noReplay` says why a flag has no link.
export function ReviewFlagList({ flags, noReplay, renderNote, renderComment, renderActions }) {
  const [copied, setCopied] = useState(null)
  const { cards } = useCards()
  const cardById = useMemo(() => buildCardIdToCard(cards), [cards])
  const copy = (f) => navigator.clipboard.writeText(f.replayLink).then(() => setCopied(flagKey(f)))

  return (
    <ul className="divide-y divide-gray-200 border border-gray-200 rounded bg-white">
      {flags.map(f => {
        const entries = f.deckCards && deckEntries(f.deckCards, cardById)
        return (
        <li key={flagKey(f)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 max-sm:basis-full">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
              {f.oppName ? (
                <>
                  {/* Your inks that game, read off its decklist. */}
                  {entries && <InkIcons colors={deckInks(entries.filter(e => e.card))} size={16} sort />}
                  <span className={f.result === 'win' ? 'text-green-700' : 'text-red-700'}>{f.result}</span>
                  <span>vs {f.oppName}</span>
                  <InkIcons colors={f.oppColors} size={16} />
                </>
              ) : (
                <span>{f.kind === 'game' ? 'Game' : 'Replay'}</span>
              )}
            </div>
            {renderNote ? renderNote(f) : f.note && <p className="text-sm text-gray-700 whitespace-pre-line">{f.note}</p>}
            {renderComment ? renderComment(f) : <CoachComment flag={f} />}
            <p className="text-xs text-gray-500">Flagged {new Date(f.created_at).toLocaleString()}</p>
          </div>
          {f.replayLink ? (
            <>
              <Button size="sm" href={f.replayLink} target="_blank" rel="noreferrer">Open replay</Button>
              <Button size="sm" variant="quiet" onClick={() => copy(f)}>{copied === flagKey(f) ? 'Copied' : 'Copy link'}</Button>
            </>
          ) : (
            <span className="text-xs text-gray-500">{noReplay}</span>
          )}
          {renderActions?.(f)}
          {entries && (
            <details className="w-full">
              <summary className="cursor-pointer text-sm text-gray-600">Decklist</summary>
              <CardGrid entries={entries} small className="mt-2 grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-1.5" />
            </details>
          )}
        </li>
        )
      })}
    </ul>
  )
}

export function CoachComment({ flag }) {
  if (!flag.coach_comment) return null
  return (
    <p className="my-1 border-l-2 border-forge pl-2 text-sm text-gray-700 whitespace-pre-line">
      <span className="font-semibold text-gray-900">Coach: </span>{flag.coach_comment}
    </p>
  )
}

// duels.ink's [{ cardId, count }] as CardGrid entries.
function deckEntries(deckCards, cardById) {
  return deckCards.map(({ cardId, count }) => {
    const card = cardById[cardId] ?? null
    return { key: cardId, count, card, name: card ? card.fullName ?? card.name : cardId }
  })
}
