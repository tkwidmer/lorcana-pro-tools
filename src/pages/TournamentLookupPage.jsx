import { useState, useEffect, useMemo, Fragment } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  fetchEventDetails,
  getTournamentStructure,
  fetchAllStandings,
  extractEventId,
  fetchAllRegistrations,
  registrationsToRosterEntries,
  fetchAllRoundMatches,
  formatTiebreakers,
  analyzeId,
  cutResult,
  analyzeAdvancement,
  liveStandings,
  matchResultForPlayer,
} from '../lib/tournamentApi'
import { withTopCut, finalResult } from '../lib/bracket'
import { VALID_INKS } from '../lib/inkColors'
import { InkToggles } from '../components/InkToggles'
import { ProjectedBracket } from '../components/ProjectedBracket'
import { ChampionBanner } from '../components/ChampionBanner'
import { PlayerMatchHistory } from '../components/PlayerMatchHistory'
import { CutForecast, CutOutlook } from '../components/CutOutlook'
import { MyStanding } from '../components/MyStanding'
import { TrackedActivity } from '../components/TrackedActivity'
import { EliminationBracket } from '../components/EliminationBracket'
import { MatchesTab } from '../components/MatchesTab'
import { FavoriteStar, TeamBadge, QualBadges, DqBadge } from '../components/PlayerTags'
import { usePairingBadges } from '../hooks/usePairingBadges'
import { fetchTeams } from '../lib/tournamentHistoryApi'
import { teamLiveSummary, teamsAtEvent, topTeamsByBestPlacement } from '../lib/teams'
import { TeamLogo } from '../components/TeamLogo'
import { LiveMajorsDetails, LiveMajorsList, LiveStatus } from '../components/LiveMajorsList'
import { useLiveMajors } from '../hooks/useLiveMajors'
import { useTournamentLiveUpdates } from '../hooks/useTournamentLiveUpdates'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { InkIcons } from '../components/InkIcons'
import { InkMetaTab, InkMatrixTab, BestOfTab, ConversionTab } from '../components/InkPairStats'
import { ShareDownloadLink } from '../components/ShareDownloadLink'
import { renderTeamsShareImage, shareFilename } from '../lib/tournamentLookupShareImage'
import { playerInks } from '../lib/tournamentInks'
import { resolveScouted, withScoutedInks, scoutedPlayerCount } from '../lib/scoutedInks'
import { loadScouted, saveScouted, loadScoutingTeam } from '../lib/scoutedInksStore'
import { casterNotesPath } from '../lib/streamOverlay'
import { loadFavorites, toggleFavorite as saveFavoriteToggle } from '../lib/tournamentFavorites'
import { useAuth } from '../hooks/useAuth'
import { useToolUsed } from '../hooks/useToolUsed'

const TIEBREAKER_ABBR = { opponent_match_win_percentage: 'OMW', game_win_percentage: 'GW', opponent_game_win_percentage: 'OGW' }
const rphUrl = (eventId) => `https://tcg.ravensburgerplay.com/events/${eventId}`
const reported = (m) => m.player_match_relationships.length > 1 && matchResultForPlayer(m, m.player_match_relationships[0].player.id).result !== 'IN PROGRESS'

const NO_ROWS = []

const RECENTS_KEY = 'lorcana_tournament_recents'
const MAX_RECENTS = 8

// Minimal per-tournament bookmarks — enough to reload standings and show a
// label, without persisting the (large, ever-changing) standings/roster data
// itself. Most-recently-viewed first, capped at MAX_RECENTS.
function getRecents() {
  try { return JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]') } catch { return [] }
}

function saveRecent(entry) {
  const next = [entry, ...getRecents().filter((t) => t.eventId !== entry.eventId)].slice(0, MAX_RECENTS)
  localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  return next
}

function removeRecent(eventId) {
  const next = getRecents().filter((t) => t.eventId !== eventId)
  localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  return next
}

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatAgo(at) {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000))
  return seconds < 5 ? 'just now' : seconds < 60 ? `${seconds}s ago` : `${Math.floor(seconds / 60)}m ago`
}

// Ticks its own "Xs ago" text every second, so the parent doesn't need a
// page-wide re-render just to keep this one label current.
function LastLiveUpdate({ at }) {
  const [label, setLabel] = useState(null)
  useEffect(() => {
    if (!at) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLabel(null)
      return
    }
    setLabel(formatAgo(at))
    const id = setInterval(() => setLabel(formatAgo(at)), 1000)
    return () => clearInterval(id)
  }, [at])

  if (!label) return null
  return <span className="text-gray-400 text-xs">Updated {label}</span>
}

