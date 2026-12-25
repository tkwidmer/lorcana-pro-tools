import { getEffectiveType } from '../../lib/coconutCardFilters'
import { cardImageUrl } from '../../lib/coconutDeck'
import { getCardLimit } from '../../lib/coconutFormat'

function QtyStepper({ qty, limit, onDecrement, onIncrement }) {
  return (
    <div className="flex items-center gap-1.5 flex-shrink-0">
      <button
        onClick={onDecrement}
        disabled={qty <= 0}
        className="w-6 h-6 text-xs border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
      >
        −
      </button>
      <span className="text-xs text-gray-500 w-10 text-center">{qty}/{limit}</span>
      <button
        onClick={onIncrement}
        disabled={qty >= limit}
        className="w-6 h-6 text-xs border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
      >
        +
      </button>
    </div>
  )
}

function ListRow({ card, imageUrl, stepper }) {
  return (
    <div className="flex items-center justify-between px-3 py-2 hover:bg-gray-50">
      <div className="min-w-0 mr-3 flex items-center gap-2">
        {imageUrl && <img src={imageUrl} alt="" className="w-8 aspect-[2.5/3.5] object-cover rounded flex-shrink-0" />}
        <div className="min-w-0">
          <div className="text-sm font-medium truncate">{card.fullName}</div>
          <div className="text-xs text-gray-400 truncate">
            {card.color} · {getEffectiveType(card)} · Cost {card.cost}{card.rarity ? ` · ${card.rarity}` : ''}
          </div>
        </div>
      </div>
      {stepper}
    </div>
  )
}

function GridTile({ card, imageUrl, stepper }) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden hover:border-gray-400 transition-colors flex flex-col">
      <div className="aspect-[2.5/3.5] bg-gray-100">
        {imageUrl && <img src={imageUrl} alt="" className="w-full h-full object-cover" />}
      </div>
      <div className="p-2 flex-1 flex flex-col">
        <div className="text-xs font-medium text-gray-900 truncate" title={card.fullName}>{card.fullName}</div>
        <div className="text-xs text-gray-400 truncate mb-2">
          {getEffectiveType(card)} · Cost {card.cost}
        </div>
        <div className="mt-auto flex justify-center">{stepper}</div>
      </div>
    </div>
  )
}

// The card browser's results as rows or tiles, each with its copies stepper.
// `deckQty` is Map<lowercase fullName, copies in the deck>.
export function CardResults({ cards, layout, coconutCard, deckQty, onAdd, onChangeQty }) {
  const Item = layout === 'list' ? ListRow : GridTile
  const items = cards.map(card => {
    const limit = getCardLimit(card, coconutCard)
    const qty = deckQty.get(card.fullName.toLowerCase()) ?? 0
    return (
      <Item
        key={card.fullName}
        card={card}
        imageUrl={cardImageUrl(card)}
        stepper={
          <QtyStepper
            qty={qty}
            limit={limit}
            onDecrement={() => onChangeQty(card.fullName, qty - 1)}
            onIncrement={() => { if (qty < limit) onAdd(card) }}
          />
        }
      />
    )
  })
  const empty = cards.length === 0 && (
    <div className="text-center text-gray-400 text-sm py-10">No cards match these filters.</div>
  )

  if (layout === 'list') {
    return (
      <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-[32rem] overflow-y-auto">
        {items}
        {empty}
      </div>
    )
  }
  return (
    <div className="max-h-[32rem] overflow-y-auto">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">{items}</div>
      {empty}
    </div>
  )
}
