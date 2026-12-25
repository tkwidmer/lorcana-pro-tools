import { useState, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getAllGamelogs, deleteGamelog, saveGamelog } from '../lib/gamelogHistory'
import { importGamesFromZip } from '../lib/gameImport'
import { downloadGameIds } from '../lib/exportGameIds'
import { decompressGzip, parseGamelog } from '../lib/parseGamelog'
import { fetchDecks, fetchPersonalStats, getToken, getTokens, subscribeTokens } from '../lib/duelsApi'
import { useCards } from '../hooks/useCards'
import { buildCardIdToName } from '../lib/cardIdResolver'
import { cardLinkIndex } from '../lib/cardPrintings'
import { getMyPlayerNum, enrichGame } from '../lib/analyticsAggregation'
import { filterGames, buildDeckStats, deckKey, summarizeRecord, decklistText } from '../lib/analyticsOverview'
import { GamesList } from '../components/analytics/GamesList'
import { AnalyticsFilters } from '../components/analytics/AnalyticsFilters'
import { DeckPicker } from '../components/analytics/DeckPicker'
import { LibraryStats, RecordStats } from '../components/analytics/OverviewStats'
import { PageSection } from '../components/analytics/PageSection'
import { Chevron } from '../components/analytics/Chevron'
import { MatchupMatrixView, OpponentMetagameView } from '../components/analytics/MatchupViews'
import { TurnDistributionView, WinRateTrendView, MMRTrendView, InkwellTrendView } from '../components/analytics/TrendCharts'
import { CardImpactView, CardImpactTrendView } from '../components/analytics/CardImpactViews'
import { DeckStats } from '../components/analytics/StatTables'
import { ChallengeStats } from '../components/analytics/ChallengeStats'
import { LeakReport } from '../components/analytics/LeakReport'
import { GamelogDetail } from '../components/analytics/GamelogDetail'
import { TurningPoints } from '../components/analytics/TurningPoints'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { trackUsage } from '../lib/usage'
import { readJson, writeJson } from '../lib/localJson'

const MY_NAME_KEY = 'lorcana_my_name'
const IMPORTED_GAMES_KEY = 'lorcana_imported_game_ids'
const NO_FILTERS = { date: null, excludeAfk: false, player: null, queue: null, myColors: null, oppColors: null }

const byNewest = (a, b) => (b.playedAt ?? b.savedAt) - (a.playedAt ?? a.savedAt)

function base64ToBuffer(base64) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

