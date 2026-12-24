import { useState, useMemo } from 'react'
import { coconutCardImageUrl, coconutDisplayName } from '../../lib/coconutCards'
import { TYPE_ORDER } from '../../lib/coconutCardFilters'
import { cardImageUrl, countCards, groupByType } from '../../lib/coconutDeck'
import { getCardLimit, MIN_DECK_SIZE } from '../../lib/coconutFormat'

const MAX_ISSUES = 8
const PREVIEW_WIDTH = 192
const PREVIEW_HEIGHT = Math.round(PREVIEW_WIDTH * 3.5 / 2.5)

// Preview image + last cursor position; fixed-positioned so it floats above
// everything and never gets clipped by the sidebar's own scroll container.
function HoverCardPreview({ preview }) {
  if (!preview) return null
  const left = preview.x > window.innerWidth / 2 ? preview.x - PREVIEW_WIDTH - 16 : preview.x + 16
  const top = Math.min(Math.max(preview.y - PREVIEW_HEIGHT / 2, 8), window.innerHeight - PREVIEW_HEIGHT - 8)
  return (
    <div className="fixed z-50 pointer-events-none" style={{ left, top }}>
      <img
        src={preview.imageUrl}
        alt=""
        className="rounded-lg shadow-xl border border-gray-200 bg-white"
        style={{ width: PREVIEW_WIDTH, aspectRatio: '2.5 / 3.5', objectFit: 'cover' }}
      />
    </div>
  )
}

function DeckCardRow({ entry, limit, imageUrl, onChangeQty, onHover }) {
  return (
    <div
      className="flex items-center justify-between py-1.5 border-b border-gray-100 last:border-0"
      onMouseMove={imageUrl ? e => onHover({ imageUrl, x: e.clientX, y: e.clientY }) : undefined}
      onMouseLeave={() => onHover(null)}
    >
      <div className="min-w-0 flex items-center gap-2">
        <span className="text-xs text-gray-400 w-6 text-right flex-shrink-0">{entry.qty}×</span>
        <span className="text-sm text-gray-900 truncate">{entry.fullName}</span>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        {limit > 1 ? (
          <>
            <button
              onClick={() => onChangeQty(entry.fullName, entry.qty - 1)}
              className="w-6 h-6 text-xs border border-gray-300 rounded hover:bg-gray-100"
            >
              −
            </button>
            <button
              onClick={() => onChangeQty(entry.fullName, entry.qty + 1)}
              disabled={entry.qty >= limit}
              className="w-6 h-6 text-xs border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              +
            </button>
          </>
        ) : (
          <button onClick={() => onChangeQty(entry.fullName, 0)} className="text-xs text-gray-400 hover:text-red-600">
            Remove
          </button>
        )}
      </div>
    </div>
  )
}

// Beside the browser: the Coconut card and its ability, whether the deck is
// legal yet, and the deck's cards by type with a hover preview of each.
export function DeckSidebar({ deck, coconutCard, validity, cardsByFullName, onChangeQty }) {
  const [hoverPreview, setHoverPreview] = useState(null)
  const grouped = useMemo(() => groupByType(deck.cards), [deck.cards])

  return (
    <div className="lg:sticky lg:top-6 space-y-4">
      <HoverCardPreview preview={hoverPreview} />
      <div className="border border-gray-200 rounded-lg bg-white p-4">
        <img src={coconutCardImageUrl(coconutCard.id)} alt="" className="w-40 mx-auto aspect-[2.5/3.5] object-cover rounded mb-3" />
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          {coconutDisplayName(coconutCard)}
        </p>
        <p className="text-sm text-gray-700 whitespace-pre-line">{coconutCard.ability}</p>
      </div>

      <div className={`text-sm rounded-lg px-4 py-3 border ${
        validity.isValid ? 'bg-green-50 text-green-800 border-green-200' : 'bg-amber-50 text-amber-800 border-amber-200'
      }`}>
        <p className="font-medium mb-1">
          {validity.totalCount} / {MIN_DECK_SIZE}+ cards{validity.isValid ? ' · deck is legal' : ''}
        </p>
        {validity.issues.length > 0 && (
          <ul className="list-disc list-inside space-y-0.5">
            {validity.issues.slice(0, MAX_ISSUES).map((issue, i) => <li key={i}>{issue}</li>)}
            {validity.issues.length > MAX_ISSUES && <li>…and {validity.issues.length - MAX_ISSUES} more</li>}
          </ul>
        )}
      </div>

      <div className="border border-gray-200 rounded-lg bg-white p-4 max-h-[36rem] overflow-y-auto">
        {deck.cards.length === 0 ? (
          <div className="text-center text-gray-400 text-sm py-8">
            Add cards from the browser to build your deck.
          </div>
        ) : (
          <div className="space-y-4">
            {TYPE_ORDER.filter(t => grouped[t]?.length).map(type => (
              <div key={type}>
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                  {type} ({countCards(grouped[type])})
                </h3>
                <div>
                  {grouped[type].map(entry => (
                    <DeckCardRow
                      key={entry.fullName}
                      entry={entry}
                      limit={getCardLimit(entry, coconutCard)}
                      imageUrl={cardImageUrl(cardsByFullName.get(entry.fullName.toLowerCase()))}
                      onChangeQty={onChangeQty}
                      onHover={setHoverPreview}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
