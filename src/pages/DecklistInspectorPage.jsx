import { useState, useMemo } from 'react'
import { useCards } from '../hooks/useCards'
import { buildCardIndex } from '../lib/cardAnalysis'
import { INK_HEX } from '../lib/inkColors'
import { BUCKET_ORDER, BUCKET_LABEL, encodeDeckParam, buildBuckets, resolveDeckList, countCopies } from '../lib/decklistShared'
import { inkableCounts, costCurve, shareImageInput } from '../lib/decklistInspector'
import { deckInks } from '../lib/streamOverlay'
import { generateDecklistShareImage } from '../lib/decklistShareImage'
import { DecklistBuckets } from '../components/DecklistBuckets'
import { PieChart, BarChart, CostCurveChart } from '../components/decklistInspector/Charts'
import { ShareCardModal } from '../components/ShareCardModal'
import { PageHeader } from '../components/ui/PageHeader'
import { useToolUsed } from '../hooks/useToolUsed'

const SAMPLE = `4x Maui - Hero to All
4x Moana - Of Motunui
2x Elsa - Snow Queen
4x Be Prepared
2x Friends on the Other Side
4x Sail The Azurite Sea
3x Cinderella's Castle
4x Prince Phillip - Vanquisher of Foes`

const MAX_SELECTED = 4
const DECK_TEXT_KEY = 'decklistInspector.deckText'
const INKABLE_COLOR = '#329044'
const UNINKABLE_COLOR = '#97a3ae'

function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : raw
  } catch { return fallback }
}

function lsSet(key, value) {
  try { localStorage.setItem(key, value) } catch { /* noop */ }
}

function FullArtCard({ entry }) {
  const { card, name, count } = entry
  const img = card.images?.full || card.images?.thumbnail
  return (
    <div className="relative">
      {img ? (
        <img src={img} alt={name} className="w-full h-auto rounded-lg shadow-md" />
      ) : (
        <div className="w-full aspect-[2.5/3.5] rounded-lg bg-gray-100 flex items-center justify-center text-xs text-gray-400">
          No image
        </div>
      )}
      <p className="mt-1 text-center text-xs text-gray-500">×{count}</p>
    </div>
  )
}

