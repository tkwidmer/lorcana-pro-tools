import { useState, useEffect, useMemo, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { getToken, subscribeTokens, fetchAllMatchHistory, fetchStats } from '../lib/duelsApi'
import { getAllGamelogs } from '../lib/gamelogHistory'
import { summarizeLeaks } from '../lib/leakDetection'
import { tournamentOutlook } from '../lib/practiceSim'
import {
  QUEUES, DATE_RANGES, filterHistory, twoColorPairs, deckGameCounts, mostPlayedDeck, gamesOnDeck,
  personalRecords, playDrawDelta, matchupLookup, defaultMeta, effectiveMeta, totalMeta,
  buildPlanRows, sortPlanRows, deckAlternatives, deckGamelogs, leaksByMatchup, weakMatchupDrills,
} from '../lib/practicePlan'
import { InkIcons } from '../components/InkIcons'
import { PageHeader } from '../components/ui/PageHeader'
import { PlanControls } from '../components/practicePlan/PlanControls'
import { TournamentOutlook } from '../components/practicePlan/TournamentOutlook'
import { SkillsToDrill } from '../components/practicePlan/SkillsToDrill'
import { DeckAlternatives } from '../components/practicePlan/DeckAlternatives'
import { PlanTable } from '../components/practicePlan/PlanTable'
import { Methodology } from '../components/practicePlan/Methodology'

export function PracticePlanPage() {
  // Tokens load after sign-in resolves, so on a direct visit there is none at first render.
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const [queue, setQueue] = useState('infinity-bo1')
  const [stats, setStats] = useState(null)
  const [games, setGames] = useState([])
  const [loadingStats, setLoadingStats] = useState(false)
  const [loadingGames, setLoadingGames] = useState(false)
  const [statsError, setStatsError] = useState(null)
  const [gamesError, setGamesError] = useState(null)
  const [deckKeyOverride, setDeckKey] = useState(null)
  const [metaOverrides, setMetaOverrides] = useState({}) // pair key -> percent
  const [practiceBudget, setPracticeBudget] = useState(50)
  const [showAllMeta, setShowAllMeta] = useState(false)
  const [sortBy, setSortBy] = useState('meta') // 'meta' | 'impact' | 'personal' | 'public' | 'lift'
  const [savedGamelogs, setSavedGamelogs] = useState([])
  const [historyDateRange, setHistoryDateRange] = useState('all')
  const [historyQueue, setHistoryQueue] = useState('') // '' = all queues
  const [tournamentRounds, setTournamentRounds] = useState(7)
  const [matchFormat, setMatchFormat] = useState('bo3') // 'bo1' | 'bo3'

  useEffect(() => {
    getAllGamelogs().then(setSavedGamelogs).catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoadingStats(true)
      setStatsError(null)
      try {
        const data = await fetchStats({ queue, period: 'all_time', ranks: [] })
        if (!cancelled) setStats(data)
      } catch (err) {
        if (!cancelled) setStatsError(err.message)
      } finally {
        if (!cancelled) setLoadingStats(false)
      }
    }
    run()
    return () => { cancelled = true }
  }, [queue])

  useEffect(() => {
    if (!hasToken) return
    let cancelled = false
    const run = async () => {
      setLoadingGames(true)
      setGamesError(null)
      try {
        const all = await fetchAllMatchHistory()
        if (!cancelled) setGames(all)
      } catch (err) {
        if (!cancelled) setGamesError(err.message)
      } finally {
        if (!cancelled) setLoadingGames(false)
      }
    }
    run()
    return () => { cancelled = true }
  }, [hasToken])

  const filteredGames = useMemo(
    // eslint-disable-next-line react-hooks/purity
    () => filterHistory(games, { queue: historyQueue, range: historyDateRange, now: Date.now() }),
    [games, historyDateRange, historyQueue],
  )

  const pairs = useMemo(() => twoColorPairs(stats), [stats])
  const lookup = useMemo(() => matchupLookup(stats), [stats])

  // The deck planned for: the player's pick, else their most-played ink pair.
  const mostPlayedKey = useMemo(() => mostPlayedDeck(deckGameCounts(filteredGames)), [filteredGames])
  const deckKey = deckKeyOverride ?? mostPlayedKey
  const deckColors = deckKey ? deckKey.split('+') : []

  const records = useMemo(() => personalRecords(gamesOnDeck(filteredGames, deckKey)), [filteredGames, deckKey])
  const metaByKey = useMemo(() => effectiveMeta(pairs, metaOverrides, defaultMeta(pairs)), [pairs, metaOverrides])
  const totalMetaPct = totalMeta(metaByKey)

  const planRows = useMemo(() => buildPlanRows({
    pairs, deckKey, metaByKey, lookup, records, globalDelta: playDrawDelta(filteredGames), budget: practiceBudget,
  }), [pairs, deckKey, metaByKey, lookup, records, filteredGames, practiceBudget])

  const sortedPlanRows = useMemo(() => sortPlanRows(planRows, sortBy), [planRows, sortBy])
  const visibleRows = showAllMeta ? sortedPlanRows : sortedPlanRows.filter(r => r.metaPct >= 1)

  const outlook = useMemo(
    () => tournamentOutlook(planRows, { rounds: tournamentRounds, format: matchFormat }),
    [planRows, tournamentRounds, matchFormat],
  )

  const alternatives = useMemo(
    () => deckAlternatives({ games: filteredGames, pairs, metaByKey, lookup }),
    [filteredGames, pairs, metaByKey, lookup],
  )

  const gamelogs = useMemo(() => deckGamelogs(savedGamelogs, deckKey), [savedGamelogs, deckKey])
  const overallSkills = useMemo(() => (gamelogs.length ? summarizeLeaks(gamelogs) : null), [gamelogs])
  const leaks = useMemo(() => leaksByMatchup(gamelogs), [gamelogs])
  const weakMatchups = useMemo(() => weakMatchupDrills(planRows, leaks), [planRows, leaks])

  if (!hasToken) {
    return (
      <div className="w-full px-6 py-8">
        <PageHeader
          title="Practice Plan"
          description="A practice schedule built from your weakest matchups and the meta you expect."
        />
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm text-yellow-900">
          Connect your duels.ink account to pull your personal win rates per matchup.
          <div className="mt-3">
            <Link to="/settings" className="font-semibold underline">Add your API token →</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Practice Plan"
        description="Pick the deck you're planning to play and the meta you expect. Your own win rates are set against the public matrix to show where practice time will change your event result most."
      />

      <PlanControls
        queue={queue} onQueue={setQueue}
        deckKey={deckKey} onDeck={setDeckKey} pairs={pairs}
        budget={practiceBudget} onBudget={setPracticeBudget}
        historyRange={historyDateRange} onHistoryRange={setHistoryDateRange}
        historyQueue={historyQueue} onHistoryQueue={setHistoryQueue}
      />

      {(loadingStats || loadingGames) && (
        <p className="text-gray-500 text-sm mb-4">
          {loadingStats ? 'Loading public stats… ' : ''}{loadingGames ? 'Loading your match history…' : ''}
        </p>
      )}
      {statsError && <p className="text-red-700 text-sm mb-4">Stats error: {statsError}</p>}
      {gamesError && <p className="text-red-700 text-sm mb-4">Match history error: {gamesError}</p>}

      {deckKey && (
        <div className="mb-6 p-4 border border-gray-200 rounded-lg flex items-center gap-3">
          <span className="text-sm text-gray-600">Planning for:</span>
          <InkIcons colors={deckColors} size={24} />
          <span className="font-semibold text-gray-900">{deckColors.join(' / ')}</span>
          <span className="ml-auto text-sm text-gray-500">
            Personal games on this deck:{' '}
            <span className="font-semibold text-gray-900">
              {[...records.values()].reduce((s, p) => s + p.games, 0)}
            </span>
            {(historyDateRange !== 'all' || historyQueue) && (
              <span className="ml-1 text-xs text-amber-700">
                (filtered{historyDateRange !== 'all' ? ` · ${DATE_RANGES.find(d => d.id === historyDateRange)?.label}` : ''}{historyQueue ? ` · ${QUEUES.find(q => q.id === historyQueue)?.name}` : ''})
              </span>
            )}
          </span>
        </div>
      )}

      {totalMetaPct > 0 && Math.abs(totalMetaPct - 100) > 1 && (
        <p className="text-xs text-amber-700 mb-3">
          Your meta percentages sum to {totalMetaPct.toFixed(1)}%. Values are normalized for practice allocation.
        </p>
      )}

      {outlook && (
        <TournamentOutlook
          outlook={outlook}
          rounds={tournamentRounds} onRounds={setTournamentRounds}
          format={matchFormat} onFormat={setMatchFormat}
        />
      )}

      {deckKey && <SkillsToDrill colors={deckColors} skills={overallSkills} weakMatchups={weakMatchups} />}

      {alternatives.length > 1 && <DeckAlternatives decks={alternatives} currentKey={deckKey} />}

      {planRows.length > 0 && (
        <>
          <PlanTable
            rows={visibleRows} sortBy={sortBy} onSort={setSortBy}
            onMeta={(key, pct) => setMetaOverrides(prev => ({ ...prev, [key]: pct }))}
          />
          <div className="mt-4 flex items-center justify-between">
            <button
              onClick={() => setShowAllMeta(s => !s)}
              className="text-sm text-gray-600 hover:text-gray-900 underline"
            >
              {showAllMeta ? 'Hide matchups below 1% meta' : 'Show all matchups'}
            </button>
            <button
              onClick={() => setMetaOverrides({})}
              className="text-sm text-gray-600 hover:text-gray-900 underline"
            >
              Reset meta to public popularity
            </button>
          </div>
        </>
      )}

      <Methodology rounds={tournamentRounds} format={matchFormat} budget={practiceBudget} />
    </div>
  )
}
