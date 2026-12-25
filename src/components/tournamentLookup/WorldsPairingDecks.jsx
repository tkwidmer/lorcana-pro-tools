import { Link } from 'react-router-dom'
import { CardGrid } from '../CardGrid'
import { DeckActions } from '../DeckListCard'
import { deckEntries } from '../../lib/worldsHub'

// Both players' decks for the format a pairing's round plays, side by side.
export function PairingDecks({ players, format, decks, archetypes, names, cardIndex }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {players.map((p) => {
        const id = String(p.player.id)
        const deck = decks.byFormat[format].get(id)
        return (
          <div key={id}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div>
                <Link to={`?player=${id}&format=${format}`} className="font-medium text-gray-900 hover:text-forge-ink">{names.get(id) ?? p.user_event_status.best_identifier}</Link>
                {archetypes?.[format]?.get(id) && <div className="text-xs text-gray-500">{archetypes[format].get(id)}</div>}
              </div>
              {deck && <DeckActions entries={deckEntries(deck, cardIndex)} />}
            </div>
            {deck ? <CardGrid entries={deckEntries(deck, cardIndex)} small /> : <p className="text-sm text-gray-500">No decklist submitted.</p>}
          </div>
        )
      })}
    </div>
  )
}