export function DecklistInspectorPage() {
  const { cards, loading, error } = useCards()
  const [deckText, setDeckText] = useState(() => lsGet(DECK_TEXT_KEY, ''))
  const [editing, setEditing] = useState(() => !lsGet(DECK_TEXT_KEY, ''))
  const [selectedKeys, setSelectedKeys] = useState([])
  const [linkCopied, setLinkCopied] = useState(false)
  const [shareCard, setShareCard] = useState(null)

  function updateDeckText(value) {
    setDeckText(value)
    lsSet(DECK_TEXT_KEY, value)
  }

  function clearDeckText() {
    updateDeckText('')
    setSelectedKeys([])
    setEditing(true)
  }

  async function copyOverlayLink() {
    const url = `${window.location.origin}/decklist-inspector/overlay?deck=${encodeDeckParam(deckText)}`
    try {
      await navigator.clipboard.writeText(url)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    } catch { /* clipboard unavailable — noop */ }
  }

  const cardIndex = useMemo(() => buildCardIndex(cards), [cards])
  const entries = useMemo(() => resolveDeckList(deckText, cardIndex), [deckText, cardIndex])
  useToolUsed('/decklist-inspector', 'deck_loaded', entries.length > 0)

  const matchedEntries = useMemo(() => entries.filter(e => e.card), [entries])
  const unmatchedEntries = entries.filter(e => !e.card)
  const buckets = useMemo(() => buildBuckets(matchedEntries), [matchedEntries])
  const totalCards = countCopies(matchedEntries)

  const inkableStats = useMemo(() => {
    const { inkable, uninkable } = inkableCounts(matchedEntries)
    return [
      { label: 'Inkable', value: inkable, color: INKABLE_COLOR },
      { label: 'Uninkable', value: uninkable, color: UNINKABLE_COLOR },
    ]
  }, [matchedEntries])

  const typeStats = useMemo(() => BUCKET_ORDER.map(type => ({
    label: BUCKET_LABEL[type],
    value: countCopies(buckets[type]),
    color: INK_HEX.sapphire,
  })), [buckets])

  const curve = useMemo(() => costCurve(matchedEntries), [matchedEntries])

  async function openShareImage() {
    const inks = deckInks(matchedEntries)
    const input = shareImageInput(matchedEntries, inks)
    const canvas = await generateDecklistShareImage(input)
    setShareCard({
      canvas,
      imageUrl: canvas.toDataURL('image/jpeg', 0.92),
      filename: `${inks.join('-')}-decklist.jpg`,
      video: () => generateDecklistShareImage({ ...input, video: true }),
    })
  }

  const selected = selectedKeys.map(k => matchedEntries.find(e => e.key === k)).filter(Boolean)

  function toggleSelect(entry) {
    setSelectedKeys(prev => {
      if (prev.includes(entry.key)) return prev.filter(k => k !== entry.key)
      if (prev.length >= MAX_SELECTED) return prev
      return [...prev, entry.key]
    })
  }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Decklist Inspector"
        description={`Paste a decklist, browse it by card type and cost, then click up to ${MAX_SELECTED} cards to pin their full art for video / stream overlays.`}
      />

      {loading && <p className="text-sm text-gray-400">Loading card data…</p>}
      {error && <p className="text-sm text-red-600">Failed to load card data: {error}</p>}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left: decklist, ~25% */}
        <div className="lg:w-1/4 flex-shrink-0 space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-gray-700">Decklist</label>
              {totalCards > 0 && (
                <span className={`text-xs tabular-nums font-medium ${totalCards === 60 ? 'text-green-600' : 'text-amber-600'}`}>
                  {totalCards} cards
                </span>
              )}
            </div>
            {editing ? (
              <>
                <textarea
                  className="w-full h-40 border border-gray-200 rounded-lg px-3 py-2 text-xs font-mono text-gray-800 resize-none focus:outline-none focus:border-gray-500 placeholder-gray-300"
                  placeholder={SAMPLE}
                  value={deckText}
                  onChange={e => updateDeckText(e.target.value)}
                  spellCheck={false}
                />
                {deckText.trim() && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="text-xs font-medium text-gray-500 hover:text-gray-900 mt-1"
                  >
                    Done editing
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-medium text-gray-500 hover:text-gray-900 underline underline-offset-2"
                >
                  Edit list
                </button>
                <button
                  type="button"
                  onClick={clearDeckText}
                  className="text-xs font-medium text-gray-500 hover:text-gray-900 underline underline-offset-2"
                >
                  Clear
                </button>
              </div>
            )}
            {unmatchedEntries.length > 0 && (
              <p className="text-xs text-amber-600 mt-1">
                {unmatchedEntries.length} line{unmatchedEntries.length !== 1 ? 's' : ''} not matched to a card:{' '}
                {unmatchedEntries.map(e => e.name).join(', ')}
              </p>
            )}
          </div>

          {matchedEntries.length > 0 && (
            <div className="space-y-2.5">
              <DecklistBuckets buckets={buckets} selectedKeys={selectedKeys} onToggle={toggleSelect} />
            </div>
          )}

          {matchedEntries.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={copyOverlayLink}
                className="text-xs font-medium text-gray-500 hover:text-gray-900 underline underline-offset-2"
              >
                {linkCopied ? 'Link copied!' : 'Copy OBS overlay link'}
              </button>
              <button
                type="button"
                onClick={openShareImage}
                className="text-xs font-medium text-gray-500 hover:text-gray-900 underline underline-offset-2"
              >
                Share image
              </button>
            </div>
          )}
        </div>

        {/* Right: stats + full art, ~75% */}
        <div className="lg:w-3/4 space-y-6">
          {matchedEntries.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border border-gray-200 rounded-lg p-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
                  Inkable / Uninkable
                </h3>
                <PieChart data={inkableStats} />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
                  Card Type
                </h3>
                <BarChart data={typeStats} />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
                  Cost Curve
                </h3>
                <CostCurveChart buckets={curve.buckets} inks={curve.inks} />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">
                Selected Cards ({selected.length}/{MAX_SELECTED})
              </h3>
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedKeys([])}
                  className="text-xs font-medium text-gray-500 hover:text-gray-900"
                >
                  Clear
                </button>
              )}
            </div>
            {selected.length === 0 ? (
              <div className="border border-dashed border-gray-200 rounded-lg py-12 text-center text-sm text-gray-400">
                Click cards in the decklist to pin their full art here
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {selected.map(entry => (
                  <FullArtCard key={entry.key} entry={entry} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {shareCard && (
        <ShareCardModal
          shareCard={shareCard}
          onClose={() => setShareCard(null)}
          title="Share decklist"
          altText="Decklist share image"
          maxWidthClass="sm:max-w-2xl"
        />
      )}
    </div>
  )
}
