import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { InkIcons } from '../components/InkIcons'
import { InkToggles } from '../components/InkToggles'
import { FavoriteStar, QualBadges, DqBadge } from '../components/PlayerTags'
import { CutForecast } from '../components/CutOutlook'
import { MyStanding } from '../components/MyStanding'
import { PlayerMatchHistory } from '../components/PlayerMatchHistory'
import { TrackedActivity } from '../components/TrackedActivity'
import { MatchesTab } from '../components/MatchesTab'
import { EliminationBracket } from '../components/EliminationBracket'
import { ProjectedBracket } from '../components/ProjectedBracket'
import { ChampionBanner } from '../components/ChampionBanner'
import { InkMetaTab, InkMatrixTab, ConversionTab, BestOfTab } from '../components/InkPairStats'
import { TeamsTab } from '../components/TeamsTab'
import { DeckView, DecklistsTab, TopCardsTab } from '../components/DeckTabs'
import { useCards } from '../hooks/useCards'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { usePairingBadges } from '../hooks/usePairingBadges'
import { useAuth } from '../hooks/useAuth'
import { loadFavorites, toggleFavorite as saveFavoriteToggle } from '../lib/tournamentFavorites'
import { VALID_INKS } from '../lib/inkColors'
import { fetchEventDetails, getTournamentStructure, fetchAllStandings, fetchAllRoundMatches, fetchAllRegistrations, registrationsToRosterEntries, fetchDeck, mapWithConcurrency, matchResultForPlayer, liveStandings, formatTiebreakers } from '../lib/tournamentApi'
import { playerInks } from '../lib/tournamentInks'
import { finalResult, withTopCut } from '../lib/bracket'
import { casterNotesPath } from '../lib/streamOverlay'
import { CURRENT_DLC } from '../lib/dlcHub'
import { fetchRatingsBefore } from '../lib/tournamentHistoryApi'
import { deckSummary } from '../lib/worldsHub'
import { buildCardIndex } from '../lib/cardAnalysis'

const TABS = [['standings', 'Standings'], ['pairings', 'Pairings'], ['bracket', 'Bracket'], ['meta', 'Metagame'], ['matrix', 'Matchups'], ['conversion', 'Conversion'], ['cards', 'Top Cards'], ['decks', 'Decklists'], ['bestof', 'Best Of'], ['teams', 'Teams']]
const TIEBREAKER_ABBR = { opponent_match_win_percentage: 'OMW', game_win_percentage: 'GW', opponent_game_win_percentage: 'OGW' }
const NO_TEAM = {}
const DECK_TABS = ['cards', 'decks']
// ponytail: the Decklists tab draws the first 64 matching decks; search or inks reach the rest. Page it if that is not enough.
const DECKS_SHOWN = 64
const rphUrl = (eventId) => `https://tcg.ravensburgerplay.com/events/${eventId}`

// The structure, and whether Play Hub calls the event finished.
const structureOf = (details) => ({ ...getTournamentStructure(details), finished: details.display_status === 'complete', shareUrl: 'inkbornforge.com/dlc' })

// Until a round has published standings, the registered players stand in
// for them (`roster`, in the standings row shape).
async function loadEvent(eventId) {
  const details = await fetchEventDetails(eventId)
  const structure = structureOf(details)
  const [standings, roster, matches] = await Promise.all([
    structure.currentRoundId ? fetchAllStandings(structure.currentRoundId, eventId) : null,
    structure.currentRoundId ? null : fetchAllRegistrations(eventId).then(registrationsToRosterEntries),
    fetchAllRoundMatches(eventId, details),
  ])
  return { structure, standings, roster, matches }
}

const reported = (m) => matchResultForPlayer(m, m.player_match_relationships[0].player.id).result !== 'IN PROGRESS'

