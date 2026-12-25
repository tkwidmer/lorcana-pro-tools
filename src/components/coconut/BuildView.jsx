import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { getCoconutCard, coconutDisplayName } from '../../lib/coconutCards'
import { addCard, setCardQty, indexByFullName } from '../../lib/coconutDeck'
import { saveDeck } from '../../lib/coconutDecks'
import { validateDeck } from '../../lib/coconutFormat'
import { generateCoconutDeckShareImage, shareImageInput, shareImageFilename } from '../../lib/coconutShareImage'
import { ShareCardModal } from '../ShareCardModal'
import { CardBrowser } from './CardBrowser'
import { DecklistModal } from './DecklistModal'
import { DeckOverview } from './DeckOverview'
import { DeckSidebar } from './DeckSidebar'
import { InkIcon } from './InkIcon'
import { segmentTone } from './toggleStyles'

const SAVE_DELAY_MS = 400
const MAIN_VIEWS = [['browse', 'Card Browser'], ['deck', 'View Deck']]
const ACTION_BUTTON = 'text-xs font-medium px-3 py-1.5 rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 transition-colors'

// Step 3: the deck itself. Holds the deck being edited, autosaves it, and
// lays out the browser (or the deck overview) beside the sidebar.
export function BuildView({ initialDeck, cards, onBack }) {
  const [deck, setDeck] = useState(initialDeck)
  const [savedAt, setSavedAt] = useState(null)
  const saveTimer = useRef(null)
  const [mainView, setMainView] = useState('browse')
  const [shareCard, setShareCard] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [decklistModalOpen, setDecklistModalOpen] = useState(false)

  const coconutCard = getCoconutCard(deck.coconutCardId)
  const cardsByFullName = useMemo(() => indexByFullName(cards), [cards])

  useEffect(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveDeck(deck).then(() => setSavedAt(Date.now()))
    }, SAVE_DELAY_MS)
    return () => clearTimeout(saveTimer.current)
  }, [deck])

  const handleExport = useCallback(async () => {
    setExporting(true)
    try {
      const input = shareImageInput(deck, coconutCard, cardsByFullName)
      const canvas = await generateCoconutDeckShareImage(input)
      setShareCard({
        canvas,
        imageUrl: canvas.toDataURL('image/jpeg', 0.92),
        filename: shareImageFilename(deck.name),
        video: () => generateCoconutDeckShareImage({ ...input, video: true }),
      })
    } finally {
      setExporting(false)
    }
  }, [deck, coconutCard, cardsByFullName])

  const handleImportDecklist = useCallback((result) => {
    setDeck(prev => ({
      ...prev,
      name: result.deckName ?? prev.name,
      coconutCardId: result.coconutCard.id,
      inks: result.inks,
      cards: result.entries,
    }))
  }, [])

  const handleAdd = useCallback((card) => {
    setDeck(prev => ({ ...prev, cards: addCard(prev.cards, card, coconutCard) }))
  }, [coconutCard])

  const handleChangeQty = useCallback((fullName, qty) => {
    setDeck(prev => ({ ...prev, cards: setCardQty(prev.cards, fullName, qty, coconutCard) }))
  }, [coconutCard])

  const validity = useMemo(
    () => validateDeck(deck.cards, coconutCard, deck.inks),
    [deck.cards, coconutCard, deck.inks]
  )

  if (!coconutCard) {
    return (
      <div className="w-full px-6 py-8 text-sm text-red-500">
        This deck's Coconut card could not be found.
      </div>
    )
  }

  return (
    <div className="w-full px-6 py-8">
      {shareCard && (
        <ShareCardModal
          shareCard={shareCard}
          onClose={() => setShareCard(null)}
          title="Share deck"
          altText="Deck share card"
          shareTitle="My Coconut Deck"
          maxWidthClass="sm:max-w-md"
        />
      )}
      {decklistModalOpen && (
        <DecklistModal
          deck={deck}
          coconutCard={coconutCard}
          cardsByFullName={cardsByFullName}
          onImport={handleImportDecklist}
          onClose={() => setDecklistModalOpen(false)}
        />
      )}

      <button onClick={onBack} className="text-sm text-gray-400 hover:text-gray-700 underline mb-4">
        ← All decks
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4 mb-2">
        <input
          value={deck.name}
          onChange={e => setDeck(prev => ({ ...prev, name: e.target.value }))}
          className="text-2xl font-bold tracking-tight text-gray-900 border-b border-transparent hover:border-gray-300 focus:border-gray-500 focus:outline-none bg-transparent min-w-0"
        />
        <span className="text-xs text-gray-400 whitespace-nowrap">{savedAt ? 'Saved' : ''}</span>
      </div>

      <div className="flex items-center gap-2 mb-6">
        {deck.inks.map(ink => <InkIcon key={ink} ink={ink} size={18} />)}
        <span className="text-sm text-gray-500 ml-1">Built around {coconutDisplayName(coconutCard)}</span>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <div className="flex border border-gray-300 rounded overflow-hidden text-xs">
          {MAIN_VIEWS.map(([value, label]) => (
            <button
              key={value}
              onClick={() => setMainView(value)}
              className={`px-3 py-1.5 font-medium transition-colors ${segmentTone(mainView === value)}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button onClick={() => setDecklistModalOpen(true)} className={`ml-auto ${ACTION_BUTTON}`}>
          Copy / Import List
        </button>
        <button onClick={handleExport} disabled={exporting} className={`${ACTION_BUTTON} disabled:opacity-50`}>
          {exporting ? 'Generating…' : 'Export / Share Deck'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div>
          {mainView === 'browse' ? (
            <CardBrowser
              cards={cards}
              coconutCard={coconutCard}
              lockedInks={deck.inks}
              deckEntries={deck.cards}
              onAdd={handleAdd}
              onChangeQty={handleChangeQty}
            />
          ) : (
            <DeckOverview deck={deck} cardsByFullName={cardsByFullName} />
          )}
        </div>

        <DeckSidebar
          deck={deck}
          coconutCard={coconutCard}
          validity={validity}
          cardsByFullName={cardsByFullName}
          onChangeQty={handleChangeQty}
        />
      </div>
    </div>
  )
}
