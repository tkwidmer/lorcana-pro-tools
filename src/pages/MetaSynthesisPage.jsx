import { useEffect, useState, useCallback, useMemo } from 'react'
import { fetchStats, fetchCurrentMmr } from '../lib/duelsApi'
import { useCards } from '../hooks/useCards'
import { buildCardIdToName } from '../lib/cardIdResolver'
import { MetaTrendChart } from '../components/MetaTrendChart'
import { ShareCardModal } from '../components/ShareCardModal'
import { generateMetaSynthesisImage } from '../lib/metaSynthesisShareImage'
import { tierForMmr, ranksBelow } from '../lib/rankTiers'
import { buildSynthesis, compareRankBands, compareWeeks, listReliableArchetypes } from '../lib/metaSynthesis'
import { archetypeTrendSeries } from '../lib/metaTrend'
import {
  bandLabel,
  bandRanks,
  latestWeekStart,
  loadFilters,
  parseSynthesisFilters,
  periodFromWeeks,
  previousWeek,
  queueId,
  queueLabel,
  sortWeeks,
  weeksLabel,
} from '../lib/metaFilters'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Blocks } from '../components/metaSynthesis/Blocks'
import { Panel } from '../components/metaSynthesis/Panel'
import { ArchetypeTable, SignatureCardTable } from '../components/metaSynthesis/SynthesisTables'
import { SynthesisFilters } from '../components/metaSynthesis/SynthesisFilters'
import { writeJson } from '../lib/localJson'

// Remembers the user's queue/period/band/deck choices across visits, the
// same pattern WinrateMatrixPage uses for its own filters.
const FILTERS_KEY = 'lorcana_meta_synthesis_filters'

// The trend charts track this many of the most recent weeks.
const TREND_WEEKS = 6

