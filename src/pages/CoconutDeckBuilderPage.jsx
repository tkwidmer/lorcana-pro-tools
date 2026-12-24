import { useState, useEffect, useMemo, useCallback } from 'react'
import { useCards } from '../hooks/useCards'
import { getCoconutCard } from '../lib/coconutCards'
import { indexByFullName, newDeck } from '../lib/coconutDeck'
import { getDeck, getAllDecks, deleteDeck } from '../lib/coconutDecks'
import { BuildView } from '../components/coconut/BuildView'
import { DeckListView } from '../components/coconut/DeckListView'
import { PickCoconutCardView } from '../components/coconut/PickCoconutCardView'
import { PickInksView } from '../components/coconut/PickInksView'

// The [Format Coconut] deck builder: the saved decks, then for a new one pick
// a Coconut card, pick inks, build. This page owns which step is showing and
// the saved-deck list; each step is a view in components/coconut/.
export function CoconutDeckBuilderPage() {
  const { cards, loading: cardsLoading, error: cardsError } = useCards()
  const [view, setView] = useState('list')
  const [decks, setDecks] = useState([])
  const [decksLoading, setDecksLoading] = useState(true)
  const [draftCoconutId, setDraftCoconutId] = useState(null)
  const [activeDeck, setActiveDeck] = useState(null)

  const cardsByFullName = useMemo(() => indexByFullName(cards), [cards])

  const refreshDecks = useCallback(async () => {
    const all = await getAllDecks()
    setDecks(all)
    setDecksLoading(false)
  }, [])

  useEffect(() => { refreshDecks() }, [refreshDecks]) // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch on mount

  const handlePickCoconut = (id) => {
    setDraftCoconutId(id)
    setView('pick-inks')
  }

  const handleConfirmInks = (inks) => {
    setActiveDeck(newDeck({
      id: crypto.randomUUID(),
      coconutCard: getCoconutCard(draftCoconutId),
      inks,
      cardsByFullName,
      now: Date.now(),
    }))
    setView('build')
  }

  const handleOpen = async (id) => {
    const deck = await getDeck(id)
    if (deck) {
      setActiveDeck(deck)
      setView('build')
    }
  }

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete deck "${name}"? This cannot be undone.`)) return
    await deleteDeck(id)
    refreshDecks()
  }

  const handleBack = () => {
    setActiveDeck(null)
    setDraftCoconutId(null)
    setView('list')
    refreshDecks()
  }

  if (cardsError) {
    return (
      <div className="w-full px-6 py-8">
        <div className="text-sm text-red-500 border border-red-200 rounded px-4 py-2 bg-white">{cardsError}</div>
      </div>
    )
  }

  if (view === 'pick-coconut') {
    return <PickCoconutCardView onPick={handlePickCoconut} onCancel={handleBack} />
  }

  if (view === 'pick-inks' && draftCoconutId) {
    return (
      <PickInksView
        coconutCard={getCoconutCard(draftCoconutId)}
        onConfirm={handleConfirmInks}
        onCancel={() => setView('pick-coconut')}
      />
    )
  }

  if (view === 'build' && activeDeck) {
    if (cardsLoading) {
      return <div className="w-full px-6 py-8 text-sm text-gray-400">Loading card data…</div>
    }
    return <BuildView key={activeDeck.id} initialDeck={activeDeck} cards={cards} onBack={handleBack} />
  }

  return (
    <DeckListView
      decks={decks}
      loading={decksLoading}
      cardsLoading={cardsLoading}
      onNew={() => setView('pick-coconut')}
      onOpen={handleOpen}
      onDelete={handleDelete}
    />
  )
}