const CUT_STATUS_STYLES = {
  locked:      { bg: 'bg-green-50',  border: 'border-green-200',  text: 'text-green-800',  label: (cut) => `Locked into the top ${cut}`,         detail: (cut) => `Fewer than ${cut} players can still reach your points, even if you lose out.` },
  safe:        { bg: 'bg-green-50',  border: 'border-green-200',  text: 'text-green-800',  label: () => 'Safe to ID',                            detail: (cut) => `Even if everyone who could pass you wins, you stay in the top ${cut}.` },
  borderline:  { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-800', label: () => 'Borderline: check tiebreakers',        detail: () => 'An ID holds only if enough of the players level with you lose their last round.' },
  danger:      { bg: 'bg-red-50',    border: 'border-red-200',    text: 'text-red-800',    label: () => 'Do not ID: you need the win',          detail: () => 'Too many players can pass you if you draw.' },
  contending:  { bg: 'bg-gray-50',   border: 'border-gray-200',   text: 'text-gray-800',   label: (cut) => `In contention for the top ${cut}`,   detail: () => 'Projected from the current standings, assuming each remaining round splits every points group in half.' },
  eliminated:  { bg: 'bg-red-50',    border: 'border-red-200',    text: 'text-red-800',    label: (cut) => `Out of top ${cut} contention`,        detail: (cut) => `${cut} players are already beyond your best possible finish.` },
}

// "12 pts" as a W-L record over the whole Swiss, when it is one (no draws).
function pointsAsRecord(points, totalRounds) {
  if (points === null || points % 3 !== 0 || points / 3 > totalRounds) return `${points} pts`
  return `${points / 3}-${totalRounds - points / 3} (${points} pts)`
}

// Shared by the Favorites and Team tabs — a flat roster of standings entries
// with the same favorite toggle, team mark and click-through as the main Standings table.
function RosterTable({ entries, favorites, team, toggleFavorite, onSelectPlayer, emptyMessage, inksById, eventId, disableSelect = false }) {
  if (entries.length === 0) {
    return <p className="text-sm text-gray-500 py-8 text-center px-4">{emptyMessage}</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[480px]">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="text-center px-2 py-2 w-8 sm:w-16"></th>
            <th className="text-left px-4 py-2 w-12"><span className="max-sm:hidden">Rank</span><span className="sm:hidden">#</span></th>
            <th className="text-left px-4 py-2">Player</th>
            <th className="text-right px-4 py-2">Record</th>
            <th className="text-right px-4 py-2">Pts</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const dropped = entry.user_event_status.registration_status === 'DROPPED'
            const isFavorite = Boolean(favorites[String(entry.player.id)])
            const onTeam = Boolean(team[String(entry.player.id)])
            return (
              <tr
                key={entry.id}
                onClick={disableSelect ? undefined : () => onSelectPlayer(entry)}
                className={`border-t border-gray-100 transition-colors${disableSelect ? '' : ' hover:bg-gray-50 cursor-pointer'}${dropped ? ' opacity-50' : ''}${isFavorite || onTeam ? ' bg-yellow-50' : ''}`}
              >
                <td className="px-2 py-2.5">
                  <div className="flex items-center justify-center gap-1">
                    <FavoriteStar
                      active={isFavorite}
                      onToggle={() => toggleFavorite(entry.player.id, entry.user_event_status.best_identifier)}
                    />
                    {onTeam && <TeamBadge />}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-gray-500 font-medium">{entry.rank ?? '—'}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 max-sm:max-w-40 wrap-anywhere">
                    <Link
                      to={`/results/players/${entry.player.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-gray-900 hover:underline"
                    >
                      {entry.user_event_status.best_identifier}
                    </Link>
                    <QualBadges playerId={entry.player.id} eventId={eventId} />
                    <DqBadge playerId={entry.player.id} eventId={eventId} />
                    <InkIcons colors={inksById?.get(String(entry.player.id))} size={16} />
                    {dropped && (
                      <span className="text-xs text-gray-400 font-normal">dropped</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400">{entry.player.best_identifier}</div>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-gray-900 whitespace-nowrap">{entry.match_record}</td>
                <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{entry.match_points}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function TournamentLookupPage() {
  const [eventUrl, setEventUrl] = useState('')
  const [allStandings, setAllStandings] = useState(null)
  useToolUsed('/tournament-lookup', 'event_loaded', allStandings?.length > 0)
  const [structure, setStructure] = useState(null)
  const [player, setPlayer] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [timeRemaining, setTimeRemaining] = useState(null)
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
  const [scoutData, setScoutData] = useState({ eventId: null, rows: [] })
  const scoutRows = scoutData.eventId === currentEventId ? scoutData.rows : NO_ROWS
  const [scoutNames, setScoutNames] = useState({})
  const scouted = useMemo(() => resolveScouted(scoutRows, userId, scoutNames), [scoutRows, userId, scoutNames])
  const allMatches = useMemo(() => rawMatches && withScoutedInks(rawMatches, scouted), [rawMatches, scouted])
  const inksById = useMemo(() => playerInks(allMatches), [allMatches])
  const scoutedCount = useMemo(() => scoutedPlayerCount(allMatches), [allMatches])
  // Play Hub's own inks, to mark the scouted ones apart in Standings.
  const rawInksById = useMemo(() => playerInks(rawMatches), [rawMatches])
  useEffect(() => {
    if (!userId || !currentEventId) return
    const fail = (err) => setError(`Failed to load scouted inks: ${err.message}`)
    const load = () => loadScouted(currentEventId).then((rows) => setScoutData({ eventId: currentEventId, rows })).catch(fail)
    load()
    loadScoutingTeam().then((team) => setScoutNames(Object.fromEntries((team?.members ?? []).map((m) => [m.id, m.name])))).catch(fail)
    // Teammates' scouting arrives on the same 60s beat as the matches.
    const id = setInterval(load, 60000)
    return () => clearInterval(id)
  }, [userId, currentEventId])
  const scout = {
    signedIn: Boolean(userId),
    save: (playerId, inks) => {
      const mine = (r) => r.user_id === userId && r.player_id === String(playerId)
      setScoutData({ eventId: currentEventId, rows: [...scoutRows.filter((r) => !mine(r)), ...(inks.length ? [{ user_id: userId, player_id: String(playerId), inks, updated_at: new Date().toISOString() }] : [])] })
      saveScouted(userId, currentEventId, playerId, inks).catch((err) => setError(`Failed to save scouted inks: ${err.message}`))
    },
  }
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
      .then((data) => setTeams(data.teams.filter((t) => !t.disbandedOn)))
      .catch(() => {})
  }, [])

  function pickTeam(slug) {
    setTeamSlug(slug || null)
  }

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
    return casterNotesPath(p1, p2, (id) => allStandings?.find((e) => String(e.player.id) === String(id))?.match_record ?? '', structure?.eventName, currentEventId, decks)
  }



  useEffect(() => {
    if (!structure?.timerEndDatetime || !structure?.timerIsRunning) {
       
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimeRemaining(null)
      return
    }
    function tick() {
      setTimeRemaining(Math.max(0, Math.floor((new Date(structure.timerEndDatetime) - Date.now()) / 1000)))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [structure?.timerEndDatetime, structure?.timerIsRunning])

  // A shared deep link takes priority over the localStorage "last viewed"
  // restore below — otherwise a caster following someone else's link would
  // just get bounced to whatever tournament they personally looked at last.
  useEffect(() => {
    const VALID_TABS = ['standings', 'matches', 'bracket', 'meta', 'matrix', 'conversion', 'bestof', 'favorites', 'team', 'roster']
    if (initialParams.event) {
      const url = `https://tcg.ravensburgerplay.com/events/${initialParams.event}`
       
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEventUrl(url)
      loadStandings(url).then((standings) => {
        const linked = standings?.find((e) => String(e.player.id) === initialParams.player)
        if (linked) setPlayer(linked)
        if (initialParams.tab && VALID_TABS.includes(initialParams.tab)) setActiveTab(initialParams.tab)
        if (initialParams.q) setSearchTerm(initialParams.q)
      })
    } else if (recents.length > 0) {
      setEventUrl(recents[0].url)
      loadStandings(recents[0].url)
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

  function selectRecent(recent) {
    setEventUrl(recent.url)
    loadStandings(recent.url)
  }

  function removeRecentTournament(eventId) {
    setRecents(removeRecent(eventId))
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
          .then((regs) => setDeckIds({ eventId, ids: new Map(regs.filter((r) => r.deck_id).map((r) => [String(r.user.id), r.deck_id])) }))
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
        if (tournamentStructure?.activeRoundId) {
          setMatchesLoading(true)
          fetchAllRoundMatches(eventId, eventDetails)
            .then((matches) => setAllMatches(matches))
            .catch(() => setAllMatches([]))
            .finally(() => setMatchesLoading(false))
        }
        return
      }

      setRosterMode(false)
      setActiveTab('standings')

      const normalized = await fetchAllStandings(tournamentStructure.currentRoundId, tournamentStructure.eventId)
      setAllStandings(normalized)

      // Fetch matches per round in parallel (non-blocking — updates independently)
      setMatchesLoading(true)
      fetchAllRoundMatches(eventId, eventDetails)
        .then((matches) => setAllMatches(matches))
        .catch(() => setAllMatches([]))
        .finally(() => setMatchesLoading(false))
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
        if (tournamentStructure?.activeRoundId) {
          fetchAllRoundMatches(currentEventId, eventDetails)
            .then((matches) => setAllMatches(matches))
            .catch(() => {})
        }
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

      fetchAllRoundMatches(currentEventId, eventDetails)
        .then((matches) => setAllMatches(matches))
        .catch(() => {})

      setLastLiveUpdateAt(Date.now())
    } catch {
      // Best-effort — a failed background refresh shouldn't disrupt the page.
    }
  }

  // Standings as the round's results come in: Play Hub's published standings
  // (or, in round 1, the registrations) recalculated from every reported Swiss
  // match while a round it hasn't published is under way, then the top cut by
  // how far each player got. Play Hub's own standings whenever nothing newer exists.
  const { rows, liveRound } = useMemo(() => {
    if (!allMatches || !structure) return { rows: null, liveRound: null }
    const swiss = allMatches.filter((m) => !structure.eliminationPhaseNames.includes(m.phase_name))
    const bracket = allMatches.filter((m) => structure.eliminationPhaseNames.includes(m.phase_name))
    const round = Math.max(0, ...swiss.map((m) => m.round_number))
    const inRound = swiss.filter((m) => m.round_number === round)
    const live = round > (structure.currentRoundNumber ?? 0) && !structure.isElimination && inRound.some(reported)
    const base = allStandings ?? (live ? roster : null)
    if (!base) return { rows: null, liveRound: null }
    const ranked = live ? liveStandings(base, swiss) : base
    return {
      rows: bracket.length ? withTopCut(ranked, bracket) : ranked,
      liveRound: live ? { round, reported: inRound.filter(reported).length, total: inRound.length } : null,
    }
  }, [allMatches, structure, allStandings, roster])

  const hasBracket = Boolean(allMatches?.some((m) => structure?.eliminationPhaseNames.includes(m.phase_name)))
  // ponytail: only a Top 8 is projected, as on the DLC hub; a larger cut shows once it is paired.
  const projectBracket = !hasBracket && structure?.topCutSize === 8 && Boolean(allStandings && rows)
  const champion = useMemo(() => (hasBracket ? finalResult(allMatches, structure.eliminationPhaseNames) : null), [hasBracket, allMatches, structure])
  const nameOf = (id) => rows?.find((e) => String(e.player.id) === id)?.user_event_status.best_identifier

  const filteredStandings = (rows ?? allStandings)?.filter((entry) => {
    if (inksById.size && !inkFilter.every((i) => inksById.get(String(entry.player.id))?.includes(i))) return false
    if (!searchTerm) return true
    const q = searchTerm.toLowerCase()
    return (
      entry.player.best_identifier.toLowerCase().includes(q) ||
      entry.user_event_status.best_identifier.toLowerCase().includes(q)
    )
  })

  const filteredRoster = (rows ?? roster)?.filter((entry) => {
    if (!searchTerm) return true
    const q = searchTerm.toLowerCase()
    return (
      entry.player.best_identifier.toLowerCase().includes(q) ||
      entry.user_event_status.best_identifier.toLowerCase().includes(q)
    )
  })

  const rosterOrStandings = rows ?? allStandings ?? roster ?? []
  // The player view (ID analysis, Cut Outlook) reads Play Hub's published row.
  const selectPlayer = (entry) => setPlayer(allStandings.find((e) => e.player.id === entry.player.id))

  const favoritedEntries = rosterOrStandings
    .filter((entry) => favorites[String(entry.player.id)])
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))

  const teamEntries = rosterOrStandings
    .filter((entry) => team[String(entry.player.id)])
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))

  const teamSummary = teamLiveSummary(teamEntries, structure?.topCutSize)
  const teamRows = teamsAtEvent(teams, rosterOrStandings, structure?.topCutSize)

  const tiebreakers = player ? formatTiebreakers(player, structure?.tiebreakers) : null
  const idAnalysis = player && structure ? analyzeId(player, allStandings, structure) : null
  // Once the bracket is paired the outlook above is over: say how the cut fell.
  const cutFell = useMemo(() => {
    if (!player || !hasBracket || !allStandings) return null
    const isBracket = (m) => structure.eliminationPhaseNames.includes(m.phase_name)
    const bracketIds = new Set(allMatches.filter(isBracket).flatMap((m) => m.player_match_relationships.map((r) => String(r.player.id))))
    return cutResult(player.player.id, liveStandings(allStandings, allMatches.filter((m) => !isBracket(m))), bracketIds)
  }, [player, hasBracket, allStandings, allMatches, structure])
  const advancementAnalysis = player && structure ? analyzeAdvancement(player, structure) : null

  // Live push notifications from Ravensburger's own Pusher channel trigger a
  // silent background refresh — see tournamentLive.js and the "Live updates"
  // section of the ravensburger-tournament-api skill for what's confirmed.
  const liveStatus = useTournamentLiveUpdates(currentEventId, refreshLiveData)

  // The upstream site itself refetches on tab focus (staleTime ~0,
  // refetchOnWindowFocus: true — confirmed from its own JS bundle) rather
  // than relying on Pusher pushes to reach every viewer. Mirror that here:
  // it's a reliable, dependency-free complement to the (still only
  // partially confirmed) Pusher subscription above — a user switching back
  // to this tab is as good a "go check for changes" signal as any push.
  useEffect(() => {
    if (!currentEventId) return
    function handleVisibility() {
      if (document.visibilityState === 'visible') refreshLiveData()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    // The Pusher channel doesn't push match results (no message on a match
    // completing, Worlds 2026 round 1), so also refetch every 60s while visible.
    const id = setInterval(handleVisibility, 60000)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      clearInterval(id)
    }
    // refreshLiveData is intentionally excluded — it's recreated every
    // render but only currentEventId should re-subscribe the listener;
    // refreshLiveData reads other state via functional setState updaters,
    // so it doesn't need a fresh closure to stay correct.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEventId])

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Tournament Lookup"
        description="Load standings and select yourself to see your rank, tiebreakers, and ID eligibility."
      />

      {majorsNow.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">On now</p>
          <div className="flex flex-wrap gap-2">
            {majorsNow.map((e) => (
              <button key={e.eventId} type="button" disabled={loading}
                onClick={() => { setEventUrl(rphUrl(e.eventId)); loadStandings(rphUrl(e.eventId)) }}
                className={`text-left rounded-lg border px-4 py-2 transition-colors ${e.eventId === currentEventId ? 'border-forge bg-forge-soft' : 'border-gray-200 bg-white hover:border-gray-900'}`}>
                <span className="flex items-center gap-2">
                  <span className="font-display uppercase tracking-wide text-gray-900">{e.label}</span>
                  <LiveStatus event={e} />
                </span>
                <span className="block text-sm text-gray-900">{e.name}</span>
                <span className="block text-xs text-gray-500">{e.storeName ? `${e.storeName} · ` : ''}{e.playerCount} players</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); loadStandings(eventUrl) }} className="mb-6 flex gap-3">
        <Input
          type="url"
          placeholder="https://tcg.ravensburgerplay.com/events/528227"
          value={eventUrl}
          onChange={(e) => { setEventUrl(e.target.value); setError(null) }}
          className="flex-1"
        />
        <Button variant="primary" type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Load Standings'}
        </Button>
      </form>

      <LiveMajorsDetails title="Upcoming majors" events={majorsUpcoming} onOpen={() => {}} emptyLabel="No upcoming majors in the next 14 days." className="mb-6">
        <LiveMajorsList
          events={majorsUpcoming}
          renderAction={(e) => (
            <Button size="sm" variant={e.eventId === currentEventId ? 'primary' : 'quiet'} onClick={() => { setEventUrl(rphUrl(e.eventId)); loadStandings(rphUrl(e.eventId)) }}>
              {e.eventId === currentEventId ? 'Loaded' : 'Load →'}
            </Button>
          )}
        />
        <p className="text-xs text-gray-400 mt-2">
          From the Play Hub: DLC, Championship, LCQ, CCQ, ACQ, prize-pool and large side events starting within 14 days.
        </p>
      </LiveMajorsDetails>

      {recents.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Recent</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recents.map((t) => (
              <div
                key={t.eventId}
                className={`flex items-start justify-between gap-2 pl-3 pr-2 py-2 rounded-lg border text-sm transition-colors ${
                  t.eventId === currentEventId
                    ? 'border-forge bg-forge-soft text-forge-ink'
                    : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectRecent(t)}
                  className="font-medium text-left leading-snug"
                >
                  {t.eventName || `Event ${t.eventId}`}
                </button>
                <button
                  type="button"
                  onClick={() => removeRecentTournament(t.eventId)}
                  title="Remove from recents"
                  className="w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-100 leading-none"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-lg p-4 mb-6">
          {error}
        </div>
      )}

      {/* Tournament info strip */}
      {structure && (
        <div className="flex flex-wrap gap-4 text-sm text-gray-600 mb-6 p-3 bg-gray-50 rounded-lg border border-gray-200">
          {!structure.currentRoundId && (
            <span className="text-amber-700 font-medium">
              {structure.activeRoundId ? `Round ${structure.activeRoundNumber} in progress · standings once it finishes` : 'Not started yet'}
            </span>
          )}
          {structure.currentRoundId && (structure.isElimination ? (
            <span>
              <strong className="text-gray-900">{structure.currentPhaseName || 'Elimination'}</strong>{' '}
              · Round {structure.currentRoundNumber}
            </span>
          ) : (
            <span>
              <strong className="text-gray-900">Round</strong>{' '}
              {structure.currentRoundNumber}
              {structure.totalSwissRounds > 0 && ` of ${structure.totalSwissRounds}`}
            </span>
          ))}
          {structure.currentRoundId && !structure.isElimination && structure.swissRoundsRemaining > 0 && (
            <span>
              <strong className="text-gray-900">{structure.swissRoundsRemaining}</strong> round{structure.swissRoundsRemaining !== 1 ? 's' : ''} remaining
            </span>
          )}
          {structure.topCutSize && (
            <span>
              Top <strong className="text-gray-900">{structure.topCutSize}</strong> cut
            </span>
          )}
          {(allStandings || roster) && (
            <span>
              <strong className="text-gray-900">{(allStandings ?? roster).length}</strong>
              {structure.startingPlayerCount && structure.startingPlayerCount !== (allStandings ?? roster).length && (
                <span className="text-gray-400"> / {structure.startingPlayerCount}</span>
              )}
              {' '}players
            </span>
          )}
          {liveStatus === 'connected' && (
            <span className="ml-auto flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-green-700 font-medium" title="Standings/matches refresh automatically as they change">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </span>
                Live
              </span>
              <LastLiveUpdate at={lastLiveUpdateAt} />
            </span>
          )}
          {timeRemaining !== null && (
            <span className={`font-mono font-medium ${timeRemaining === 0 ? 'text-red-600' : timeRemaining < 300 ? 'text-red-600' : timeRemaining < 900 ? 'text-amber-600' : 'text-gray-700'}`}>
              {timeRemaining === 0 ? 'Time expired' : `${formatTime(timeRemaining)} left`}
            </span>
          )}
          {structure.advancementRequirement && (
            <span className="text-amber-700">
              {structure.advancementRequirement.type === 'points' ? (
                <>Need <strong className="text-amber-900">{structure.advancementRequirement.value} pts</strong> → {structure.advancementRequirement.nextPhaseName}</>
              ) : (
                <>Need top <strong className="text-amber-900">{structure.advancementRequirement.value}</strong> → {structure.advancementRequirement.nextPhaseName}</>
              )}
            </span>
          )}
        </div>
      )}

      {/* Event details card */}
      {structure && (
        <div className="border border-gray-200 rounded-lg p-4 mb-6 bg-white">
          <p className="text-sm font-semibold text-gray-900 mb-3 leading-snug">{structure.eventName}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-sm">
            {structure.eventStore && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Organizer</p>
                <p className="text-gray-900 font-medium">{structure.eventStore.name}</p>
              </div>
            )}
            {structure.eventStore?.address && (
              <div className="col-span-2 sm:col-span-1">
                <p className="text-xs text-gray-400 mb-0.5">Venue</p>
                <p className="text-gray-700 text-xs leading-relaxed">{structure.eventStore.address}</p>
              </div>
            )}
            {structure.gameplayFormat && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Format</p>
                <p className="text-gray-900">{structure.gameplayFormat}</p>
              </div>
            )}
            {structure.rulesEnforcementLevel && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">REL</p>
                <p className="text-gray-900">
                  {structure.rulesEnforcementLevel.charAt(0).toUpperCase() +
                    structure.rulesEnforcementLevel.slice(1).toLowerCase()}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {!player && <MyStanding standings={rows ?? allStandings} matches={allMatches} structure={structure} onOpen={allStandings ? selectPlayer : undefined} />}
      {!player && <CutForecast standings={rows ?? allStandings} matches={allMatches} structure={structure} />}
      {champion && !player && (
        <ChampionBanner title={`${structure.eventName} Champion`} name={nameOf(champion.winnerId)} href={`/results/players/${champion.winnerId}`}
          score={champion.score} opponent={nameOf(champion.loserId)} decks={[{ label: 'Deck', inks: inksById.get(champion.winnerId) ?? [] }]}
          shareUrl="inkbornforge.com/tournament-lookup" shareFilename={shareFilename(structure, 'champion')} />
      )}

      {/* Tab switcher */}
      {(allStandings || roster) && !player && (
        <Tabs className="mb-4">
          {rosterMode ? (
            <Tab active={activeTab === 'roster'} onClick={() => setActiveTab('roster')}>
              Roster
            </Tab>
          ) : (
            <Tab active={activeTab === 'standings'} onClick={() => setActiveTab('standings')}>
              Standings
            </Tab>
          )}
          {(!rosterMode || structure?.activeRoundId) && (
            <Tab active={activeTab === 'matches'} onClick={() => setActiveTab('matches')}>
              Matches
              {matchesLoading && (
                <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin opacity-60" />
              )}
              {!matchesLoading && allMatches && (
                <span className="text-xs text-gray-400 font-sans normal-case tracking-normal">({allMatches.length})</span>
              )}
            </Tab>
          )}
          {(hasBracket || projectBracket) && (
            <Tab active={activeTab === 'bracket'} onClick={() => setActiveTab('bracket')}>
              Bracket
            </Tab>
          )}
          {inksById.size > 0 && (
            <>
              <Tab active={activeTab === 'meta'} onClick={() => setActiveTab('meta')}>
                Metagame
              </Tab>
              <Tab active={activeTab === 'matrix'} onClick={() => setActiveTab('matrix')}>
                Matchups
              </Tab>
              {structure?.cuts.some((c) => c.fromRoundId) && (
                <Tab active={activeTab === 'conversion'} onClick={() => setActiveTab('conversion')}>
                  Conversion
                </Tab>
              )}
              {allStandings && (
                <Tab active={activeTab === 'bestof'} onClick={() => setActiveTab('bestof')}>
                  Best Of
                </Tab>
              )}
            </>
          )}
          <Tab active={activeTab === 'favorites'} onClick={() => setActiveTab('favorites')}>
            ★ Favorites
            {favoritedEntries.length > 0 && (
              <span className="text-xs text-gray-400 font-sans normal-case tracking-normal">({favoritedEntries.length})</span>
            )}
          </Tab>
          <Tab active={activeTab === 'team'} onClick={() => setActiveTab('team')}>
            Teams
            {teamRows.length > 0 && (
              <span className="text-xs text-gray-400 font-sans normal-case tracking-normal">({teamRows.length})</span>
            )}
          </Tab>
        </Tabs>
      )}

      {/* Tracked Player Activity ticker: persistent across tabs, session-only, reset per event */}
      <TrackedActivity key={currentEventId} allMatches={allMatches} favorites={favorites} team={team} hidden={!allStandings || Boolean(player)} />

      {/* Standings table */}
      {allStandings && !player && activeTab === 'standings' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="text"
              placeholder="Search by name…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 min-w-48"
            />
            {inksById.size > 0 && <InkToggles inks={inkFilter} onChange={setInkFilter} />}
          </div>
          {liveRound && (
            <p className="text-sm text-forge-ink">
              Live: {liveRound.reported} of {liveRound.total} round {liveRound.round} results in. Points, tiebreakers and ranks are recalculated from them; Play Hub publishes its standings when the round ends.
            </p>
          )}

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="max-h-[32rem] overflow-y-auto overflow-x-auto">
              <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2 sm:min-w-[480px]">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 sticky top-0">
                  <tr>
                    <th className="text-center px-2 py-2 w-8 sm:w-16"></th>
                    <th className="text-left px-4 py-2 w-12"><span className="max-sm:hidden">Rank</span><span className="sm:hidden">#</span></th>
                    <th className="text-left px-4 py-2">Player</th>
                    <th className="text-right px-4 py-2">Record</th>
                    <th className="text-right px-4 py-2">Pts</th>
                    <th className="text-right px-4 py-2 whitespace-nowrap">{formatTiebreakers({}, structure?.tiebreakers).ordered.map((t) => TIEBREAKER_ABBR[t.key] ?? t.label).join(' / ')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStandings?.map((entry) => {
                    const atCutLine = structure?.topCutSize && entry.rank === structure.topCutSize
                    const dropped = entry.user_event_status.registration_status === 'DROPPED'
                    const isFavorite = Boolean(favorites[String(entry.player.id)])
                    const onTeam = Boolean(team[String(entry.player.id)])
                    return (
                      <Fragment key={entry.id}>
                        <tr
                          onClick={() => selectPlayer(entry)}
                          className={`border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors${dropped ? ' opacity-50' : ''}${isFavorite || onTeam ? ' bg-yellow-50' : ''}`}
                        >
                          <td className="px-2 py-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <FavoriteStar
                                active={isFavorite}
                                onToggle={() => toggleFavorite(entry.player.id, entry.user_event_status.best_identifier)}
                              />
                              {onTeam && <TeamBadge />}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-gray-500 font-medium">{entry.rank}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-x-2 max-sm:max-w-40 wrap-anywhere">
                              {pairingBadges.hasPedigree(entry.player.id) && (
                                <span title="Made top cut at a Challenge or Challenge Championship">🏆</span>
                              )}
                              <Link
                                to={`/results/players/${entry.player.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="font-medium text-gray-900 hover:underline"
                              >
                                {entry.user_event_status.best_identifier}
                              </Link>
                              <QualBadges playerId={entry.player.id} eventId={currentEventId} />
                              <DqBadge playerId={entry.player.id} eventId={currentEventId} />
                              <InkIcons colors={inksById.get(String(entry.player.id))} size={16}
                                className={rawInksById.has(String(entry.player.id)) ? '' : 'rounded-full border border-dashed border-gray-400 px-1 py-0.5'} />
                              {dropped && (
                                <span className="text-xs text-gray-400 font-normal">dropped</span>
                              )}
                            </div>
                            <div className="text-xs text-gray-400">{entry.player.best_identifier}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-900 whitespace-nowrap">{entry.match_record}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{entry.match_points}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-500 whitespace-nowrap">{formatTiebreakers(entry, structure?.tiebreakers).ordered.map((t) => t.value).join(' / ')}</td>
                        </tr>
                        {atCutLine && (
                          <tr className="bg-forge-soft">
                            <td colSpan={6} className="px-4 py-1 text-xs text-forge-ink font-semibold">
                              — Top {structure.topCutSize} cut line —
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Matches tab */}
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
      {inksById.size > 0 && !player && activeTab === 'meta' && <InkMetaTab allMatches={allMatches} structure={structure} standings={allStandings} />}
      {inksById.size > 0 && !player && activeTab === 'matrix' && <InkMatrixTab allMatches={allMatches} structure={structure} standings={allStandings} />}
      {inksById.size > 0 && !player && activeTab === 'conversion' && structure.cuts.some((c) => c.fromRoundId) && <ConversionTab allMatches={allMatches} structure={structure} />}
      {inksById.size > 0 && allStandings && !player && activeTab === 'bestof' && (
        <BestOfTab
          standings={allStandings}
          inksById={inksById}
          allMatches={allMatches}
          structure={structure}
          standingsLabel={`Standings after ${structure?.isElimination ? `${structure.currentPhaseName || 'Elimination'} round` : 'Round'} ${structure?.currentRoundNumber}`}
        />
      )}

      {/* Roster tab (pre-tournament — no standings yet) */}
      {rosterMode && roster && !player && activeTab === 'roster' && (
        <div className="space-y-3">
          <div className="text-sm text-gray-700 border border-gray-200 bg-gray-50 rounded-lg p-4">
            {structure?.activeRoundId
              ? `Round ${structure.activeRoundNumber} is under way and RPH hasn't published standings yet. Its pairings and results are on the Matches tab. The registered players are below, ranked by the results in so far.`
              : "No active round yet, so there are no standings for this event. The registered roster is below so you can favorite players ahead of round 1."}
          </div>
          <Input
            type="text"
            placeholder="Search by name…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full"
          />
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="max-h-[32rem] overflow-y-auto">
              <RosterTable
                eventId={currentEventId}
                entries={filteredRoster ?? []}
                favorites={favorites}
                team={team}
                toggleFavorite={toggleFavorite}
                inksById={inksById}
                onSelectPlayer={() => {}}
                disableSelect
                emptyMessage="No registered players found."
              />
            </div>
          </div>
        </div>
      )}

      {/* Favorites tab */}
      {(allStandings || roster) && !player && activeTab === 'favorites' && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <RosterTable
            eventId={currentEventId}
            entries={favoritedEntries}
            favorites={favorites}
            team={team}
            toggleFavorite={toggleFavorite}
            inksById={inksById}
            onSelectPlayer={rosterMode ? () => {} : selectPlayer}
            disableSelect={rosterMode}
            emptyMessage="No favorited players yet. Tap the star next to a player in the Standings/Roster tab to track them here."
          />
        </div>
      )}

      {/* Team tab */}
      {(allStandings || roster) && !player && activeTab === 'team' && (
        <div className="space-y-3">
          {!selectedTeam ? (
            <>
              <p className="text-sm text-gray-500">
                Every <Link to="/teams" className="text-forge-ink hover:underline">Team Tracker</Link> team with a member in this event,
                by combined match points. Tap a team to see its players.
              </p>
              {teamRows.length === 0 ? (
                <p className="text-sm text-gray-500 py-10 text-center px-4 border border-dashed border-gray-300 rounded-lg bg-white">
                  No directory team has a member in this event.
                </p>
              ) : (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm max-sm:[&_:is(th,td)]:px-2">
                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                      <tr>
                        <th className="text-left px-4 py-2 w-12">#</th>
                        <th className="text-left px-4 py-2">Team</th>
                        <th className="text-right px-4 py-2">Members</th>
                        <th className="text-right px-4 py-2">Record</th>
                        <th className="text-right px-4 py-2">Pts</th>
                        <th className="text-right px-4 py-2">Best</th>
                        {structure?.topCutSize && <th className="text-right px-4 py-2">In top {structure.topCutSize}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {teamRows.map((row, i) => (
                        <tr
                          key={row.slug}
                          onClick={() => pickTeam(row.slug)}
                          className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-2.5 text-gray-500 font-medium">{i + 1}</td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex items-center gap-2 font-medium text-gray-900">
                              <TeamLogo name={row.name} logoUrl={row.logoUrl} size="h-6 w-6" className="text-xs" />
                              {row.name}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {row.inEvent}<span className="text-gray-400"> / {row.rosterSize}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-900">
                            {row.summary.wins}-{row.summary.losses}-{row.summary.draws}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-gray-900">{row.points}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">
                            {row.summary.bestRank === null ? '—' : `#${row.summary.bestRank}`}
                          </td>
                          {structure?.topCutSize && <td className="px-4 py-2.5 text-right tabular-nums text-gray-700">{row.summary.inCut}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {topTeamsByBestPlacement(teamRows).length > 0 && (
                <ShareDownloadLink
                  render={(video) => renderTeamsShareImage({ rows: topTeamsByBestPlacement(teamRows), structure, video })}
                  filename={shareFilename(structure, 'teams')}
                />
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => pickTeam(null)} className="text-sm font-medium text-forge-ink hover:underline">
                  ← All teams
                </button>
                <span className="inline-flex items-center gap-2 font-medium text-gray-900">
                  <TeamLogo name={selectedTeam.name} logoUrl={selectedTeam.logoUrl} size="h-6 w-6" className="text-xs" />
                  {selectedTeam.name}
                </span>
                <Link to={`/teams/${selectedTeam.slug}`} className="text-sm text-forge-ink hover:underline">Team page →</Link>
                <span className="ml-auto text-sm text-gray-500">
                  {teamEntries.length} of {selectedTeam.members.length} members in this event
                </span>
              </div>
              {teamSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white border border-gray-200 rounded-lg p-3 text-center">
                    <div className="font-bold text-gray-900">{teamSummary.wins}-{teamSummary.losses}-{teamSummary.draws}</div>
                    <div className="text-xs text-gray-500">Combined W-L-D</div>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-lg p-3 text-center">
                    <div className="font-bold text-gray-900">
                      {teamSummary.bestRank === null ? '—' : `#${teamSummary.bestRank}–#${teamSummary.worstRank}`}
                    </div>
                    <div className="text-xs text-gray-500">Rank spread</div>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-lg p-3 text-center">
                    <div className="font-bold text-gray-900">{teamEntries.length}</div>
                    <div className="text-xs text-gray-500">Members playing</div>
                  </div>
                  {structure?.topCutSize && (
                    <div className="bg-white border border-gray-200 rounded-lg p-3 text-center">
                      <div className="font-bold text-gray-900">{teamSummary.inCut} / {teamEntries.length}</div>
                      <div className="text-xs text-gray-500">In top {structure.topCutSize}</div>
                    </div>
                  )}
                </div>
              )}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <RosterTable
                  eventId={currentEventId}
                  entries={teamEntries}
                  favorites={favorites}
                  team={team}
                  toggleFavorite={toggleFavorite}
                  inksById={inksById}
                  onSelectPlayer={rosterMode ? () => {} : selectPlayer}
                  disableSelect={rosterMode}
                  emptyMessage="None of this team's current members are in this event."
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Player detail view */}
      {player && tiebreakers && (
        <div className="space-y-4">
          <button
            onClick={() => setPlayer(null)}
            className="text-sm font-medium text-forge-ink hover:underline"
          >
            ← Back to standings
          </button>

          {/* Advancement status */}
          {advancementAnalysis && (() => {
            const { status, nextPhaseName, winsNeeded, pointsNeeded } = advancementAnalysis
            const styles = {
              secured:      { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-800' },
              possible:     { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-800' },
              eliminated:   { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-800' },
            }
            const s = styles[status]
            const label = {
              secured:     `Secured advancement to ${nextPhaseName}`,
              possible:    `Need ${winsNeeded} more win${winsNeeded !== 1 ? 's' : ''} (${pointsNeeded} pts) for ${nextPhaseName}`,
              eliminated:  `Eliminated from ${nextPhaseName} contention`,
            }[status]
            return (
              <div className={`rounded-lg border px-4 py-2.5 text-sm font-medium ${s.bg} ${s.border} ${s.text}`}>
                {label}
              </div>
            )
          })()}

          {/* Top-cut outlook */}
          {idAnalysis && (() => {
            const st = CUT_STATUS_STYLES[idAnalysis.status]
            const cut = idAnalysis.topCutSize
            const rem = idAnalysis.swissRoundsRemaining
            const rec = (pts) => pointsAsRecord(pts, structure.totalSwissRounds)
            const finalRound = rem === 1
            const projected = idAnalysis.status === 'contending' || finalRound
            return (
              <div className={`rounded-lg border p-5 ${st.bg} ${st.border}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className={`font-bold text-base ${st.text}`}>
                      {rem === 0 && idAnalysis.status === 'contending' ? 'Tied at the cut line: tiebreakers decide' : st.label(cut)}
                    </p>
                    <p className={`text-sm mt-0.5 ${st.text} opacity-80`}>{st.detail(cut)}</p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded ${idAnalysis.inCut ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {idAnalysis.inCut ? `In cut (rank #${idAnalysis.myRank})` : `Outside cut (rank #${idAnalysis.myRank})`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-sm">
                  <div className="bg-white bg-opacity-60 rounded p-2 text-center">
                    <div className="font-bold text-gray-900">{player.match_points}</div>
                    <div className="text-xs text-gray-500">Your pts</div>
                  </div>
                  <div className="bg-white bg-opacity-60 rounded p-2 text-center">
                    <div className="font-bold text-gray-900">{idAnalysis.maxPoints}</div>
                    <div className="text-xs text-gray-500">Max possible</div>
                  </div>
                  <div className="bg-white bg-opacity-60 rounded p-2 text-center">
                    <div className="font-bold text-gray-900">{idAnalysis.bubblePoints ?? '—'}</div>
                    <div className="text-xs text-gray-500">Projected bubble</div>
                  </div>
                  <div className="bg-white bg-opacity-60 rounded p-2 text-center">
                    <div className="font-bold text-gray-900">{idAnalysis.lockPoints ?? '—'}</div>
                    <div className="text-xs text-gray-500">Locks a seat</div>
                  </div>
                </div>

                {projected && (
                  <p className="text-xs text-gray-600 mt-3">
                    {rem} swiss round{rem !== 1 ? 's' : ''} remaining ·{' '}
                    {idAnalysis.bubblePoints !== null && (
                      <>
                        {rec(idAnalysis.bubblePoints)} is the bubble, about {idAnalysis.bubbleSpots} of {idAnalysis.bubblePlayers} players there make it
                        {idAnalysis.winsToBubble > 0 && ` · ${idAnalysis.winsToBubble} more win${idAnalysis.winsToBubble !== 1 ? 's' : ''} to get there`}
                      </>
                    )}
                    {idAnalysis.lockPoints !== null && (
                      <> · {rec(idAnalysis.lockPoints)} locks{idAnalysis.winsToLock > 0 && ` (${idAnalysis.winsToLock} more win${idAnalysis.winsToLock !== 1 ? 's' : ''})`}</>
                    )}
                    {finalRound && <> · an ID takes you to {idAnalysis.afterIdPoints} pts</>}
                  </p>
                )}
              </div>
            )
          })()}

          {cutFell && (() => {
            const { made, seed, points, cutSize, cutPoints, atCutIn, atCutTotal, cleanPoints } = cutFell
            const rec = (pts) => pointsAsRecord(pts, structure.totalSwissRounds)
            const short = cutPoints - points
            const tone = made ? 'bg-green-50 border-green-200 text-green-800' : short ? 'bg-gray-50 border-gray-200 text-gray-800' : 'bg-yellow-50 border-yellow-200 text-yellow-800'
            return (
              <div className={`rounded-lg border px-4 py-3 ${tone}`}>
                <div className="font-semibold">
                  {made ? `Made the top ${cutSize} as the ${seed}${['th', 'st', 'nd', 'rd'][seed % 100 > 10 && seed % 100 < 14 ? 0 : seed % 10 < 4 ? seed % 10 : 0]} seed`
                    : short ? `Missed the top ${cutSize} by ${short} point${short !== 1 ? 's' : ''}`
                    : `Missed the top ${cutSize} on tiebreakers`}
                </div>
                <p className="text-sm mt-1 opacity-90">
                  Finished Swiss on {rec(points)}. The cut fell at {rec(cutPoints)}: {atCutIn === atCutTotal ? `all ${atCutTotal}` : `${atCutIn} of the ${atCutTotal}`} player{atCutTotal !== 1 ? 's' : ''} there got in
                  {cleanPoints !== null && cleanPoints !== cutPoints && <>, and {rec(cleanPoints)} or better was safe</>}.
                </p>
              </div>
            )
          })()}

          <CutOutlook standings={allStandings} matches={allMatches} structure={structure} playerId={player.player.id} />

          {/* Standing details */}
          <div className="border border-gray-200 rounded-lg p-6 bg-white">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                  {player.user_event_status.best_identifier}
                  <FavoriteStar
                    active={Boolean(favorites[String(player.player.id)])}
                    onToggle={() => toggleFavorite(player.player.id, player.user_event_status.best_identifier)}
                  />
                  {team[String(player.player.id)] && <TeamBadge />}
                  <QualBadges playerId={player.player.id} eventId={currentEventId} />
                  <DqBadge playerId={player.player.id} eventId={currentEventId} />
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  Rank #{tiebreakers.rank} of {allStandings?.length}
                </p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-gray-900">{tiebreakers.record}</div>
                <p className="text-xs text-gray-500 mt-1">W-L-D</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex justify-between items-center pb-2.5 border-b border-gray-100">
                <span className="text-gray-600 text-sm">Match Points</span>
                <span className="font-mono font-bold text-gray-900">{tiebreakers.matchPoints}</span>
              </div>
              {tiebreakers.ordered.map(({ key, label, value }, i) => (
                <div
                  key={key}
                  className={`flex justify-between items-center${i < tiebreakers.ordered.length - 1 ? ' pb-2.5 border-b border-gray-100' : ''}`}
                >
                  <span className="text-gray-600 text-sm">
                    <span className="text-gray-400 text-xs mr-1.5">{i + 1}.</span>{label}
                  </span>
                  <span className="font-mono text-gray-900">{value}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Player match history */}
          <PlayerMatchHistory player={player} allMatches={allMatches} matchesLoading={matchesLoading} structure={structure} scout={scout} />
        </div>
      )}

    </div>
  )
}
