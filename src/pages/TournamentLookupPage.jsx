import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchEventDetails, fetchAllStandings, fetchAllRegistrations, fetchAllRoundMatches } from '../lib/tournamentApi'
import { extractEventId, getTournamentStructure, rphEventUrl } from '../lib/tournamentStructure'
import { deckIdsByPlayer, matchesPlayerName, recordLookup, registrationsToRosterEntries } from '../lib/tournamentStandings'
import { lookupRows } from '../lib/tournamentLookup'
import { getRecents, saveRecent, removeRecent } from '../lib/tournamentRecents'
import { finalResult } from '../lib/bracket'
import { VALID_INKS } from '../lib/inkColors'
import { ProjectedBracket } from '../components/ProjectedBracket'
import { ChampionBanner } from '../components/ChampionBanner'
import { CutForecast } from '../components/CutOutlook'
import { MyStanding } from '../components/MyStanding'
import { TrackedActivity } from '../components/TrackedActivity'
import { EliminationBracket } from '../components/EliminationBracket'
import { MatchesTab } from '../components/MatchesTab'
import { usePairingBadges } from '../hooks/usePairingBadges'
import { fetchTeams } from '../lib/tournamentHistoryApi'
import { activeTeams, teamsAtEvent } from '../lib/teams'
import { useLiveMajors } from '../hooks/useLiveMajors'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { useRefreshWhileVisible } from '../hooks/useRefreshWhileVisible'
import { useScoutedInks } from '../hooks/useScoutedInks'
import { PageHeader } from '../components/ui/PageHeader'
import { InkMetaTab, InkMatrixTab, BestOfTab, ConversionTab } from '../components/InkPairStats'
import { EventPicker } from '../components/tournamentLookup/EventPicker'
import { EventInfoStrip, EventDetailsCard } from '../components/tournamentLookup/EventSummary'
import { FieldStrength } from '../components/tournamentLookup/FieldStrength'
import { LookupTabs } from '../components/tournamentLookup/LookupTabs'
import { RosterPanel, RosterTable, StandingsPanel } from '../components/tournamentLookup/PlayersTable'
import { TeamsPanel } from '../components/tournamentLookup/TeamsPanel'
import { PlayerDetail } from '../components/tournamentLookup/PlayerDetail'
import { shareFilename } from '../lib/tournamentShareParts'
import { playerInks } from '../lib/tournamentInks'
import { withScoutedInks, scoutedPlayerCount } from '../lib/scoutedInks'
import { casterNotesPath } from '../lib/streamOverlay'
import { loadFavorites, toggleFavorite as saveFavoriteToggle } from '../lib/tournamentFavorites'
import { useAuth } from '../hooks/useAuth'
import { useToolUsed } from '../hooks/useToolUsed'

const VALID_TABS = ['standings', 'matches', 'bracket', 'meta', 'matrix', 'conversion', 'bestof', 'favorites', 'team', 'roster']
const byRank = (a, b) => (a.rank ?? 0) - (b.rank ?? 0)

