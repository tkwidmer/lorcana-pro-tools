import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { Button } from '../components/ui/Button'
import { InkToggles } from '../components/InkToggles'
import { InkMetaTab, InkMatrixTab, ConversionTab } from '../components/InkPairStats'
import { useCards } from '../hooks/useCards'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { useRefreshWhileVisible } from '../hooks/useRefreshWhileVisible'
import { MatchesTab } from '../components/MatchesTab'
import { EliminationBracket } from '../components/EliminationBracket'
import { usePairingBadges } from '../hooks/usePairingBadges'
import { buildCardIndex } from '../lib/cardAnalysis'
import { fetchEventDetails, fetchAllStandings, fetchAllRoundMatches, fetchAllRegistrations, fetchDeck, mapWithConcurrency } from '../lib/tournamentApi'
import { getTournamentStructure, rphEventUrl } from '../lib/tournamentStructure'
import { latestRound, liveStandings, matchPlayerIds, recordLookup, roundProgress, splitByPhase } from '../lib/tournamentStandings'
import { fetchStats } from '../lib/duelsApi'
import { VALID_INKS } from '../lib/inkColors'
import { WORLDS_EVENT_ID, WORLDS_FORMATS, WORLDS_PHOTO_IDS, deckSummary, withDeckInks, hasInks, WORLDS_TOP_CUT, cutLine, deckArchetypes, archetypeField, archetypeMatrix, hasFinishedRound } from '../lib/worldsHub'
import { deckInksById, formatOfMatch, pairingMatches as inkedPairings, worldsNotesPath } from '../lib/worldsMatches'
import { finalResult, withTopCut } from '../lib/bracket'
import { ChampionBanner } from '../components/ChampionBanner'
import { CutForecast } from '../components/CutOutlook'
import { MyStanding } from '../components/MyStanding'
import { FieldStrength } from '../components/tournamentLookup/FieldStrength'
import { ProjectedBracket } from '../components/ProjectedBracket'
import { TeamsTab } from '../components/TeamsTab'
import { DecklistsTab, TopCardsTab, GroupBySwitch } from '../components/DeckTabs'
import { WorldsStandingsTab } from '../components/tournamentLookup/WorldsStandingsTab'
import { ArchetypeMatrix, ArchetypeTable, DeckFieldTable } from '../components/tournamentLookup/WorldsFieldTables'
import { PairingDecks } from '../components/tournamentLookup/WorldsPairingDecks'

// Every player's submitted deck in each format: the three events'
// registrations, then each deck_id's list.
async function loadDecks() {
  const regs = await Promise.all(WORLDS_FORMATS.map((f) => fetchAllRegistrations(f.eventId)))
  const jobs = WORLDS_FORMATS.flatMap((f, i) =>
    regs[i].filter((r) => r.deck_id).map((r) => ({ format: f.key, id: String(r.user.id), deckId: r.deck_id })))
  const fetched = await mapWithConcurrency(jobs, 8, (j) => fetchDeck(j.deckId))
  const byFormat = Object.fromEntries(WORLDS_FORMATS.map((f) => [f.key, new Map()]))
  jobs.forEach((j, i) => byFormat[j.format].set(j.id, deckSummary(fetched[i])))
  // Before round 1 has standings, the roster in the standings row shape.
  const roster = regs[0]
    .map((r) => ({
      rank: null,
      player: { id: r.user.id, best_identifier: r.user.best_identifier },
      user_event_status: { best_identifier: r.best_identifier },
      match_record: '0-0-0',
      match_points: 0,
    }))
    .sort((a, b) => a.user_event_status.best_identifier.localeCompare(b.user_event_status.best_identifier))
  return { roster, byFormat }
}

async function loadLive() {
  const details = await fetchEventDetails(WORLDS_EVENT_ID)
  const structure = getTournamentStructure(details)
  const [standings, matches] = await Promise.all([
    structure.currentRoundId ? fetchAllStandings(structure.currentRoundId, WORLDS_EVENT_ID) : null,
    fetchAllRoundMatches(WORLDS_EVENT_ID, details),
  ])
  // Top 32 is a DLC's Nationals line; Worlds has only its Top 8.
  return { structure: { ...structure, cuts: structure.cuts.filter((c) => !c.optional) }, standings, matches }
}

function FormatPicker({ format, onChange }) {
  return (
    <div className="flex gap-1">
      {WORLDS_FORMATS.map((f) => (
        <Button key={f.key} size="sm" variant={f.key === format ? 'primary' : 'secondary'} onClick={() => onChange(f.key)}>
          {f.label}
        </Button>
      ))}
    </div>
  )
}