// Where an event is: its final, its top cut, its Swiss round, or not started.
function progressOf(structure, champion) {
  if (champion || structure.finished) return 'Final results'
  if (structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION') return 'Top cut'
  if (structure.activeRoundNumber) return `Round ${structure.activeRoundNumber} of ${structure.totalSwissRounds} Swiss`
  return 'Not started yet'
}

function EventPicker({ eventId, onChange, structures }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6">
      {CURRENT_DLC.events.map((e) => {
        const s = structures[e.eventId]
        const active = e.eventId === eventId
        return (
          <button key={e.eventId} type="button" onClick={() => onChange(e.eventId)}
            className={`text-left rounded-lg border px-4 py-2 transition-colors ${active ? 'border-forge bg-forge-soft' : 'border-gray-200 bg-white hover:border-gray-900'}`}>
            <span className="block font-display uppercase tracking-wide text-gray-900">{e.label}</span>
            <span className="block text-xs text-gray-500">{s ? [s.gameplayFormat, progressOf(s, null)].filter(Boolean).join(' · ') : 'Loading…'}</span>
          </button>
        )
      })}
    </div>
  )
}

// The round clock, while Play Hub's timer runs.
function RoundTimer({ end }) {
  const [left, setLeft] = useState(null)
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(end) - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [end])
  if (left === null) return null
  return <span className={`font-mono ${left < 300 ? 'text-red-600' : 'text-gray-700'}`}>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left in the round` : 'Round time expired'}</span>
}

// One player's public decklist, fetched when their row opens.
function PlayerDeck({ deckId, cardIndex }) {
  const [deck, setDeck] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    fetchDeck(deckId).then((d) => setDeck(deckSummary(d))).catch((e) => setError(e.message))
  }, [deckId])
  if (error) return <p className="text-sm text-red-600">{error}</p>
  return deck ? <DeckView deck={deck} cardIndex={cardIndex} /> : <p className="text-sm text-gray-500">Loading decklist…</p>
}

function StandingsTable({ eventId, rows, inksById, structure, matches, search, onSearchChange, inks, onInksChange, favorites, toggleFavorite, open, setOpen, note, deckIds, cardIndex }) {
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const { tiebreakers, topCutSize } = structure
  const term = search.trim().toLowerCase()
  const shown = rows.filter((e) =>
    (!term || [e.user_event_status.best_identifier, e.player.best_identifier].some((n) => n?.toLowerCase().includes(term))) &&
    (!inks.length || inks.every((i) => inksById.get(String(e.player.id))?.includes(i))) &&
    (!favoritesOnly || favorites[String(e.player.id)]))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input value={search} onChange={(ev) => onSearchChange(ev.target.value)} placeholder="Search players" className="max-w-xs" />
        {inksById.size > 0 && <InkToggles inks={inks} onChange={onInksChange} />}
        <Button size="sm" variant={favoritesOnly ? 'primary' : 'secondary'} onClick={() => setFavoritesOnly(!favoritesOnly)}>★ Favorites</Button>
      </div>
      {note && <p className="text-sm text-forge-ink">{note}</p>}
      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-2 py-2 w-8"></th>
              <th className="text-left px-4 py-2">#</th>
              <th className="text-left px-4 py-2">Player</th>
              <th className="text-left px-4 py-2">Deck</th>
              <th className="text-left px-4 py-2">Record</th>
              <th className="text-right px-4 py-2">Pts</th>
              <th className="text-right px-4 py-2 whitespace-nowrap">{formatTiebreakers({}, tiebreakers).ordered.map((t) => TIEBREAKER_ABBR[t.key] ?? t.label).join(' / ')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {shown.map((e) => {
              const id = String(e.player.id)
              return (
                <Fragment key={id}>
                  <tr className={`cursor-pointer hover:bg-gray-50${favorites[id] ? ' bg-yellow-50' : ''}`} onClick={() => setOpen(open === id ? null : id)}>
                    <td className="px-2 py-2 text-center"><FavoriteStar active={Boolean(favorites[id])} onToggle={() => toggleFavorite(e.player.id, e.user_event_status.best_identifier)} /></td>
                    <td className="px-4 py-2 font-mono text-gray-500">{e.rank ?? '—'}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-x-2 max-sm:w-28 wrap-anywhere font-medium text-gray-900">
                        {e.user_event_status.best_identifier}<QualBadges playerId={e.player.id} /><DqBadge playerId={e.player.id} eventId={eventId} />
                        {e.user_event_status.registration_status === 'DROPPED' && <span className="text-xs font-normal text-gray-400">dropped</span>}
                      </div>
                      <div className="text-xs text-gray-400">{e.player.best_identifier}</div>
                    </td>
                    <td className="px-4 py-2"><InkIcons colors={inksById.get(id) ?? []} size={18} /></td>
                    <td className="px-4 py-2 font-mono text-gray-700 whitespace-nowrap">{e.match_record}</td>
                    <td className="px-4 py-2 text-right font-mono text-gray-700">{e.match_points}</td>
                    <td className="px-4 py-2 text-right font-mono text-gray-500 whitespace-nowrap">{e.rank == null ? '—' : formatTiebreakers(e, tiebreakers).ordered.map((t) => t.value).join(' / ')}</td>
                  </tr>
                  {open === id && (
                    <tr className="bg-gray-50">
                      <td colSpan={7} className="px-4 py-4 space-y-3">
                        <PlayerMatchHistory player={e} allMatches={matches} matchesLoading={false} structure={structure} />
                        {deckIds.has(id) && <PlayerDeck deckId={deckIds.get(id)} cardIndex={cardIndex} />}
                        <Link to={`/results/players/${id}`} className="inline-block text-sm text-forge-ink hover:underline">Tournament history ↗</Link>
                      </td>
                    </tr>
                  )}
                  {topCutSize && e.rank === topCutSize && (
                    <tr><td colSpan={7} className="border-t-2 border-forge px-4 py-1.5 text-xs font-display uppercase tracking-wide text-forge-ink">Top {topCutSize} cut</td></tr>
                  )}
                </Fragment>
              )
            })}
            {!shown.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-500">No player matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DlcHubPage() {
  const [params, setParams] = useSearchParams()
  const eventId = params.get('event') ?? CURRENT_DLC.events[0].eventId
  const search = params.get('q') ?? ''
  const openPlayer = params.get('player')
  const inkFilter = params.get('ink')?.split(',').filter((i) => VALID_INKS.includes(i)) ?? []
  // Defaults are left out of the URL; every change replaces the history entry.
  const setParam = (key, value, fallback) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (value === fallback || !value) next.delete(key)
    else next.set(key, value)
    return next
  }, { replace: true })
  const event = CURRENT_DLC.events.find((e) => e.eventId === eventId)
  const label = event?.label

  const [error, setError] = useState(null)
  // Favorites follow the signed-in account (Supabase) or, signed out, this browser.
  const { user, isLoading: authLoading } = useAuth()
  const userId = user?.id ?? null
  const [favorites, setFavorites] = useState({})
  useEffect(() => {
    if (!authLoading) loadFavorites(userId).then(setFavorites).catch((e) => setError(e.message))
  }, [authLoading, userId])
  const toggleFavorite = (playerId, name) => saveFavoriteToggle(userId, favorites, playerId, name).then(setFavorites).catch((e) => setError(e.message))

  // Every event's structure for the picker; the chosen event in full.
  const [structures, setStructures] = useState({})
  useEffect(() => {
    CURRENT_DLC.events.forEach((e) => fetchEventDetails(e.eventId)
      .then((d) => setStructures((s) => ({ ...s, [e.eventId]: structureOf(d) }))))
  }, [])
  const [data, setData] = useState(null)
  const refresh = useCallback(() => loadEvent(eventId).then((d) => setData({ eventId, ...d })).catch((e) => setError(e.message)), [eventId])
  useEffect(() => { refresh() }, [refresh])
  const liveStatus = useTournamentLiveUpdates(eventId, refresh)
  // The Play Hub's Pusher channel doesn't push match results: refetch when
  // the tab comes back into view and every 60s while it's visible.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    const id = setInterval(onVisible, 60000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(id)
    }
  }, [refresh])

  // Public decklists: each registration's deck id, there once Play Hub
  // publishes the lists (day 2 of a Main Event). The Top Cards and Decklists
  // tabs load every deck when one of them is opened; a player's row loads its own.
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards ?? []), [cards])
  const [registered, setRegistered] = useState(null)
  useEffect(() => {
    fetchAllRegistrations(eventId)
      .then((regs) => setRegistered({ eventId, deckIds: new Map(regs.filter((r) => r.deck_id).map((r) => [String(r.user.id), r.deck_id])) }))
      .catch((e) => setError(e.message))
  }, [eventId])
  const deckIds = useMemo(() => (registered?.eventId === eventId ? registered.deckIds : new Map()), [registered, eventId])
  const tabs = TABS.filter(([key]) => (key !== 'bestof' || event?.bestOf) && (!DECK_TABS.includes(key) || deckIds.size))
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'standings'
  const [loadedDecks, setLoadedDecks] = useState(null)
  const [deckCount, setDeckCount] = useState(0)
  const [cardSearch, setCardSearch] = useState('')
  const wantDecks = DECK_TABS.includes(tab) && loadedDecks?.eventId !== eventId
  useEffect(() => {
    if (!wantDecks) return
    const jobs = [...deckIds]
    let done = 0
    mapWithConcurrency(jobs, 8, ([, deckId]) => fetchDeck(deckId).finally(() => setDeckCount(++done)))
      .then((fetched) => setLoadedDecks({ eventId, byPlayer: new Map(jobs.map(([id], i) => [id, deckSummary(fetched[i])])) }))
      .catch((e) => setError(e.message))
  }, [wantDecks, deckIds, eventId])

  const live = data?.eventId === eventId ? data : null
  const bracketMatches = useMemo(() => live?.matches.filter((m) => live.structure.eliminationPhaseNames.includes(m.phase_name)) ?? [], [live])
  const swiss = useMemo(() => live?.matches.filter((m) => !live.structure.eliminationPhaseNames.includes(m.phase_name)) ?? [], [live])
  // Standings rebuilt from every reported Swiss match, so a round in progress
  // shows as its results come in: over the published standings, or over the
  // registrations from round 1's first played result until Play Hub publishes
  // one. Then the top cut by how far each player got.
  const rows = useMemo(() => {
    const base = live?.standings ?? (swiss.some((m) => m.player_match_relationships.length > 1 && reported(m)) ? live.roster : null)
    return base ? withTopCut(liveStandings(base, swiss), bracketMatches) : []
  }, [live, swiss, bracketMatches])
  // How much of the round Play Hub hasn't published yet is in.
  const liveRound = useMemo(() => {
    const round = Math.max(0, ...swiss.map((m) => m.round_number))
    if (!rows.length || round <= (live.structure.currentRoundNumber ?? 0)) return null
    const inRound = swiss.filter((m) => m.round_number === round)
    return { round, reported: inRound.filter(reported).length, total: inRound.length }
  }, [swiss, rows, live])
  // Standings, or the registered players until there are any (the Teams tab too).
  const players = useMemo(() => (rows.length ? rows : live?.roster ?? []), [rows, live])
  const inksById = useMemo(() => playerInks(live?.matches), [live])
  // The Metagame tab's rating-adjusted win rate: every player's archive rating
  // from before the event, loaded when the tab opens.
  const [rated, setRated] = useState(null)
  const eventDate = live?.structure.eventDate
  const ratedIds = tab === 'meta' && eventDate ? [...inksById.keys()].sort().join(',') : ''
  useEffect(() => {
    if (!ratedIds) return
    fetchRatingsBefore(ratedIds.split(','), eventDate).then((ratings) => setRated({ eventId, ratings })).catch((e) => setError(e.message))
  }, [ratedIds, eventDate, eventId])
  const champion = useMemo(() => live && finalResult(live.matches, live.structure.eliminationPhaseNames), [live])
  const names = useMemo(() => new Map(rows.map((e) => [String(e.player.id), e.user_event_status.best_identifier])), [rows])
  // Every loaded deck in standings order, and the top cut's once it is paired.
  const decks = useMemo(() => {
    const byPlayer = loadedDecks?.eventId === eventId ? loadedDecks.byPlayer : null
    return byPlayer && new Map(players.map((e) => String(e.player.id)).filter((id) => byPlayer.has(id)).map((id) => [id, byPlayer.get(id)]))
  }, [loadedDecks, eventId, players])
  const top8Decks = decks && bracketMatches.length ? rows.slice(0, 8).map((e) => decks.get(String(e.player.id))).filter(Boolean) : null
  const loadingDecks = <p className="text-sm text-gray-500">Loading decklists… {deckCount} of {deckIds.size}</p>
  const badges = usePairingBadges()
  const notesPathFor = (p1, p2) => casterNotesPath(p1, p2, (id) => rows.find((e) => String(e.player.id) === String(id))?.match_record ?? '', live?.structure.eventName, eventId)
  const noInks = <p className="text-sm text-gray-500">Play Hub shows no deck inks for this event.</p>

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title={`${CURRENT_DLC.name} Hub`}
        description={<>Every major event at {CURRENT_DLC.name}: live standings with the top cut, pairings, the bracket and the meta by ink pair.{live && <> {label}: {progressOf(live.structure, champion)}{liveStatus === 'connected' && ' · Live'} · {players.length} players{live.structure.timerIsRunning && live.structure.timerEndDatetime && <> · <RoundTimer end={live.structure.timerEndDatetime} /></>}.</>}</>}
        actions={<Button href={rphUrl(eventId)}>Play Hub ↗</Button>}
      />
      <EventPicker eventId={eventId} onChange={(id) => setParam('event', id, CURRENT_DLC.events[0].eventId)} structures={structures} />
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {champion && (
        <ChampionBanner title={`${CURRENT_DLC.name} ${label} Champion`} name={names.get(champion.winnerId)}
          href={`/dlc?${new URLSearchParams({ event: eventId, q: names.get(champion.winnerId) ?? '' })}`}
          score={champion.score} opponent={names.get(champion.loserId)} decks={[{ label: 'Deck', inks: inksById.get(champion.winnerId) ?? [] }]}
          shareUrl="inkbornforge.com/dlc" shareFilename={`${CURRENT_DLC.name}-${label}-champion.png`.toLowerCase().replace(/ /g, '-')} />
      )}
      <TrackedActivity key={eventId} allMatches={live?.matches} favorites={favorites} team={NO_TEAM} />
      {live && (
        <MyStanding standings={players} matches={live.matches} structure={live.structure}
          onOpen={(me) => setParams({ event: eventId, q: me.user_event_status.best_identifier, player: String(me.player.id) }, { replace: true })} />
      )}
      {live && <CutForecast standings={players} matches={live.matches} structure={live.structure} />}
      <Tabs className="mb-4">
        {tabs.map(([key, name]) => <Tab key={key} active={tab === key} onClick={() => setParam('tab', key, 'standings')}>{name}</Tab>)}
      </Tabs>

      {!live ? (
        <p className="text-sm text-gray-500">Loading standings and every round&apos;s matches…</p>
      ) : (
        <>
          {tab === 'standings' && (
            <StandingsTable eventId={eventId} rows={players} inksById={inksById} structure={live.structure} matches={live.matches} search={search} onSearchChange={(v) => setParam('q', v, '')}
              inks={inkFilter} onInksChange={(v) => setParam('ink', v.join(','), '')} favorites={favorites} toggleFavorite={toggleFavorite}
              open={openPlayer} setOpen={(id) => setParam('player', id, null)} deckIds={deckIds} cardIndex={cardIndex}
              note={!rows.length ? `${players.length} registered players. Standings start with round 1's first result.`
                : liveRound && `Live: ${liveRound.reported} of ${liveRound.total} round ${liveRound.round} results in. Points, tiebreakers and ranks are recalculated from them; Play Hub publishes its standings when the round ends.`} />
          )}
          {tab === 'pairings' && (
            <MatchesTab allMatches={live.matches} matchesLoading={false} favorites={favorites} toggleFavorite={toggleFavorite} badges={badges}
              searchTerm={search} onSearchChange={(v) => setParam('q', v, '')} currentEventId={eventId} notesPathFor={notesPathFor} />
          )}
          {tab === 'bracket' && (bracketMatches.length
            ? <EliminationBracket allMatches={live.matches} phaseNames={live.structure.eliminationPhaseNames} notesPathFor={notesPathFor} badges={badges} favorites={favorites} toggleFavorite={toggleFavorite} team={{}} currentEventId={eventId} />
            : live.structure.topCutSize === 8
              // ponytail: only a Top 8 is projected; a Top 16 (the CCQ) shows once it is paired.
              ? <ProjectedBracket rows={rows} inksOf={(id) => inksById.get(String(id)) ?? []} hrefOf={(id) => `/dlc?${new URLSearchParams({ event: eventId, q: names.get(String(id)) ?? '' })}`} />
              : <p className="text-sm text-gray-500">{live.structure.topCutSize ? `The bracket shows once the Top ${live.structure.topCutSize} is paired.` : 'This event has no top cut.'}</p>)}
          {tab === 'meta' && (inksById.size ? <InkMetaTab allMatches={live.matches} structure={live.structure} standings={rows} ratings={rated?.eventId === eventId ? rated.ratings : null} /> : noInks)}
          {tab === 'matrix' && (inksById.size ? <InkMatrixTab allMatches={live.matches} structure={live.structure} standings={rows} /> : noInks)}
          {tab === 'conversion' && (!inksById.size ? noInks
            : live.structure.cuts.some((c) => c.fromRoundId) ? <ConversionTab allMatches={live.matches} structure={live.structure} />
              : <p className="text-sm text-gray-500">Conversion shows once the first cut is decided.</p>)}
          {tab === 'cards' && (decks
            ? <TopCardsTab decks={[...decks.values()]} top8Decks={top8Decks} cardIndex={cardIndex} search={cardSearch} onSearchChange={setCardSearch}
                inks={inkFilter} onInksChange={(v) => setParam('ink', v.join(','), '')} />
            : loadingDecks)}
          {tab === 'decks' && (decks
            ? <DecklistsTab limit={DECKS_SHOWN} playerHref={(id) => `/dlc?${new URLSearchParams({ event: eventId, q: names.get(id) ?? '', player: id })}`} decks={decks} names={names} cardIndex={cardIndex}
                search={search} onSearchChange={(v) => setParam('q', v, '')} inks={inkFilter} onInksChange={(v) => setParam('ink', v.join(','), '')} />
            : loadingDecks)}
          {tab === 'bestof' && event?.bestOf && (!rows.length ? <p className="text-sm text-gray-500">Best Of shows once round 1 is reported.</p>
            : inksById.size ? <BestOfTab standings={rows} inksById={inksById} allMatches={live.matches} structure={live.structure} standingsLabel={champion || live.structure.finished ? 'Final standings' : 'Live standings'} />
              : noInks)}
          {tab === 'teams' && (
            <TeamsTab standings={players} topCut={live.structure.topCutSize} where={`in ${label}`}
              playerHref={(e) => `/dlc?${new URLSearchParams({ event: eventId, q: e.user_event_status.best_identifier })}`}
              deckColumns={[{ key: 'deck', label: 'Deck', inksOf: (id) => inksById.get(id) ?? [] }]}
              structure={live.structure} />
          )}
        </>
      )}
    </div>
  )
}
