import { getCoconutCard, coconutDisplayName } from '../../lib/coconutCards'
import { countCards } from '../../lib/coconutDeck'
import { MIN_DECK_SIZE } from '../../lib/coconutFormat'
import { CoconutArtCredit } from '../CoconutArtCredit'
import { Button } from '../ui/Button'
import { PageHeader } from '../ui/PageHeader'
import { InkIcon } from './InkIcon'

function DeckTile({ deck, onOpen, onDelete }) {
  const coconutCard = getCoconutCard(deck.coconutCardId)
  return (
    <div className="border border-gray-200 rounded-lg p-5 hover:border-gray-900 transition-colors">
      <button onClick={() => onOpen(deck.id)} className="text-left w-full">
        <h3 className="text-base font-bold text-gray-900 mb-1 truncate">{deck.name}</h3>
        <p className="text-xs text-gray-400 mb-3">
          {coconutCard ? coconutDisplayName(coconutCard) : 'Unknown Coconut card'}
        </p>
        <div className="flex items-center gap-1.5 mb-3">
          {(deck.inks ?? []).map(ink => <InkIcon key={ink} ink={ink} size={18} />)}
        </div>
        <p className="text-xs text-gray-500">{countCards(deck.cards ?? [])} / {MIN_DECK_SIZE}+ cards</p>
      </button>
      <button
        onClick={() => onDelete(deck.id, deck.name)}
        className="text-xs text-gray-400 hover:text-red-600 underline mt-3"
      >
        Delete
      </button>
    </div>
  )
}

// The home view: every saved deck, and the way into a new one.
export function DeckListView({ decks, loading, cardsLoading, onNew, onOpen, onDelete }) {
  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Coconut Deck Builder"
        description={<>
          <p>
            Build singleton decks for [Format Coconut]: pick a Coconut card, choose your inks, and build a {MIN_DECK_SIZE}+ card deck around it. Decks are saved in this browser only.
          </p>
          <CoconutArtCredit className="mt-1" />
        </>}
        actions={
          <Button
            variant="primary"
            onClick={onNew}
            disabled={cardsLoading}
            title={cardsLoading ? 'Loading card data…' : undefined}
          >
            + New deck
          </Button>
        }
      />

      {loading ? (
        <div className="text-sm text-gray-400">Loading saved decks…</div>
      ) : decks.length === 0 ? (
        <div className="text-center text-gray-400 text-sm py-24 border-2 border-dashed border-gray-200 rounded-lg">
          No decks yet. Create one to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {decks.map(deck => <DeckTile key={deck.id} deck={deck} onOpen={onOpen} onDelete={onDelete} />)}
        </div>
      )}
    </div>
  )
}
