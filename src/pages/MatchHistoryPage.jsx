import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getToken, getTokens, getActiveTokenId, setTokenUserId, fetchMatchHistory, fetchGamelogBuffer, fetchDecks } from '../lib/duelsApi'
import { activeToken } from '../lib/duelsTokens'
import { importGamelog } from '../lib/gamelogImport'
import {
  NO_FILTERS, applyFilters, canImportGamelog, deckInsightsText, gamelogMeta, mergeDeckNames,
  retryRateLimited, selectionSummary, toggleSelection,
} from '../lib/matchHistory'
import { readDeckNames, saveDeckNames, readMyName } from '../lib/matchHistoryStore'
import { buildCardIdToName } from '../lib/cardIdResolver'
import { useCards } from '../hooks/useCards'
import { useDeckDetails } from '../hooks/useDeckDetails'
import { useToolUsed } from '../hooks/useToolUsed'
import { trackUsage } from '../lib/usage'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { SessionInsights } from '../components/SessionInsights'
import { BulkActionBar, BulkProgress } from '../components/matchHistory/BulkBar'
import { DeckStats } from '../components/matchHistory/DeckStats'
import { MatchFilters } from '../components/matchHistory/MatchFilters'
import { MatchTable } from '../components/matchHistory/MatchTable'

const IMPORTING = 'Importing gamelogs'