export function AnalyticsPage() {
  const [games, setGames] = useState([])
  const [loading, setLoading] = useState(false)
  const { state: navState } = useLocation()
  const [error, setError] = useState(navState?.importFailed
    ? `${navState.importFailed} gamelog${navState.importFailed === 1 ? '' : 's'} failed to import. Retry ${navState.importFailed === 1 ? 'it' : 'them'} from Match History.`
    : null)
  const [dragOver, setDragOver] = useState(false)
  const [importedIds, setImportedIds] = useState(() => new Set(readJson(IMPORTED_GAMES_KEY, [])))
  // Sections are open unless listed here; WAR trends start closed.
  const [closed, setClosed] = useState({ cardImpactTrend: true })
  const [filters, setFilters] = useState(NO_FILTERS)
  const [filterDeck, setFilterDeck] = useState(null)
  const [apiDeckNames, setApiDeckNames] = useState({})
  const [expandedDeckKey, setExpandedDeckKey] = useState(null)
  const [myName, setMyName] = useState(() => localStorage.getItem(MY_NAME_KEY) ?? '')
  const [nameInput, setNameInput] = useState(() => localStorage.getItem(MY_NAME_KEY) ?? '')
  const [activeId, setActiveId] = useState(null)
  const [deckVersionsByDeckId, setDeckVersionsByDeckId] = useState({})

  // Tokens load after sign-in resolves, so on a direct visit there is none at first render.
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const navigate = useNavigate()
  const { cards } = useCards()
  const cardHref = useMemo(() => {
    const index = cardLinkIndex(cards)
    return name => index.get(name) ?? null
  }, [cards])
  const cardIdToName = useMemo(() => buildCardIdToName(cards), [cards])

  useEffect(() => {
    loadGames()

    const pending = sessionStorage.getItem('lorcana_pending_gamelog')
    if (pending) {
      sessionStorage.removeItem('lorcana_pending_gamelog')
      try {
        const { base64, filename } = JSON.parse(pending)
        const buffer = base64ToBuffer(base64)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoading(true)
        processGzBuffer(buffer, filename).then(loadGames).catch(e => setError(e.message)).finally(() => setLoading(false))
      } catch (e) {
        setError(e.message)
      }
    }
  }, [])

  useEffect(() => {
    if (!hasToken) return
    fetchDecks()
      .then(data => {
        const names = {}
        for (const d of data.decks ?? []) names[d.id] = d.name
        setApiDeckNames(names)
      })
      .catch(() => {})
  }, [hasToken])

  async function loadGames() {
    const allGames = await getAllGamelogs()
    setGames([...allGames].sort(byNewest))
  }

  // One-off upgrade on read: records saved before the parser kept `plays` get it
  // from their raw logs and are written back, after the games have rendered.
  useEffect(() => {
    const stale = games.filter(g => !g.plays && g._rawLogs?.length)
    if (!stale.length) return
    Promise.all(stale.map(g => saveGamelog(g.id, { ...g, plays: parseGamelog(g.id, g._rawLogs).plays }, g._rawLogs)))
      .then(saved => {
        const byId = new Map(saved.map(g => [g.id, g]))
        setGames(prev => prev.map(g => byId.get(g.id) ?? g))
      })
      .catch(e => setError(`Failed to update stored games: ${e.message}`))
  }, [games])

  function rememberImported(ids) {
    setImportedIds(ids)
    writeJson(IMPORTED_GAMES_KEY, Array.from(ids))
  }

  async function processZipFile(file) {
    setLoading(true)
    setError(null)
    try {
      const { importedGames, errors } = await importGamesFromZip(file)
      if (importedGames.length > 0) {
        rememberImported(new Set([...importedIds, ...importedGames.map(g => g.id)]))
        await loadGames()
      }
      if (errors.length > 0) {
        setError(`Imported ${importedGames.length} games, but ${errors.length} files failed`)
      }
      return importedGames.length > 0
    } catch (e) {
      setError(`Failed to import zip: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  async function processGzBuffer(arrayBuffer, filename) {
    const text = await decompressGzip(arrayBuffer)
    const logs = JSON.parse(text)
    const id = filename.replace(/\.logs\.gz$/i, '').replace(/\.gz$/i, '') || crypto.randomUUID()
    const parsed = parseGamelog(id, logs)
    await saveGamelog(id, parsed, logs)
    setActiveId(id)
    return id
  }

  async function processGzFile(file) {
    setLoading(true)
    setError(null)
    try {
      const buf = await file.arrayBuffer()
      await processGzBuffer(buf, file.name)
      await loadGames()
      return true
    } catch (e) {
      setError(`Failed to import ${file.name}: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  async function processFiles(files) {
    let added = false
    for (const file of files) {
      if (file.name.endsWith('.zip')) {
        if (await processZipFile(file)) added = true
      } else if (file.name.endsWith('.gz')) {
        if (await processGzFile(file)) added = true
      }
    }
    if (added) trackUsage('tool_used', { tool: '/analytics', action: 'gamelogs_imported' })
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) processFiles(files)
  }

  function saveName(name) {
    const trimmed = name.trim()
    setMyName(trimmed)
    localStorage.setItem(MY_NAME_KEY, trimmed)
  }

  // Deletes the given games; `what` names them in a confirmation, and none is asked without it.
  async function deleteGames(doomed, what) {
    if (what && !window.confirm(`Delete all ${doomed.length} ${what}? This cannot be undone.`)) return
    for (const game of doomed) await deleteGamelog(game.id)
    const doomedIds = new Set(doomed.map(g => g.id))
    rememberImported(new Set([...importedIds].filter(id => !doomedIds.has(id))))
    if (doomedIds.has(activeId)) setActiveId(null)
    await loadGames()
  }

  function loadIntoInsights(deckStat) {
    if (!deckStat.latestDecklist?.length) return
    localStorage.setItem('drawOdds.deckText', decklistText(deckStat.latestDecklist, cardIdToName))
    navigate('/deck-insights')
  }

  // userId → display label for all tokens (used in game rows and player filter)
  const userIdToLabel = useMemo(() => {
    const map = {}
    for (const t of getTokens()) if (t.userId) map[t.userId] = t.username || t.label
    return map
  // eslint-disable-next-line react-hooks/exhaustive-deps -- getTokens() changes when the token store does
  }, [hasToken])

  // Player filter — derived from tokens whose userId matches games in the library
  const playerOptions = useMemo(() => {
    const gameUserIds = new Set(games.map(g => g.userId).filter(Boolean))
    if (gameUserIds.size < 2) return []
    return getTokens()
      .filter(t => t.userId && gameUserIds.has(t.userId))
      .map(t => ({ userId: t.userId, label: t.username || t.label }))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- getTokens() changes when the token store does
  }, [games, hasToken])

  const { games: colorFilteredGames, ...filterOptions } = filterGames(games, filters)
  const deckStats = buildDeckStats(colorFilteredGames, apiDeckNames)
  const filteredGames = filterDeck
    ? colorFilteredGames.filter(g => deckKey(g) === filterDeck)
    : colorFilteredGames

  // Only a real duels.ink deck_id (not the local decklist-fingerprint fallback) can be
  // looked up against the personal-stats API for authoritative per-version card lists.
  const selectedDeckId = filterDeck && filteredGames.some(g => g.deck_id === filterDeck) ? filterDeck : null
  const deckVersions = selectedDeckId ? deckVersionsByDeckId[selectedDeckId] : null

  useEffect(() => {
    if (!selectedDeckId || !hasToken || deckVersionsByDeckId[selectedDeckId]) return
    fetchPersonalStats({ deckId: selectedDeckId })
      .then(data => setDeckVersionsByDeckId(prev => ({ ...prev, [selectedDeckId]: data.deckVersions ?? [] })))
      .catch(() => setDeckVersionsByDeckId(prev => ({ ...prev, [selectedDeckId]: [] })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDeckId, hasToken])

  const importedGames = filteredGames.filter(g => importedIds.has(g.id))
  const personalGames = filteredGames.filter(g => !importedIds.has(g.id))

  // Games whose side is known, by stored myPlayerNum or the name above. Every
  // win rate on the page reads these, so they all resolve "my side" one way.
  const enrichedGames = filteredGames.flatMap(g => { const e = enrichGame(g, myName); return e ? [e] : [] })
  const activeGamelog = games.find(g => g.id === activeId) ?? null
  const activeMyPlayerNum = activeGamelog ? (activeGamelog.myPlayerNum ?? getMyPlayerNum(activeGamelog, myName)) : null

  const section = key => ({ open: !closed[key], onToggle: () => setClosed(c => ({ ...c, [key]: !c[key] })) })
  const aggregated = `Aggregated across ${enrichedGames.length} games`

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Analytics"
        description="Import your games (or teammates' shared exports) for personal and team-wide analytics."
      />

      <div
        onDrop={handleDrop}
        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors mb-6 ${dragOver ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-400'}`}
      >
        <label className="cursor-pointer flex flex-col items-center gap-2">
          <input
            type="file"
            accept=".zip,.gz"
            multiple
            className="sr-only"
            onChange={e => {
              const files = Array.from(e.target.files ?? [])
              if (files.length) processFiles(files)
              e.target.value = ''
            }}
          />
          <span className="text-sm text-gray-600">Drop a .zip game export or .logs.gz gamelog here, or click to upload</span>
          <span className="text-xs text-gray-400">.zip = shared team exports (export from the Personal/Imported lists below) · .logs.gz = a single raw gamelog</span>
        </label>
      </div>

      {loading && <div className="mb-4 text-sm text-gray-500">Processing files…</div>}
      {error && <div className="mb-4 text-sm text-red-600">{error}</div>}

      {/* Player name setting — only needed for .logs.gz files without myPlayerNum metadata */}
      {games.some(g => g.myPlayerNum == null) && (
        <div className="mb-5">
          <div className="flex items-center gap-3 flex-wrap">
            <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Your player name:</label>
            <Input
              type="text"
              value={nameInput}
              onChange={e => setNameInput(e.target.value)}
              onBlur={() => saveName(nameInput)}
              onKeyDown={e => { if (e.key === 'Enter') { saveName(nameInput); e.currentTarget.blur() } }}
              placeholder="e.g. Teagan"
              className="flex-1 min-w-48"
            />
          </div>
          <p className="text-xs text-gray-400 mt-1.5">
            Only needed to identify your side of games imported as raw <span className="font-medium">.logs.gz files</span>. Games from Match History or a team .zip export already know which side is you.
          </p>
        </div>
      )}

      <AnalyticsFilters
        hasGames={games.length > 0}
        filters={filters}
        options={filterOptions}
        playerOptions={playerOptions}
        onChange={(key, value) => setFilters(f => ({ ...f, [key]: value }))}
      />

      {deckStats.length > 1 && (
        <DeckPicker
          deckStats={deckStats}
          selectedKey={filterDeck}
          expandedKey={expandedDeckKey}
          cardIdToName={cardIdToName}
          onSelect={setFilterDeck}
          onExpand={setExpandedDeckKey}
          onLoadInsights={loadIntoInsights}
        />
      )}

      {filteredGames.length > 0 && <LibraryStats games={filteredGames} importedCount={importedGames.length} />}
      {enrichedGames.length > 0 && <RecordStats record={summarizeRecord(enrichedGames)} />}

      {filteredGames.length > 0 && (
        <>
          <PageSection title="Turn Distribution" {...section('turnDist')}>
            <TurnDistributionView games={filteredGames} />
          </PageSection>
          <PageSection title="Inkwell & Turns Trend" {...section('inkwellTrend')}>
            <InkwellTrendView games={filteredGames} />
          </PageSection>
          <PageSection title="Win Rate Trend" {...section('trend')}>
            <WinRateTrendView games={filteredGames} />
          </PageSection>
          <PageSection title="MMR Trend" {...section('mmrTrend')}>
            <MMRTrendView games={filteredGames} />
          </PageSection>
          <PageSection title="Opponent Metagame" {...section('metagame')}>
            <OpponentMetagameView games={filteredGames} />
          </PageSection>
          <PageSection title="Matchup Matrix" {...section('matchup')}>
            <MatchupMatrixView games={filteredGames} />
          </PageSection>
        </>
      )}

      {enrichedGames.length > 0 && (
        <>
          <PageSection title="Turning Points" {...section('turningPoints')}>
            <TurningPoints games={enrichedGames} />
          </PageSection>
          <PageSection title="Card Impact (WAR)" {...section('cardImpact')}>
            <CardImpactView games={enrichedGames} deckSelected={filterDeck != null} deckVersions={deckVersions} hasToken={hasToken} />
            {filterDeck != null && (
              <div className="mt-6">
                <button
                  onClick={section('cardImpactTrend').onToggle}
                  className="w-full flex items-center justify-between py-2 border-b border-gray-200 hover:border-gray-400 transition-colors group"
                >
                  <span className="text-sm font-bold text-gray-700 group-hover:text-gray-900 transition-colors">WAR Trends Over Time</span>
                  <Chevron open={!closed.cardImpactTrend} />
                </button>
                {!closed.cardImpactTrend && (
                  <div className="mt-4">
                    <CardImpactTrendView games={enrichedGames} deckVersions={deckVersions} />
                  </div>
                )}
              </div>
            )}
          </PageSection>

          {/* Leaks, per-card stats and challenge stats. Win rates live in the record tiles
              above and matchup win rates in Opponent Metagame / Matchup Matrix. */}
          <div className="mt-2">
            <LeakReport enrichedGames={enrichedGames} />
            {enrichedGames.length > 1 && (
              <>
                <DeckStats cardHref={cardHref} filteredGames={enrichedGames} subtitle={aggregated} />
                <ChallengeStats cardHref={cardHref} filteredGames={enrichedGames} subtitle={aggregated} />
              </>
            )}
          </div>
        </>
      )}

      {/* Single-game drilldown: click a game in the lists below to open it */}
      {activeGamelog && (
        <div className="mb-4">
          <div className="flex items-center justify-between py-3 border-b-2 border-gray-900">
            <span className="font-display text-xl font-medium uppercase tracking-wide text-gray-900">Game Detail</span>
            <button onClick={() => setActiveId(null)} className="text-xs text-gray-400 hover:text-gray-700">✕ Close</button>
          </div>
          <GamelogDetail gamelog={activeGamelog} myPlayerNum={activeMyPlayerNum} myName={myName} />
        </div>
      )}

      {importedGames.length > 0 && (
        <PageSection
          title={<>Imported Games ({importedGames.length})</>}
          {...section('imported')}
          actions={<Button variant="danger" size="sm" onClick={() => deleteGames(games.filter(g => importedIds.has(g.id)), 'imported games')}>Clear</Button>}
        >
          <GamesList games={importedGames} userIdToLabel={userIdToLabel} activeId={activeId} onSelect={setActiveId} onDelete={id => deleteGames([{ id }])} />
        </PageSection>
      )}

      {personalGames.length > 0 && (
        <PageSection
          title={<>Personal Games ({personalGames.length})</>}
          {...section('personal')}
          actions={(
            <>
              <Button variant="quiet" size="sm" onClick={() => downloadGameIds([], games.map(g => g.id))}>Export IDs</Button>
              <Button variant="danger" size="sm" onClick={() => deleteGames(games, 'games')}>Clear all</Button>
              <Button variant="danger" size="sm" onClick={() => deleteGames(games.filter(g => !importedIds.has(g.id)), 'personal games')}>Clear</Button>
            </>
          )}
        >
          <GamesList games={personalGames} userIdToLabel={userIdToLabel} activeId={activeId} onSelect={setActiveId} onDelete={id => deleteGames([{ id }])} />
        </PageSection>
      )}

      {games.length === 0 && !loading && (
        <div className="text-center py-12 text-gray-400 text-sm">
          No games yet. Import a .zip game export to get started.
        </div>
      )}
    </div>
  )
}