export function MetaSynthesisPage() {
  const stored = loadFilters(FILTERS_KEY, parseSynthesisFilters)
  const [format, setFormat] = useState(stored?.format ?? 'core')
  const [mode, setMode] = useState(stored?.mode ?? 'bo1')
  // Becomes true once the latest week is known. A restored config already
  // has a concrete period, so it can skip the "learn the latest week first"
  // bootstrap fetch that a fresh session needs.
  const [bootstrapped, setBootstrapped] = useState(() => !!stored && (stored.periodMode === 'all_time' || stored.selectedWeeks.length > 0))
  const [periodMode, setPeriodMode] = useState(stored?.periodMode ?? 'weeks') // 'weeks' | 'all_time'
  const [selectedWeeks, setSelectedWeeks] = useState(stored?.selectedWeeks ?? []) // array of week startDates
  const [availableWeeks, setAvailableWeeks] = useState([])
  const [band, setBand] = useState(stored?.band ?? 'ALL')
  // A restored band is treated as a deliberate choice (even "All Players")
  // rather than something to silently override with the detected MMR tier.
  const [bandAutoSet, setBandAutoSet] = useState(!stored)
  const [detectedTier, setDetectedTier] = useState(null)
  const [focusArchetypeKey, setFocusArchetypeKey] = useState(stored?.focusArchetypeKey ?? '') // '' = no deck picked, overall snapshot

  const [stats, setStats] = useState(null)
  const [lowerStats, setLowerStats] = useState(null)
  const [weekTrend, setWeekTrend] = useState(null)
  const [trendData, setTrendData] = useState(null)
  const [shareCard, setShareCard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const { cards } = useCards()
  const cardIdToName = useMemo(() => buildCardIdToName(cards), [cards])

  const queue = queueId(format, mode)
  const weekKey = [...selectedWeeks].sort().join(',')

  useEffect(() => {
    writeJson(FILTERS_KEY, { format, mode, periodMode, selectedWeeks, band, focusArchetypeKey })
  }, [format, mode, periodMode, selectedWeeks, band, focusArchetypeKey])

  // A different queue has an entirely different archetype pool, so switching
  // either drops any deck focus rather than carrying a stale/meaningless
  // selection across it.
  const selectFormat = useCallback(newFormat => {
    setFormat(newFormat)
    setFocusArchetypeKey('')
  }, [])

  const selectMode = useCallback(newMode => {
    setMode(newMode)
    setFocusArchetypeKey('')
  }, [])

  // Best-effort: center the default band on the signed-in user's own rank
  // in this queue. Only applies while the user hasn't picked a band by hand.
  useEffect(() => {
    let cancelled = false
    fetchCurrentMmr(queue).then(mmr => {
      if (cancelled || mmr == null) return
      const tier = tierForMmr(mmr)
      setDetectedTier(tier.name)
      if (bandAutoSet) setBand(tier.name)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue])

  const selectBand = useCallback(newBand => {
    setBandAutoSet(false)
    setBand(newBand)
  }, [])

  const selectAllTime = useCallback(() => {
    setPeriodMode('all_time')
  }, [])

  const toggleWeek = useCallback(startDate => {
    setPeriodMode('weeks')
    setSelectedWeeks(prev => {
      const next = prev.includes(startDate) ? prev.filter(d => d !== startDate) : [...prev, startDate]
      // Never let the selection empty out from under the user — fall back
      // to just that one week rather than silently becoming all-time.
      return next.length === 0 ? [startDate] : next
    })
  }, [])

  const selectLastNWeeks = useCallback(n => {
    setPeriodMode('weeks')
    setSelectedWeeks(availableWeeks.slice(-n).map(w => w.startDate))
  }, [availableWeeks])

  useEffect(() => {
    let cancelled = false
    async function run() {
      setLoading(true)
      setError(null)
      try {
        const effectivePeriod = !bootstrapped ? 'all_time' : (periodMode === 'all_time' ? 'all_time' : periodFromWeeks(selectedWeeks))
        const data = await fetchStats({ queue, period: effectivePeriod, ranks: bandRanks(band) })
        if (cancelled) return

        // First load: pin the default period to duels.ink's own "current
        // week" rather than all-time, since the meta shifts fast. Triggers
        // a second, cheap fetch (both hit the same server cache) with the
        // real period — nothing above renders the all-time data.
        if (!bootstrapped) {
          setBootstrapped(true)
          const latest = latestWeekStart(data.meta?.availableWeeks)
          if (latest) setSelectedWeeks([latest])
          setAvailableWeeks(data.meta?.availableWeeks ?? [])
          return
        }

        setStats(data)
        setAvailableWeeks(data.meta?.availableWeeks ?? [])

        const lowerRanks = band === 'ALL' ? [] : ranksBelow(band)
        if (lowerRanks.length > 0) {
          const lower = await fetchStats({ queue, period: effectivePeriod, ranks: lowerRanks })
          if (!cancelled) setLowerStats(lower)
        } else {
          setLowerStats(null)
        }
      } catch (err) {
        if (bootstrapped && periodMode === 'weeks') {
          // A restored/derived week selection can point at a week duels.ink
          // no longer serves — fall back rather than getting stuck.
          setPeriodMode('all_time')
        } else {
          setError(err.message || String(err))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, bootstrapped, periodMode, weekKey, band])

  const queueName = stats?.meta?.queue?.name ?? queueLabel(format, mode)
  const periodLabel = useMemo(
    () => (periodMode === 'all_time' ? 'all-time' : weeksLabel(selectedWeeks, availableWeeks)),
    [periodMode, selectedWeeks, availableWeeks],
  )

  // Week-over-week trend: only meaningful when exactly one week is selected
  // (not all-time, not a combined multi-week range) and there's a preceding
  // week duels.ink has stats for. Fires a second cheap fetch off the main
  // stats response rather than blocking it.
  useEffect(() => {
    let cancelled = false
    async function run() {
      if (!stats || periodMode !== 'weeks' || selectedWeeks.length !== 1 || availableWeeks.length === 0) {
        setWeekTrend(null)
        return
      }
      const prevWeek = previousWeek(availableWeeks, selectedWeeks[0])
      if (!prevWeek) {
        setWeekTrend(null)
        return
      }
      try {
        const prevStats = await fetchStats({ queue, period: `week:${prevWeek.startDate}`, ranks: bandRanks(band) })
        if (cancelled) return
        setWeekTrend(compareWeeks(stats, prevStats, { thisLabel: periodLabel, lastLabel: prevWeek.label }))
      } catch {
        if (!cancelled) setWeekTrend(null)
      }
    }
    run()
    return () => { cancelled = true }
  }, [stats, periodMode, weekKey, availableWeeks, band, queue, periodLabel, selectedWeeks])

  const availableWeeksKey = availableWeeks.map(w => w.startDate).join(',')

  // Play-rate trend chart: independent of the period selector — always
  // tracks the most recent handful of weeks (regardless of which
  // week/range is currently selected above) so it reads as "recent
  // trajectory" context rather than duplicating whatever's selected.
  useEffect(() => {
    let cancelled = false
    async function run() {
      if (availableWeeks.length < 2) {
        setTrendData(null)
        return
      }
      const recentWeeks = sortWeeks(availableWeeks).slice(-TREND_WEEKS)
      try {
        const ranks = bandRanks(band)
        const weekStats = await Promise.all(
          recentWeeks.map(w => fetchStats({ queue, period: `week:${w.startDate}`, ranks }))
        )
        if (cancelled) return
        // Track whichever archetypes are most played in the latest week.
        const series = archetypeTrendSeries(weekStats)
        setTrendData(series && { weeks: recentWeeks, ...series })
      } catch {
        if (!cancelled) setTrendData(null)
      }
    }
    run()
    return () => { cancelled = true }
  }, [queue, band, availableWeeksKey, availableWeeks])

  const deckOptions = useMemo(() => (stats ? listReliableArchetypes(stats) : []), [stats])

  const synthesis = stats ? buildSynthesis(stats, {
    queueLabel: queueName,
    periodLabel,
    bandLabel: band === 'ALL' ? 'all players' : `${band}+ players`,
    focusArchetypeKey: focusArchetypeKey || null,
    resolveCardName: id => cardIdToName[id] ?? id,
  }) : null

  const comparison = (stats && lowerStats) ? compareRankBands(stats, lowerStats, {
    upperLabel: bandLabel(band),
    lowerLabel: 'lower ranks',
  }) : null

  const focusName = deckOptions.find(a => a.key === focusArchetypeKey)?.name ?? 'Selected Deck'

  async function handleShare() {
    if (!synthesis) return
    const allBlocks = [
      ...synthesis.blocks,
      ...(comparison?.blocks ?? []),
      ...(weekTrend?.blocks ?? []),
    ]
    const subtitle = `${queueName} · ${periodLabel} · ${bandLabel(band)}`
    const input = {
      title: 'Meta Synthesis',
      subtitle,
      blocks: allBlocks,
      topPlayed: synthesis.topPlayed,
    }
    const canvas = await generateMetaSynthesisImage(input)
    setShareCard({
      canvas,
      imageUrl: canvas.toDataURL('image/jpeg', 0.95),
      filename: `meta-synthesis-${queue}.jpg`,
      video: () => generateMetaSynthesisImage({ ...input, video: true }),
    })
  }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Meta Synthesis"
        description="The current meta in plain language: the most-played archetypes, their win rates, and how both shift by rank."
        actions={synthesis && (
          <Button variant="quiet" size="sm" onClick={handleShare}>
            Share Card
          </Button>
        )}
      />

      <SynthesisFilters
        format={format}
        onFormat={selectFormat}
        mode={mode}
        onMode={selectMode}
        periodMode={periodMode}
        selectedWeeks={selectedWeeks}
        availableWeeks={availableWeeks}
        onAllTime={selectAllTime}
        onLastWeeks={selectLastNWeeks}
        onToggleWeek={toggleWeek}
        band={band}
        onBand={selectBand}
        detectedTier={detectedTier}
        deckOptions={deckOptions}
        focusArchetypeKey={focusArchetypeKey}
        onFocusArchetype={setFocusArchetypeKey}
      />

      {loading && <p className="text-sm text-gray-500">Loading meta data...</p>}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-900 font-medium text-sm">Error loading stats</p>
          <p className="text-red-700 text-sm">{error}</p>
        </div>
      )}

      {!loading && !error && synthesis && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="border border-gray-200 rounded-lg p-5 space-y-3">
            <Blocks blocks={synthesis.blocks} />
            {comparison?.blocks?.length > 0 && <Blocks blocks={comparison.blocks} />}
            {weekTrend?.blocks?.length > 0 && <Blocks blocks={weekTrend.blocks} />}
          </div>

          <div className="space-y-6">
            {trendData && (
              <Panel title="% of Meta Trend">
                <div className="p-4">
                  <MetaTrendChart weeks={trendData.weeks} series={trendData.metaShareSeries} />
                </div>
              </Panel>
            )}

            {trendData && (
              <Panel title="Win Rate Trend">
                <div className="p-4">
                  <MetaTrendChart
                    weeks={trendData.weeks}
                    series={trendData.winRateSeries}
                    metricLabel="win rate"
                    scaleFromZero={false}
                  />
                </div>
              </Panel>
            )}

            <ArchetypeTable title="Most Played Archetypes" archetypes={synthesis.topPlayed} lead="metaShare" />
            <ArchetypeTable title="Highest Win Rate (min. sample size)" archetypes={synthesis.topWinRate} lead="winRate" />
            <SignatureCardTable title={`Signature Cards: ${focusName}`} cards={synthesis.focusCards} />
            <SignatureCardTable title={`Weakest Cards: ${focusName}`} cards={synthesis.focusWorstCards} />
          </div>
        </div>
      )}

      {shareCard && (
        <ShareCardModal
          shareCard={shareCard}
          onClose={() => setShareCard(null)}
          title="Share Meta Synthesis"
          altText="Meta synthesis summary card"
          shareTitle="Lorcana Meta Synthesis"
        />
      )}
    </div>
  )
}