const TABS = [['standings', 'Standings'], ['pairings', 'Pairings'], ['bracket', 'Bracket'], ['meta', 'Metagame'], ['matrix', 'Matchups'], ['conversion', 'Conversion'], ['cards', 'Top Cards'], ['decks', 'Decklists'], ['teams', 'Teams']]

export function WorldsHubPage() {
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards ?? []), [cards])
  const [decks, setDecks] = useState(null)
  const [live, setLive] = useState(null)
  const [error, setError] = useState(null)
  // Deep links: ?tab=, ?format= (the format picker and a player's deck tab),
  // ?player= (the Standings drill-in, by RPH user id), ?q= (Pairings search)
  // ?card= (Top Cards search), ?name= (the player search on Standings and Decklists) and ?ink= (the ink
  // filter on Standings, Pairings, Top Cards and Decklists).
  const [params, setParams] = useSearchParams()
  const setParam = (key, value, fallback) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    if (value === fallback || value === null) next.delete(key)
    else next.set(key, String(value))
    return next
  }, { replace: true })
  const tab = TABS.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'standings'
  const setTab = (key) => setParam('tab', key, 'standings')
  const format = WORLDS_FORMATS.some((f) => f.key === params.get('format')) ? params.get('format') : 'core'
  const setFormat = (key) => setParam('format', key, 'core')
  const openPlayer = params.get('player') && Number(params.get('player'))
  const setOpenPlayer = (id) => setParam('player', id, null)
  const groupBy = params.get('by') === 'archetype' ? 'archetype' : 'inks'
  const setGroupBy = (by) => setParam('by', by, 'inks')
  const searchTerm = params.get('q') ?? ''
  const setSearchTerm = (q) => setParam('q', q, '')
  const cardSearch = params.get('card') ?? ''
  const setCardSearch = (q) => setParam('card', q, '')
  const inkFilter = params.get('ink')?.split(',').filter((i) => VALID_INKS.includes(i)) ?? []
  const setInkFilter = (inks) => setParam('ink', inks.join(','), '')
  const playerSearch = params.get('name') ?? ''
  const setPlayerSearch = (q) => setParam('name', q, '')

  useEffect(() => {
    loadDecks().then(setDecks).catch((e) => setError(e.message))
  }, [])
  // Each Core and Infinity deck's duels.ink archetype: { core: Map, infinity: Map }.
  const [archetypes, setArchetypes] = useState(null)
  useEffect(() => {
    if (!decks || !cards) return
    Promise.all(WORLDS_FORMATS.filter((f) => f.queue).map(async (f) =>
      [f.key, deckArchetypes(await fetchStats({ queue: f.queue, period: 'all_time' }), decks.byFormat[f.key], cards, cardIndex)]))
      .then((entries) => setArchetypes(Object.fromEntries(entries)))
      .catch((e) => setError(e.message))
  }, [decks, cards, cardIndex])
  const refresh = useCallback(() => loadLive().then(setLive).catch((e) => setError(e.message)), [])
  useEffect(() => { refresh() }, [refresh])
  const liveStatus = useTournamentLiveUpdates(WORLDS_EVENT_ID, refresh)
  useRefreshWhileVisible(WORLDS_EVENT_ID, refresh)

  const fmt = WORLDS_FORMATS.find((f) => f.key === format)
  const formatDecks = decks?.byFormat[format]
  const inksById = useMemo(() => deckInksById(formatDecks ?? []), [formatDecks])
  const inkedMatches = useMemo(() => (live ? withDeckInks(live.matches, inksById) : []), [live, inksById])
  // The share images read their format label and footer URL from the
  // structure; the main event's format is Core.
  const fmtStructure = useMemo(() => live && { ...live.structure, gameplayFormat: fmt.label, shareUrl: 'inkbornforge.com/worlds' }, [live, fmt])
  const formatMatches = useMemo(() => inkedMatches.filter((m) => fmt.phases.includes(m.phase_name)), [inkedMatches, fmt])
  const { swiss: swissMatches, bracket: bracketMatches } = useMemo(
    () => (live ? splitByPhase(live.matches, live.structure.eliminationPhaseNames) : { swiss: [], bracket: [] }), [live])
  // The Top 8: whoever plays in the bracket, once it is paired.
  const top8Ids = useMemo(() => (bracketMatches.length ? matchPlayerIds(bracketMatches) : null), [bracketMatches])
  const names = useMemo(() => new Map((decks?.roster ?? []).map((e) => [String(e.player.id), e.user_event_status.best_identifier])), [decks])

  // Standings rebuilt from every reported Swiss match (liveStandings()), so a
  // round in progress shows before Play Hub publishes it; identical to Play
  // Hub's once it does. `liveRound` says how much of the newer round is in.
  const liveRows = useMemo(() => live?.standings && liveStandings(live.standings, swissMatches), [live, swissMatches])
  const liveRound = useMemo(() => {
    const round = latestRound(swissMatches)
    return liveRows && round > live.structure.currentRoundNumber ? roundProgress(swissMatches, round) : null
  }, [swissMatches, liveRows, live])
  // Final standings: the Top 8 by how far each got in the bracket, then Swiss.
  const rows = useMemo(() => (liveRows ? withTopCut(liveRows, bracketMatches) : decks?.roster ?? []), [liveRows, bracketMatches, decks])
  // Every match with each player's inks for the format its phase plays.
  const pairingMatches = useMemo(() => (live && decks ? inkedPairings(live.matches, decks.byFormat) : []), [live, decks])
  const badges = usePairingBadges()
  const notesPathFor = (p1, p2, match) => worldsNotesPath(p1, p2, match, decks.byFormat, recordLookup(rows))
  const cutsDecided = live?.structure.cuts.some((c) => c.fromRoundId)
  const champion = useMemo(() => live && finalResult(live.matches, live.structure.eliminationPhaseNames), [live])
  const progress = champion ? 'Final results' : live?.structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION' ? 'Top 8'
    : live?.structure.activeRoundNumber ? `Round ${live.structure.activeRoundNumber} of ${live.structure.totalSwissRounds} Swiss` : 'Not started yet'

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Worlds 2026 Hub"
        description={<>Disney Lorcana World Championship: live standings, every player's Core, Infinity and Super Sealed decklist, and the meta by format. {progress}{liveStatus === 'connected' && ' · Live'}.</>}
        actions={<Button href={rphEventUrl(WORLDS_EVENT_ID)}>Play Hub ↗</Button>}
      />
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {champion && decks && (
        <ChampionBanner title="2026 World Champion" name={names.get(champion.winnerId)} href={`/worlds?player=${champion.winnerId}`}
          photo={WORLDS_PHOTO_IDS.has(Number(champion.winnerId)) ? `/worlds/cards/${champion.winnerId}.jpg` : null}
          score={champion.score} opponent={names.get(champion.loserId)}
          decks={WORLDS_FORMATS.map((f) => ({ label: f.label, inks: decks.byFormat[f.key].get(champion.winnerId)?.inks ?? [] }))}
          shareUrl="inkbornforge.com/worlds" shareFilename="worlds-2026-champion.png" />
      )}
      {live && <FieldStrength entries={rows} eventId={WORLDS_EVENT_ID} eventDate={live.structure.eventDate} />}
      {live && (
        <MyStanding standings={rows} matches={live.matches} structure={{ ...live.structure, topCutSize: WORLDS_TOP_CUT }}
          onOpen={(me) => setParams({ player: String(me.player.id) }, { replace: true })} />
      )}
      {live && <CutForecast standings={rows} matches={live.matches} structure={{ ...live.structure, topCutSize: WORLDS_TOP_CUT }} />}
      <Tabs className="mb-4">
        {TABS.map(([key, label]) => (
          <Tab key={key} active={tab === key} onClick={() => setTab(key)}>{label}</Tab>
        ))}
      </Tabs>
      {!['standings', 'pairings', 'bracket', 'teams'].includes(tab) && <div className="mb-4"><FormatPicker format={format} onChange={setFormat} /></div>}

      {!decks || !live ? (
        <p className="text-sm text-gray-500">Loading standings and 114 decklists…</p>
      ) : (
        <>
          {tab === 'pairings' && (
            <div className="space-y-6">
              <InkToggles inks={inkFilter} onChange={setInkFilter} />
              <MatchesTab allMatches={inkFilter.length ? pairingMatches.filter((m) => {
                const byId = decks.byFormat[formatOfMatch(m).key]
                return m.player_match_relationships.some((r) => hasInks(byId.get(String(r.player?.id)), inkFilter))
              }) : pairingMatches} matchesLoading={false} favorites={{}} team={{}} badges={badges}
                searchTerm={searchTerm} onSearchChange={setSearchTerm} currentEventId={WORLDS_EVENT_ID} notesPathFor={notesPathFor}
                renderMatchDetail={(match, p1, p2) => (
                  <PairingDecks players={[p1, p2]} format={formatOfMatch(match).key}
                    decks={decks} archetypes={archetypes} names={names} cardIndex={cardIndex} />
                )} />
            </div>
          )}
          {tab === 'bracket' && (top8Ids
            ? <EliminationBracket allMatches={pairingMatches} phaseNames={live.structure.eliminationPhaseNames} notesPathFor={notesPathFor} badges={badges} favorites={{}} team={{}} currentEventId={WORLDS_EVENT_ID} />
            : <ProjectedBracket rows={rows} inksOf={(id) => decks.byFormat.core.get(String(id))?.inks ?? []} hrefOf={(id) => `/worlds?player=${id}`}
              note="Inks are the Core decks the Top 8 plays." />)}
          {tab === 'standings' && <WorldsStandingsTab rows={rows} decks={decks} matches={live.matches} cardIndex={cardIndex}
            open={openPlayer} setOpen={setOpenPlayer} format={format} setFormat={setFormat} search={playerSearch} onSearchChange={setPlayerSearch} inks={inkFilter} onInksChange={setInkFilter}
            tiebreakers={live.structure.tiebreakers}
            liveRound={liveRound}
            // The line is projected from whole rounds: the rebuilt standings once the newer round is fully reported.
            cut={liveRound?.reported === liveRound?.total && liveRound
              ? cutLine(liveRows, live.structure.totalSwissRounds - liveRound.round, live.structure.totalSwissRounds)
              : cutLine(live.standings, live.structure.swissRoundsRemaining, live.structure.totalSwissRounds)} />}
          {(tab === 'meta' || tab === 'matrix') && fmt.queue && <GroupBySwitch value={groupBy} onChange={setGroupBy} className="mb-4" />}
          {tab === 'meta' && fmt.queue && groupBy === 'archetype' && (archetypes
            ? <ArchetypeTable rows={archetypeField(formatDecks, archetypes[format], formatMatches)} total={formatDecks.size} structure={fmtStructure} showWinRate={hasFinishedRound(formatMatches)} />
            : <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>)}
          {tab === 'meta' && (!fmt.queue || groupBy === 'inks') && (formatMatches.length
            ? <InkMetaTab allMatches={formatMatches} structure={fmtStructure} standings={live.standings} />
            : <DeckFieldTable decks={[...formatDecks.values()]} structure={fmtStructure} />)}
          {tab === 'matrix' && fmt.queue && groupBy === 'archetype' && formatMatches.length > 0 && (archetypes
            ? <ArchetypeMatrix rows={archetypeField(formatDecks, archetypes[format], formatMatches)} cells={archetypeMatrix(formatDecks, archetypes[format], formatMatches)} showWinRate={hasFinishedRound(formatMatches)} structure={fmtStructure} />
            : <p className="text-sm text-gray-500">Matching decks to duels.ink archetypes…</p>)}
          {tab === 'matrix' && (!fmt.queue || groupBy === 'inks' || !formatMatches.length) && (formatMatches.length
            ? <InkMatrixTab allMatches={formatMatches} structure={fmtStructure} standings={live.standings} />
            : <p className="text-sm text-gray-500">Matchups fill in once {fmt.label}'s first round is reported.</p>)}
          {tab === 'conversion' && (cutsDecided
            ? <ConversionTab allMatches={inkedMatches} structure={fmtStructure} />
            : <p className="text-sm text-gray-500">Conversion to the Top 8 shows once the last Swiss round's standings are in. Pick a format to see the Top 8 by that format's decks.</p>)}
          {tab === 'cards' && (
            <TopCardsTab
              decks={[...formatDecks.values()]}
              top8Decks={top8Ids && [...formatDecks].filter(([id]) => top8Ids.has(id)).map(([, d]) => d)}
              cardIndex={cardIndex}
              search={cardSearch}
              onSearchChange={setCardSearch}
              inks={inkFilter}
              onInksChange={setInkFilter}
            />
          )}
          {tab === 'teams' && (
            <TeamsTab standings={rows} topCut={WORLDS_TOP_CUT} where="at Worlds" playerHref={(e) => `/worlds?player=${e.player.id}`}
              deckColumns={WORLDS_FORMATS.map((f) => ({ key: f.key, label: f.label, inksOf: (id) => decks?.byFormat[f.key].get(id)?.inks ?? [] }))}
              structure={{ ...live.structure, topCutSize: WORLDS_TOP_CUT, gameplayFormat: null, shareUrl: 'inkbornforge.com/worlds' }} />
          )}
          {tab === 'decks' && <DecklistsTab hasArchetypes={!!fmt.queue} playerHref={(id) => `?player=${id}&format=${format}`} decks={formatDecks} names={names} cardIndex={cardIndex} archetypes={archetypes?.[format]} groupBy={groupBy} onGroupByChange={setGroupBy} search={playerSearch} onSearchChange={setPlayerSearch} inks={inkFilter} onInksChange={setInkFilter} />}
        </>
      )}
      <p className="mt-8 text-xs text-gray-500">
        Player photos from <a href="https://www.instagram.com/p/DgXlYyoGQp0/" target="_blank" rel="noreferrer" className="underline hover:text-gray-900">OneMoreLore.au</a>.
      </p>
    </div>
  )
}
