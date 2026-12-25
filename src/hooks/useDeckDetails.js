import { useEffect, useRef, useState } from 'react'
import { fetchDeck } from '../lib/duelsApi'
import { readDeckDetails, cacheDeckDetail, getDeletedDeckIds, markDeckDeleted } from '../lib/matchHistoryStore'

// Each deck's current list on duels.ink, fetched once per deck id in the
// background: deckId → { status: 'loading' | 'loaded' | 'deleted' | 'error', deck }.
// Loaded lists are cached in localStorage and a 404 is remembered, so a deleted
// deck is not asked for again.
export function useDeckDetails(deckStats) {
  const [details, setDetails] = useState(() =>
    Object.fromEntries(Object.entries(readDeckDetails()).map(([id, deck]) => [id, { status: 'loaded', deck }]))
  )
  const fetched = useRef(new Set())

  useEffect(() => {
    const set = (deckId, status, deck = null) => setDetails(prev => ({ ...prev, [deckId]: { status, deck } }))
    const deletedIds = getDeletedDeckIds()
    for (const { deckId } of deckStats) {
      if (!deckId || fetched.current.has(deckId)) continue
      // Marked before either branch: deckStats is a new array every render, so
      // this effect runs every render and must set state once per deck.
      fetched.current.add(deckId)
      if (deletedIds.has(deckId)) {
        set(deckId, 'deleted')
        continue
      }
      set(deckId, 'loading')
      fetchDeck(deckId)
        .then(data => {
          set(deckId, 'loaded', data.deck)
          if (data.deck) cacheDeckDetail(deckId, data.deck)
        })
        .catch(err => {
          if (err?.status === 404) markDeckDeleted(deckId)
          set(deckId, err?.status === 404 ? 'deleted' : 'error')
        })
    }
  }, [deckStats])

  return details
}
