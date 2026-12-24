import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useCards } from '../hooks/useCards'
import { useTransparentBackground } from '../hooks/useTransparentBackground'
import { buildCardIndex } from '../lib/cardAnalysis'
import { decodeDeckParam, buildBuckets, matchDeckList } from '../lib/decklistShared'
import { DecklistBuckets } from '../components/DecklistBuckets'

// A chrome-less, read-only render of a decklist meant to be added as an OBS
// Browser Source and cropped into a stream scene. Unlike DecklistInspectorPage
// it carries no local state: the deck comes entirely from the `deck` URL
// param, since a Browser Source has its own isolated storage separate from
// the tab the deck was copied from. It's also unguarded (see App.jsx) — a
// Browser Source has no Supabase session, and this view exposes no account
// data, only whatever decklist is encoded in the link.
export function DecklistOverlayPage() {
  const { cards } = useCards()
  const [searchParams] = useSearchParams()
  const deckText = decodeDeckParam(searchParams.get('deck') ?? '') ?? ''

  useTransparentBackground()

  const cardIndex = useMemo(() => buildCardIndex(cards), [cards])
  const matchedEntries = useMemo(() => matchDeckList(deckText, cardIndex), [deckText, cardIndex])
  const buckets = useMemo(() => buildBuckets(matchedEntries), [matchedEntries])

  return (
    <div className="w-[340px] px-3 py-3 space-y-2.5">
      <DecklistBuckets buckets={buckets} />
    </div>
  )
}
