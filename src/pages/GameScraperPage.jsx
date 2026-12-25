import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { buildCardLookup, mergeLogs, parseLiveGame } from '../lib/liveGame'
import { saveGame } from '../lib/scoutedGames'
import { GameView } from '../components/GameView'
import { BookmarkletPanel } from '../components/gameScraper/BookmarkletPanel'
import { RawPayloadInspector } from '../components/gameScraper/RawPayloadInspector'
import { PageHeader } from '../components/ui/PageHeader'

// Card lookup from LorcanaJSON, fetched once per page load.
let cardDataCache = null
async function loadCardData() {
  if (cardDataCache) return cardDataCache
  try {
    const res = await fetch('/api/cards')
    if (!res.ok) return { byId: {}, byName: {} }
    const data = await res.json()
    cardDataCache = buildCardLookup(data.cards ?? [])
    return cardDataCache
  } catch (e) {
    console.error('Failed to load card data:', e)
    return { byId: {}, byName: {} }
  }
}

function ExtensionPanel({ active }) {
  return (
    <p className="mt-2 text-xs text-gray-600 flex items-center gap-2">
      <span>
        The <Link to="/extension" className="underline font-medium">InkbornForge Chrome extension</Link> captures
        any duels.ink spectate page automatically.
      </span>
      {active && <span className="inline-block bg-green-100 text-green-700 text-xs px-1.5 py-0.5 rounded-full">● Connected</span>}
    </p>
  )
}

export function GameScraperPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeUuid, setActiveUuid] = useState(null)
  const [activeGames, setActiveGames] = useState({}) // uuid → { game, uuid, timestamp }
  const [rawGame, setRawGame] = useState(null)
  const [gameData, setGameData] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)
  const [cardLookup, setCardLookup] = useState({ byId: {}, byName: {} })
  const [extensionActive, setExtensionActive] = useState(false)
  const bookmarkletLogsRef = useRef({}) // uuid → accumulated logs (legacy bookmarklet protocol)

  useEffect(() => {
    const paramUuid = searchParams.get('uuid')
    if (paramUuid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveUuid(paramUuid)
      setSearchParams({}, { replace: true })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadCardData().then(lookup => setCardLookup(lookup))
  }, [])

  // Re-parse when cardLookup populates or selected game changes
  useEffect(() => {
    if (!rawGame) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGameData(parseLiveGame(rawGame.game, cardLookup))
  }, [rawGame, cardLookup])

  useEffect(() => {
    const handler = (event) => {
      // Extension: full active-games map (new protocol)
      if (event.data?.type === 'lorcana_active_games' && event.data?.games) {
        const games = event.data.games
        setExtensionActive(true)
        setActiveGames(games)

        // Auto-select: keep current selection if still live, else pick most recent
        setActiveUuid(prev => {
          const pick = prev && games[prev] ? prev
            : Object.values(games).sort((a, b) => b.timestamp - a.timestamp)[0]?.uuid ?? null
          return pick
        })
      }
      // Bookmarklet: single-game legacy protocol
      if (event.data?.type === 'lorcana_game_data' && event.data?.game) {
        const incomingUuid = event.data.uuid ?? `bookmarklet-${Date.now()}`
        setExtensionActive(true)
        const prevLogs = bookmarkletLogsRef.current[incomingUuid] ?? []
        const mergedLogs = mergeLogs(prevLogs, event.data.game.logs ?? [])
        bookmarkletLogsRef.current[incomingUuid] = mergedLogs
        const mergedGame = { ...event.data.game, logs: mergedLogs }
        setActiveGames(prev => ({
          ...prev,
          [incomingUuid]: { game: mergedGame, uuid: incomingUuid, timestamp: Date.now() },
        }))
        setActiveUuid(incomingUuid)
        setLastUpdated(new Date())
        const parsed = parseLiveGame(mergedGame, cardLookup)
        saveGame(incomingUuid, parsed).catch(e => console.error('Failed to save game:', e))
      }
    }
    window.addEventListener('message', handler)
    if (window.opener) window.opener.postMessage({ type: 'lorcana_ready' }, '*')
    return () => window.removeEventListener('message', handler)
  }, [cardLookup])

  // When the selected UUID or games map changes, update displayed game
  useEffect(() => {
    if (!activeUuid || !activeGames[activeUuid]) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRawGame({ game: activeGames[activeUuid].game, uuid: activeUuid })
    setLastUpdated(new Date(activeGames[activeUuid].timestamp))
  }, [activeUuid, activeGames])

  useEffect(() => {
    window.__gameData = gameData
  }, [gameData])

  const gameList = Object.values(activeGames).sort((a, b) => b.timestamp - a.timestamp)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader title="Game Scraper" description="Open a duels.ink spectate tab to view live game state." />

      <ExtensionPanel active={extensionActive} />
      <BookmarkletPanel uuid={activeUuid} />

      {gameList.length > 1 && (
        <div className="flex gap-2 my-4 flex-wrap">
          {gameList.map(({ uuid, game }) => {
            const g = parseLiveGame(game, cardLookup)
            const label = g.p1Name && g.p2Name ? `${g.p1Name} vs ${g.p2Name}` : uuid.slice(0, 8)
            const isActive = uuid === activeUuid
            return (
              <button
                key={uuid}
                onClick={() => setActiveUuid(uuid)}
                className={`text-xs px-3 py-1.5 rounded border transition-colors ${
                  isActive
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-700 border-gray-300 hover:border-gray-900'
                }`}
              >
                {label}
                {g.winner == null && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-green-400 align-middle" title="Live" />}
              </button>
            )
          })}
        </div>
      )}

      {gameData && <GameView game={gameData} lastUpdated={lastUpdated} uuid={activeUuid} />}

      {activeUuid && activeGames[activeUuid] && (
        <RawPayloadInspector entry={activeGames[activeUuid]} />
      )}

      {!gameData && (
        <div className="text-center py-12 text-gray-400">
          <div className="text-sm">
            {extensionActive
              ? 'Extension connected. Open a duels.ink spectate page to load a game.'
              : 'Waiting for game data… open a duels.ink spectate page with the extension installed.'}
          </div>
        </div>
      )}
    </div>
  )
}