export function MatchHistoryPage() {
  const navigate = useNavigate()
  const hasToken = Boolean(getToken())
  const [token, setToken] = useState(() => activeToken(getTokens(), getActiveTokenId()))
  const tokenLabel = token?.username || token?.label || null
  const [games, setGames] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [bulkOp, setBulkOp] = useState(null) // null | { done, total, errors, label }
  const [filters, setFilters] = useState(NO_FILTERS)
  const [deckNames, setDeckNames] = useState(() => {
    try { return readDeckNames() } catch { return {} }
  })
  const { cards } = useCards()
  const cardIdToName = useMemo(() => buildCardIdToName(cards), [cards])
  useToolUsed('/match-history', 'history_loaded', games.length > 0)

  async function load({ cursor = null, append = false } = {}) {
    if (append) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const data = await fetchMatchHistory({ cursor: cursor ?? undefined, limit: 250 })
      const incoming = data.games ?? []
      setGames(prev => append ? [...prev, ...incoming] : incoming)
      setNextCursor(data.next_cursor ?? null)
      // Auto-capture your_user_id on the active token so games can be attributed by player
      const userId = incoming[0]?.your_user_id
      const active = activeToken(getTokens(), getActiveTokenId())
      if (!append && userId && active) {
        setTokenUserId(active.id, userId)
        setToken(prev => prev ? { ...prev, userId } : prev)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  async function syncDeckNamesFromApi() {
    try {
      const decks = (await fetchDecks()).decks ?? []
      if (!decks.length) return
      setDeckNames(prev => {
        const merged = mergeDeckNames(prev, decks)
        if (merged !== prev) saveDeckNames(merged)
        return merged
      })
    } catch {
      // silently ignore — deck names just won't be auto-filled
    }
  }

  // Initial data load on mount. load() sets a loading flag synchronously, which
  // is the intended behavior for a first fetch.
  useEffect(() => {
    if (!hasToken) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    load()
    syncDeckNamesFromApi()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { queues, myColorOptions, oppColorOptions, deckStats, filteredGames } = applyFilters(games, filters)
  const deckDetails = useDeckDetails(deckStats)
  const patchFilters = (patch) => setFilters(prev => ({ ...prev, ...patch }))

  // Auto-clear downstream filters that are no longer valid
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (filters.queue && !queues.includes(filters.queue)) setFilters(f => ({ ...f, queue: null })) }, [queues, filters.queue])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (filters.myColors && !myColorOptions.includes(filters.myColors)) setFilters(f => ({ ...f, myColors: null })) }, [myColorOptions, filters.myColors])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (filters.oppColors && !oppColorOptions.includes(filters.oppColors)) setFilters(f => ({ ...f, oppColors: null })) }, [oppColorOptions, filters.oppColors])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (filters.deck && !deckStats.some(d => d.key === filters.deck)) setFilters(f => ({ ...f, deck: null })) }, [filters.deck, deckStats])

  function handleLoadInsights(deckStat) {
    const current = deckStat.deckId ? deckDetails[deckStat.deckId]?.deck?.cardIds : null
    const text = deckInsightsText(deckStat, current, cardIdToName)
    if (!text) return
    localStorage.setItem('drawOdds.deckText', text)
    navigate('/deck-insights')
  }

  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(filteredGames.map(g => g.game_id)))
  }

  async function handleBulkImportGamelogs() {
    const toImport = games.filter(g => selected.has(g.game_id) && canImportGamelog(g))
    if (!toImport.length) return
    const myName = readMyName()
    const setLabel = (label) => setBulkOp(prev => ({ ...prev, label }))
    const onWait = (seconds) => setLabel(seconds ? `Rate limited, waiting ${seconds}s…` : IMPORTING)
    setBulkOp({ done: 0, total: toImport.length, errors: 0, label: IMPORTING })

    let done = 0, errors = 0
    for (const game of toImport) {
      try {
        const meta = { ...gamelogMeta(game, { myName, deckNames }), userId: game.your_user_id ?? null }
        await importGamelog(game.gamelog_id, meta, (id) => retryRateLimited(() => fetchGamelogBuffer(id), onWait))
        done++
      } catch (err) {
        console.error(`Gamelog import failed for ${game.gamelog_id}:`, err)
        errors++
      }
      setBulkOp({ done, total: toImport.length, errors, label: IMPORTING })
    }
    setSelected(new Set())
    if (done > 0) {
      trackUsage('tool_used', { tool: '/match-history', action: 'gamelogs_imported' })
      navigate('/analytics', { state: { importFailed: errors } })
    } else {
      setTimeout(() => setBulkOp(null), 4000)
    }
  }

  const { importable, allSelected, someSelected } = selectionSummary(filteredGames, selected)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Match History"
        description={<>
          Imported from duels.ink
          {tokenLabel && (
            <>
              <span className="text-gray-300"> · </span>
              Viewing as{' '}
              <Link to="/settings" className="font-medium text-gray-700 hover:text-gray-900 transition-colors">
                {tokenLabel}
              </Link>
            </>
          )}
        </>}
      />

      {!hasToken && (
        <div className="border border-gray-200 rounded-lg p-6 text-sm text-gray-600">
          Add your duels.ink API token in{' '}
          <Link to="/settings" className="underline hover:text-gray-900 transition-colors">
            Settings
          </Link>{' '}
          to import match history.
        </div>
      )}

      {hasToken && loading && (
        <p className="text-sm text-gray-500">Loading match history…</p>
      )}

      {hasToken && error && (
        <div className="border border-red-200 bg-red-50 rounded-lg p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {hasToken && !loading && !error && games.length === 0 && (
        <p className="text-sm text-gray-500">No games found.</p>
      )}

      {selected.size > 0 && !bulkOp && (
        <BulkActionBar
          count={selected.size}
          importable={importable}
          onImport={handleBulkImportGamelogs}
          onClear={() => setSelected(new Set())}
        />
      )}

      {bulkOp && <BulkProgress progress={bulkOp} />}

      {games.length > 0 && (
        <MatchFilters
          filters={filters}
          queues={queues}
          myColorOptions={myColorOptions}
          oppColorOptions={oppColorOptions}
          shown={filteredGames.length}
          total={games.length}
          onChange={patchFilters}
          onClear={() => setFilters(NO_FILTERS)}
        />
      )}

      <DeckStats
        deckStats={deckStats}
        deckNames={deckNames}
        deckDetails={deckDetails}
        selectedKey={filters.deck}
        cardIdToName={cardIdToName}
        onSelect={(key) => patchFilters({ deck: filters.deck === key ? null : key })}
        onLoadInsights={handleLoadInsights}
      />

      {filteredGames.length > 0 && <SessionInsights games={filteredGames} />}

      {games.length > 0 && (
        <MatchTable
          games={filteredGames}
          selected={selected}
          allSelected={allSelected}
          someSelected={someSelected}
          onToggle={(ids) => setSelected(prev => toggleSelection(prev, ids))}
          onToggleAll={toggleSelectAll}
          deckNames={deckNames}
        />
      )}

      {nextCursor && (
        <div className="mt-6">
          <Button onClick={() => load({ cursor: nextCursor, append: true })} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  )
}
