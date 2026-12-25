import { eventsByTurn } from '../../lib/gamelogView'

export function TurnByTurnLog({ rawLogs, turnCount }) {
  const turns = eventsByTurn(rawLogs, turnCount)
  if (turns.length === 0) return null

  return (
    <div className="border border-gray-100 rounded-lg p-4 mb-6">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Turn-by-Turn Events</h3>
      <div className="space-y-2">
        {turns.map(([turn, events]) => (
          <details key={turn} className="border border-gray-200 rounded p-2">
            <summary className="cursor-pointer font-medium text-sm text-gray-700 select-none">
              Turn {turn} ({events.length} events)
            </summary>
            <div className="mt-2 space-y-1">
              {events.map((event, idx) => (
                <div key={idx} className="text-xs text-gray-600 ml-2 py-0.5 border-l-2 border-gray-200 pl-2">
                  <span className="font-semibold text-gray-700">{event.type}</span>
                  {event.player && <span className="text-gray-500"> (P{event.player})</span>}
                  {event.data?.cardName && <span className="text-gray-700 font-mono">: {event.data.cardName}</span>}
                  {event.data?.loreGained && <span className="text-emerald-600"> +{event.data.loreGained} lore</span>}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

export function GameChallengeLog({ challenges, myPlayerNum }) {
  if (!challenges?.length) return null
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Challenges ({challenges.length})</h3>
      <div className="space-y-0.5 text-xs font-mono">
        {challenges.map((c, i) => {
          const isMe = c.player === myPlayerNum
          return (
            <div key={i} className={`flex items-center gap-2 py-1 border-b border-gray-100 last:border-0 ${isMe ? '' : 'opacity-60'}`}>
              <span className="text-gray-400 w-12 flex-shrink-0">T{c.turn} {isMe ? '▶' : '◀'}</span>
              <span className="font-medium text-gray-800 truncate flex-1">{c.attackerName ?? '?'}</span>
              <span className="text-gray-400">→</span>
              <span className="text-gray-700 truncate flex-1">{c.defenderName ?? '?'}</span>
              <span className={`flex-shrink-0 font-semibold ${c.defenderBanished ? 'text-emerald-600' : 'text-gray-400'}`}>
                {c.defenderBanished ? 'kill' : 'miss'}
              </span>
              <span className={`flex-shrink-0 ${c.attackerBanished ? 'text-red-400' : 'text-gray-400'}`}>
                {c.attackerBanished ? '✕' : '✓'}
              </span>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-gray-400 mt-1">▶ = your challenge · ▶ kill = defender banished · ✕ = attacker banished</p>
    </div>
  )
}

const hasCards = (player) => Object.keys(player?.cards ?? {}).length > 0

function PlayerTimeline({ player, playerName }) {
  if (!hasCards(player)) return null
  const cards = Object.values(player.cards)

  return (
    <div className="mb-4">
      <h4 className="text-xs font-semibold text-gray-600 mb-2">{playerName}</h4>
      <div className="space-y-1 max-h-64 overflow-y-auto">
        {cards.slice(0, 10).map(card => (
          <div key={card.name} className="text-xs text-gray-700">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="truncate font-medium flex-1">{card.name}</span>
            </div>
            <div className="flex gap-2 text-xs">
              {card.drawn > 0 && <span className="text-blue-600">↓{card.drawn}</span>}
              {card.played > 0 && <span className="text-amber-600">▶{card.played}</span>}
              {card.inked > 0 && <span className="text-purple-600">◆{card.inked}</span>}
              {card.discarded > 0 && <span className="text-gray-500">✕{card.discarded}</span>}
            </div>
          </div>
        ))}
        {cards.length > 10 && (
          <div className="text-xs text-gray-400 mt-2">+{cards.length - 10} more cards</div>
        )}
      </div>
    </div>
  )
}

// Each player's first ten cards in the order the game first showed them, with their counts.
export function CardEffectsTimeline({ p1, p2, p1Name, p2Name, turnCount }) {
  if (!turnCount || (!hasCards(p1) && !hasCards(p2))) return null

  return (
    <div className="border border-gray-100 rounded-lg p-4 mb-6">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Card Effects Timeline</h3>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <PlayerTimeline player={p1} playerName={p1Name} />
        <PlayerTimeline player={p2} playerName={p2Name} />
      </div>
      <div className="text-xs text-gray-500 mt-2 space-y-0.5">
        <div>↓ = Drawn · ▶ = Played · ◆ = Inked · ✕ = Discarded</div>
      </div>
    </div>
  )
}