export function TournamentLookupPage() {
  const [eventUrl, setEventUrl] = useState('')
  const [allStandings, setAllStandings] = useState(null)
  useToolUsed('/tournament-lookup', 'event_loaded', allStandings?.length > 0)
  const [structure, setStructure] = useState(null)
  const [player, setPlayer] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  // Play Hub's matches as fetched; `allMatches` below adds the scouted inks.
  const [rawMatches, setAllMatches] = useState(null)
  const [matchesLoading, setMatchesLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('standings')
  // Favorites follow the signed-in account (Supabase) or, signed out, this
  // browser (localStorage); reloaded whenever the auth user changes.
  const { user, isLoading: authLoading } = useAuth()
  const userId = user?.id ?? null
  // Ink scouting: the signed-in user's and their scouting team's inks for this
  // event's players, stamped onto the matches wherever Play Hub shows none.
  const [currentEventId, setCurrentEventId] = useState(null)
  const { scouted, scout } = useScoutedInks(userId, currentEventId, setError)
  const allMatches = useMemo(() => rawMatches && withScoutedInks(rawMatches, scouted), [rawMatches, scouted])
  const inksById = useMemo(() => playerInks(allMatches), [allMatches])
  const scoutedCount = useMemo(() => scoutedPlayerCount(allMatches), [allMatches])
  // Play Hub's own inks, to mark the scouted ones apart in Standings.
  const rawInksById = useMemo(() => playerInks(rawMatches), [rawMatches])
  const [favorites, setFavorites] = useState({})
  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    loadFavorites(userId)
      .then((favs) => { if (!cancelled) setFavorites(favs) })
      .catch((err) => { if (!cancelled) setError(`Failed to load favorites: ${err.message}`) })
    return () => { cancelled = true }
  }, [authLoading, userId])
  // Deep-link support (?event=<id>&tab=<tab>&q=<search>) — a caster can
  // share the current URL and it reloads straight into the same event/tab/
  // search instead of a blank page. Only the *initial* read matters: after
  // mount, state flows one-way into the URL via the sync effects below, so
  // we never re-read params and fight the user's own navigation.
  const [searchParams, setSearchParams] = useSearchParams()
  const [initialParams] = useState(() => ({
    event: searchParams.get('event'),
    tab: searchParams.get('tab'),
    q: searchParams.get('q'),
    team: searchParams.get('team'),
    player: searchParams.get('player'),
    ink: searchParams.get('ink'),
  }))
  // The Standings ink filter (?ink=): a player shows when their deck has every selected ink.
  const [inkFilter, setInkFilter] = useState(() => initialParams.ink?.split(',').filter((i) => VALID_INKS.includes(i)) ?? [])

  // The Teams tab: every Team Tracker directory team with a member in this
  // event, ranked, with a drill-in per team. The drilled team's slug rides in
  // the URL (?team=) like the event, so a team page can deep-link straight to
  // "this team at this event". `team` keeps the { [id]: { name } } shape the
  // tables, match filter and ticker already read, for the drilled team.
  const [teams, setTeams] = useState([])
  const [teamSlug, setTeamSlug] = useState(initialParams.team)
  const selectedTeam = teams.find((t) => t.slug === teamSlug) ?? null
  const team = useMemo(
    () => Object.fromEntries((selectedTeam?.members ?? []).map((m) => [String(m.playerId), { name: m.playerName }])),
    [selectedTeam]
  )
  // Majors on now are the event switcher above the link box, CCQs first;
  // the ones still to start stay in the collapsed list.
  const liveMajors = useLiveMajors(true)
  const majorsNow = (liveMajors ?? []).filter((e) => e.displayStatus === 'inProgress')
    .sort((a, b) => (b.label === 'CCQ') - (a.label === 'CCQ'))
  const majorsUpcoming = liveMajors?.filter((e) => e.displayStatus !== 'inProgress') ?? null

  useEffect(() => {
    fetchTeams()
      .then((data) => setTeams(activeTeams(data.teams)))
      .catch(() => {})
  }, [])

  const [roster, setRoster] = useState(null)
  const [rosterMode, setRosterMode] = useState(false)
  const [recents, setRecents] = useState(getRecents)
  // Player id → Play Hub deck id, once the event publishes its decklists:
  // { eventId, ids: Map }, for the Notes ↗ links' d1/d2.
  const [deckIds, setDeckIds] = useState(null)
  const [lastLiveUpdateAt, setLastLiveUpdateAt] = useState(null)
  // Instantiated once so MatchesTab and EliminationBracket share one badge
  // cache — elimination matches also appear in allMatches, so there's real
  // overlap to save on when switching tabs.
  const pairingBadges = usePairingBadges()
  // Caster notes link for one match (Matches tab rows and bracket cards).
  const notesPathFor = (p1, p2) => {
    const decks = deckIds?.eventId === currentEventId ? [p1, p2].map((p) => deckIds.ids.get(String(p.player.id))) : []
    return casterNotesPath(p1, p2, recordLookup(allStandings), structure?.eventName, currentEventId, decks)
  }

  // A shared deep link takes priority over the localStorage "last viewed"
  // restore below — otherwise a caster following someone else's link would
  // just get bounced to whatever tournament they personally looked at last.
  useEffect(() => {
    if (initialParams.event) {
      const url = rphEventUrl(initialParams.event)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEventUrl(url)
      loadStandings(url).then((standings) => {
        const linked = standings?.find((e) => String(e.player.id) === initialParams.player)
        if (linked) setPlayer(linked)
        if (initialParams.tab && VALID_TABS.includes(initialParams.tab)) setActiveTab(initialParams.tab)
        if (initialParams.q) setSearchTerm(initialParams.q)
      })
    } else if (recents.length > 0) {
      loadEvent(recents[0].url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // One-way sync of the loaded event/tab/search back into the URL so the
  // current browser URL is always a valid share link for what's on screen.
  useEffect(() => {
    if (!currentEventId) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('event', currentEventId)
        next.set('tab', activeTab)
        if (searchTerm) next.set('q', searchTerm)
        else next.delete('q')
        if (teamSlug) next.set('team', teamSlug)
        else next.delete('team')
        if (player) next.set('player', player.player.id)
        else next.delete('player')
        if (inkFilter.length) next.set('ink', inkFilter.join(','))
        else next.delete('ink')
        return next
      },
      { replace: true }
    )
  }, [currentEventId, activeTab, searchTerm, teamSlug, player, inkFilter, setSearchParams])

  // Pedigree badges for the whole Standings list (not just Matches/Bracket)
  // so a caster scanning standings can spot a notable player without
  // switching tabs. usePairingBadges chunks this internally, so a huge
  // DLC's full player list is safe to request in one call.
  useEffect(() => {
    if (!allStandings) return
    pairingBadges.ensureBadges(allStandings.map((entry) => entry.player.id), [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStandings])

  function toggleFavorite(playerId, name) {
    saveFavoriteToggle(userId, favorites, playerId, name)
      .then(setFavorites)
      .catch((err) => setError(`Failed to save favorite: ${err.message}`))
  }

  function loadEvent(url) {
    setEventUrl(url)
    loadStandings(url)
  }

  // The event's matches, round by round in parallel; they arrive on their own,
  // after the standings.
  function loadMatches(eventId, eventDetails) {
    setMatchesLoading(true)
    fetchAllRoundMatches(eventId, eventDetails)
      .then((matches) => setAllMatches(matches))
      .catch(() => setAllMatches([]))
      .finally(() => setMatchesLoading(false))
  }

  // The same in the background: a failed refresh keeps the matches on screen.
  function refreshMatches(eventDetails) {
    fetchAllRoundMatches(currentEventId, eventDetails)
      .then((matches) => setAllMatches(matches))
      .catch(() => {})
  }

  async function loadStandings(url) {
    if (!url) {
      setError('Please enter event URL')
      return
    }

    const eventId = extractEventId(url)
    if (!eventId) {
      setError('Invalid event URL. Format: https://tcg.ravensburgerplay.com/events/12345')
      return
    }

    setLoading(true)
    setError(null)
    setPlayer(null)
    setAllStandings(null)
    setRoster(null)
    setRosterMode(false)
    setSearchTerm('')
    setAllMatches(null)
    setCurrentEventId(null)

    try {
      const eventDetails = await fetchEventDetails(eventId)
      const tournamentStructure = getTournamentStructure(eventDetails)

      setStructure(tournamentStructure)
      setCurrentEventId(eventId)
      if (tournamentStructure?.decklistsPublished) {
        fetchAllRegistrations(eventId)
          .then((regs) => setDeckIds({ eventId, ids: deckIdsByPlayer(regs) }))
          .catch((e) => console.error('Decklist ids for Notes links:', e)) // the links go without decks
      }
      setRecents(saveRecent({
        eventId,
        url,
        eventName: tournamentStructure?.eventName ?? null,
        lastViewedAt: Date.now(),
      }))

      if (!tournamentStructure?.currentRoundId) {
        // No round has generated standings yet — fall back to the registered
        // roster so users can start favoriting players early.
        // That includes all of round 1: RPH posts its pairings (and their
        // results as they come in) before it generates any standings, so
        // once a round has started its matches load and show beside it.
        const regs = await fetchAllRegistrations(eventId)
        setRoster(registrationsToRosterEntries(regs))
        setRosterMode(true)
        setActiveTab(tournamentStructure?.activeRoundId ? 'matches' : 'roster')
        if (tournamentStructure?.activeRoundId) loadMatches(eventId, eventDetails)
        return
      }

      setRosterMode(false)
      setActiveTab('standings')

      const normalized = await fetchAllStandings(tournamentStructure.currentRoundId, tournamentStructure.eventId)
      setAllStandings(normalized)
      loadMatches(eventId, eventDetails)
      return normalized
    } catch (err) {
      setError(err.message || 'Failed to fetch tournament data')
    } finally {
      setLoading(false)
    }
  }

  // Called on live-update pushes — re-fetches in the background without
  // resetting the UI (selected player, active tab, search term stay put).
  async function refreshLiveData() {
    if (!currentEventId) return
    try {
      const eventDetails = await fetchEventDetails(currentEventId)
      const tournamentStructure = getTournamentStructure(eventDetails)
      setStructure(tournamentStructure)

      if (!tournamentStructure?.currentRoundId) {
        // No standings yet — refresh the roster (new registrations) and, once
        // round 1 has started, its matches.
        const regs = await fetchAllRegistrations(currentEventId)
        setRoster(registrationsToRosterEntries(regs))
        if (tournamentStructure?.activeRoundId) refreshMatches(eventDetails)
        setLastLiveUpdateAt(Date.now())
        return
      }

      const normalized = await fetchAllStandings(tournamentStructure.currentRoundId, tournamentStructure.eventId)
      setAllStandings(normalized)

      // The event just started (or standings just generated for the first
      // time) while the roster fallback was showing — switch over to it.
      setRosterMode((wasRosterMode) => {
        if (wasRosterMode) {
          setRoster(null)
          setActiveTab('standings')
        }
        return false
      })

      // Keep an open player-detail view's numbers current without kicking
      // the user back to the list.
      setPlayer((prev) => (prev ? normalized.find((e) => e.player.id === prev.player.id) ?? prev : prev))

      refreshMatches(eventDetails)
      setLastLiveUpdateAt(Date.now())
    } catch {
      // Best-effort — a failed background refresh shouldn't disrupt the page.
    }
  }

  const { rows, liveRound } = useMemo(() => lookupRows({ allMatches, structure, allStandings, roster }), [allMatches, structure, allStandings, roster])

  const hasBracket = Boolean(allMatches?.some((m) => structure?.eliminationPhaseNames.includes(m.phase_name)))
  // ponytail: only a Top 8 is projected, as on the DLC hub; a larger cut shows once it is paired.
  const projectBracket = !hasBracket && structure?.topCutSize === 8 && Boolean(allStandings && rows)
  const champion = useMemo(() => (hasBracket ? finalResult(allMatches, structure.eliminationPhaseNames) : null), [hasBracket, allMatches, structure])
  const nameOf = (id) => rows?.find((e) => String(e.player.id) === id)?.user_event_status.best_identifier

  const term = searchTerm.toLowerCase()
  const matchesSearch = (entry) => !term || matchesPlayerName(entry, term)
  const filteredStandings = (rows ?? allStandings)?.filter((entry) =>
    (!inksById.size || inkFilter.every((i) => inksById.get(String(entry.player.id))?.includes(i))) && matchesSearch(entry))
  const filteredRoster = (rows ?? roster)?.filter(matchesSearch)

  const rosterOrStandings = rows ?? allStandings ?? roster ?? []
  // The player view (ID analysis, Cut Outlook) reads Play Hub's published row.
  const selectPlayer = (entry) => setPlayer(allStandings.find((e) => e.player.id === entry.player.id))
  const favoritedEntries = rosterOrStandings.filter((entry) => favorites[String(entry.player.id)]).sort(byRank)
  const teamEntries = rosterOrStandings.filter((entry) => team[String(entry.player.id)]).sort(byRank)
  const teamRows = teamsAtEvent(teams, rosterOrStandings, structure?.topCutSize)
  // What every player table here shares; a row opens the player once the event has standings.
  const table = { eventId: currentEventId, favorites, team, toggleFavorite, inksById, onSelect: rosterMode ? undefined : selectPlayer }
  const showInks = inksById.size > 0
  const cutsDecided = Boolean(structure?.cuts.some((c) => c.fromRoundId))

  // Live push notifications from Ravensburger's own Pusher channel trigger a
  // silent background refresh — see tournamentLive.js and the "Live updates"
  // section of the ravensburger-tournament-api skill for what's confirmed.
  const liveStatus = useTournamentLiveUpdates(currentEventId, refreshLiveData)
  // refreshLiveData is recreated every render, but it reads other state via
  // functional setState updaters, so the one from the render that loaded the
  // event stays correct.
  useRefreshWhileVisible(currentEventId, refreshLiveData)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Tournament Lookup"
        description="Load standings and select yourself to see your rank, tiebreakers, and ID eligibility."
      />

      <EventPicker
        eventUrl={eventUrl}
        onUrlChange={(url) => { setEventUrl(url); setError(null) }}
        onLoad={loadEvent}
        loading={loading}
        currentEventId={currentEventId}
        majorsNow={majorsNow}
        majorsUpcoming={majorsUpcoming}
        recents={recents}
        onRemoveRecent={(eventId) => setRecents(removeRecent(eventId))}
      />

      {error && (
        <div className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-lg p-4 mb-6">
          {error}
        </div>
      )}

      {structure && <EventInfoStrip structure={structure} playerCount={(allStandings ?? roster)?.length ?? null} liveStatus={liveStatus} lastLiveUpdateAt={lastLiveUpdateAt} />}
      {structure && <EventDetailsCard structure={structure} />}
      {structure && !player && <FieldStrength entries={rosterOrStandings} eventId={currentEventId} eventDate={structure.eventDate} />}

      {!player && <MyStanding standings={rows ?? allStandings} matches={allMatches} structure={structure} onOpen={allStandings ? selectPlayer : undefined} />}
      {!player && <CutForecast standings={rows ?? allStandings} matches={allMatches} structure={structure} />}
      {champion && !player && (
        <ChampionBanner title={`${structure.eventName} Champion`} name={nameOf(champion.winnerId)} href={`/results/players/${champion.winnerId}`}
          score={champion.score} opponent={nameOf(champion.loserId)} decks={[{ label: 'Deck', inks: inksById.get(champion.winnerId) ?? [] }]}
          shareUrl="inkbornforge.com/tournament-lookup" shareFilename={shareFilename(structure, 'champion')} />
      )}

      {(allStandings || roster) && !player && (
        <LookupTabs
          active={activeTab}
          onChange={setActiveTab}
          show={{
            roster: rosterMode,
            matches: !rosterMode || Boolean(structure?.activeRoundId),
            bracket: hasBracket || projectBracket,
            inks: showInks,
            conversion: cutsDecided,
            bestOf: Boolean(allStandings),
          }}
          matchesLoading={matchesLoading}
          matchCount={allMatches ? allMatches.length : null}
          favoriteCount={favoritedEntries.length}
          teamCount={teamRows.length}
        />
      )}

      {/* Tracked Player Activity ticker: persistent across tabs, session-only, reset per event */}
      <TrackedActivity key={currentEventId} allMatches={allMatches} favorites={favorites} team={team} hidden={!allStandings || Boolean(player)} />

      {allStandings && !player && activeTab === 'standings' && (
        <StandingsPanel
          search={searchTerm}
          onSearchChange={setSearchTerm}
          inks={inkFilter}
          onInksChange={showInks ? setInkFilter : undefined}
          liveRound={liveRound}
          table={{
            ...table,
            onSelect: selectPlayer,
            entries: filteredStandings ?? [],
            tiebreakers: structure?.tiebreakers ?? [],
            cutSize: structure?.topCutSize,
            hasPedigree: pairingBadges.hasPedigree,
            rawInksById,
          }}
        />
      )}

      {(allStandings || allMatches || matchesLoading) && !player && activeTab === 'matches' && (
        <MatchesTab
          allMatches={allMatches}
          matchesLoading={matchesLoading}
          favorites={favorites}
          team={team}
          badges={pairingBadges}
          toggleFavorite={toggleFavorite}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          currentEventId={currentEventId}
          notesPathFor={notesPathFor}
          scout={scout}
        />
      )}

      {/* Bracket tab (elimination phase, visualized as a bracket) */}
      {allStandings && !player && activeTab === 'bracket' && (
        <div className="space-y-3">
          {projectBracket ? (
            <ProjectedBracket rows={rows} inksOf={(id) => inksById.get(String(id)) ?? []} hrefOf={(id) => `/results/players/${id}`} />
          ) : (
            <EliminationBracket
              allMatches={allMatches}
              phaseNames={structure?.eliminationPhaseNames ?? []}
              notesPathFor={notesPathFor}
              badges={pairingBadges}
              favorites={favorites}
              team={team}
              toggleFavorite={toggleFavorite}
              currentEventId={currentEventId}
            />
          )}
        </div>
      )}

      {/* Ink pair tabs (events that show players' deck inks on pairings, or with scouted inks) */}
      {scoutedCount > 0 && !player && ['meta', 'matrix', 'conversion', 'bestof'].includes(activeTab) && (
        <p className="text-sm text-forge-ink mb-3">Includes scouted inks for {scoutedCount} player{scoutedCount === 1 ? '' : 's'}.</p>
      )}
      {showInks && !player && activeTab === 'meta' && <InkMetaTab allMatches={allMatches} structure={structure} standings={allStandings} />}
      {showInks && !player && activeTab === 'matrix' && <InkMatrixTab allMatches={allMatches} structure={structure} standings={allStandings} />}
      {showInks && !player && activeTab === 'conversion' && cutsDecided && <ConversionTab allMatches={allMatches} structure={structure} />}
      {showInks && allStandings && !player && activeTab === 'bestof' && (
        <BestOfTab
          standings={allStandings}
          inksById={inksById}
          allMatches={allMatches}
          structure={structure}
          standingsLabel={`Standings after ${structure?.isElimination ? `${structure.currentPhaseName || 'Elimination'} round` : 'Round'} ${structure?.currentRoundNumber}`}
        />
      )}

      {rosterMode && roster && !player && activeTab === 'roster' && (
        <RosterPanel
          note={structure?.activeRoundId
            ? `Round ${structure.activeRoundNumber} is under way and RPH hasn't published standings yet. Its pairings and results are on the Matches tab. The registered players are below, ranked by the results in so far.`
            : "No active round yet, so there are no standings for this event. The registered roster is below so you can favorite players ahead of round 1."}
          search={searchTerm}
          onSearchChange={setSearchTerm}
          table={{ ...table, entries: filteredRoster ?? [] }}
        />
      )}

      {(allStandings || roster) && !player && activeTab === 'favorites' && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <RosterTable
            {...table}
            entries={favoritedEntries}
            emptyMessage="No favorited players yet. Tap the star next to a player in the Standings/Roster tab to track them here."
          />
        </div>
      )}

      {(allStandings || roster) && !player && activeTab === 'team' && (
        <TeamsPanel teamRows={teamRows} selectedTeam={selectedTeam} teamEntries={teamEntries} structure={structure} onPickTeam={(slug) => setTeamSlug(slug || null)} table={table} />
      )}

      {player && (
        <PlayerDetail
          player={player}
          structure={structure}
          allStandings={allStandings}
          allMatches={allMatches}
          matchesLoading={matchesLoading}
          hasBracket={hasBracket}
          favorites={favorites}
          team={team}
          toggleFavorite={toggleFavorite}
          eventId={currentEventId}
          scout={scout}
          onBack={() => setPlayer(null)}
        />
      )}

    </div>
  )
}
