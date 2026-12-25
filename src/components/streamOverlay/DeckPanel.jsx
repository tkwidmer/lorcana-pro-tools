import { InkIcon } from '../InkIcons'
import { BUCKET_ORDER, buildBuckets, matchDeckList } from '../../lib/decklistShared'
import { deckCardWidth, CARD_ASPECT } from '../../lib/streamOverlay'
import { DECK_GRID, deckGridWidth } from '../../lib/streamView'
import { CamPanel } from './ViewChrome'

// A player's decklist laid over the gameplay cam while the panel has it
// shown: the card images, characters then actions / songs, items and
// locations, each by cost (buildBuckets), sized as large as fits the whole
// deck. The frame's theme colors the chrome.
export function DeckPanel({ player, cardIndex, edge }) {
  const buckets = buildBuckets(matchDeckList(player.decklist, cardIndex))
  const entries = BUCKET_ORDER.flatMap(type => buckets[type])
  const cardWidth = deckCardWidth(entries.length, deckGridWidth(edge), DECK_GRID.height, DECK_GRID.gap)
  return (
    <CamPanel edge={edge}>
      <div className="flex items-center justify-center gap-4 px-6 py-3 border-b-4 border-(--accent)">
        <span className="text-3xl uppercase tracking-wide">{player.name || ' '}</span>
        <span className="flex gap-2">{player.inks.map(ink => <InkIcon key={ink} color={ink} size={36} />)}</span>
      </div>
      <div className="flex-1 min-h-0 px-4 py-3 flex flex-wrap content-center justify-center" style={{ gap: DECK_GRID.gap }}>
        {entries.map(({ key, name, count, card }) => (
          <div key={key} className="relative" style={{ width: cardWidth, height: cardWidth * CARD_ASPECT }}>
            <img src={card.images.thumbnail} alt={name} className="w-full h-full object-contain" />
            <span className="absolute bottom-1 right-1 rounded px-2 text-2xl font-bold tabular-nums bg-(--fill) text-(--on-fill) border-2 border-(--accent)">×{count}</span>
          </div>
        ))}
      </div>
    </CamPanel>
  )
}
