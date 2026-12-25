import { tiedLineOf } from '../../api/_lib/qualifications'
import { withTopCut } from './bracket'

// The numeric event id from a Play Hub event URL, or null.
export function extractEventId(url) {
  const match = String(url ?? '').match(/\/events\/(\d+)/)
  return match ? match[1] : null
}

// RPH keeps a phase's points cutoff (a DLC's 18 for Day 2) on the event's
// configuration template, not on the event's own phases. The templates are
// shared by every event, so they're fetched once per page load.
let templatesPromise = null
function fetchPhaseTemplates() {
  templatesPromise ??= fetch('/api/tournament?type=templates')
    .then(async (response) => {
      if (!response.ok) throw new Error(`Failed to fetch event templates (HTTP ${response.status})`)
      return response.json()
    })
    .catch((err) => {
      templatesPromise = null
      throw err
    })
  return templatesPromise
}

// Copies points_required_to_enter_phase from the event's phase template group
// (event.phase_template_group) onto its phases, matched by order. Events
// without a template group are returned unchanged.
export function withPhasePoints(eventDetails, templates) {
  const group = templates
    .flatMap((t) => t.event_structure_policy?.allowed_phase_template_groups ?? [])
    .find((g) => g.id === eventDetails.phase_template_group)
  if (!group) return eventDetails
  return {
    ...eventDetails,
    tournament_phases: eventDetails.tournament_phases.map((phase) => ({
      ...phase,
      points_required_to_enter_phase: group.phase_templates[phase.order_in_phases - 1]?.points_required_to_enter_phase ?? null,
    })),
  }
}

export async function fetchEventDetails(eventId) {
  try {
    const [response, templates] = await Promise.all([
      fetch(`/api/tournament?type=event&eventId=${eventId}`),
      fetchPhaseTemplates(),
    ])

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`${error.detail || error.error || 'Failed to fetch event details'} (HTTP ${response.status})`)
    }

    return withPhasePoints(await response.json(), templates)
  } catch (err) {
    console.error('Event details fetch error:', err)
    throw err
  }
}

export async function fetchGameStore(storeId) {
  try {
    const response = await fetch(`/api/tournament?type=store&storeId=${encodeURIComponent(storeId)}`)

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.detail || error.error || `Failed to fetch store ${storeId}`)
    }

    return await response.json()
  } catch (err) {
    console.error('Game store fetch error:', err)
    throw err
  }
}

// Fetches every Disney Lorcana event ever run at a store, paginating until
// exhausted. `numericStoreId` is the store's internal integer id
// (`store.store.id` from fetchGameStore), not the store-page UUID.
export async function fetchAllStoreEvents(numericStoreId) {
  const allResults = []
  let page = 1
  let hasMore = true

  while (hasMore) {
    const response = await fetch(
      `/api/tournament?type=storeEvents&storeNumericId=${encodeURIComponent(numericStoreId)}&page=${page}&pageSize=100`
    )
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.detail || error.error || `Failed to fetch events for store ${numericStoreId}`)
    }
    const data = await response.json()
    allResults.push(...(data.results ?? []))
    hasMore = data.next_page_number !== null && data.next_page_number !== undefined
    page = data.next_page_number || page + 1
  }

  return allResults
}

// Every upcoming Set Championship worldwide, as page rows (`kind` is 'lq'
// or 'regular'); api/_lib/setChamps.ts builds the list.
export async function fetchSetChamps() {
  const response = await fetch('/api/tournament?type=setChamps')
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.detail || error.error || 'Failed to fetch Set Championships')
  }
  return response.json()
}

// Runs `fn` over `items` with at most `limit` calls in flight at once.
export async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  let index = 0

  async function worker() {
    while (index < items.length) {
      const i = index++
      results[i] = await fn(items[i], i)
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

// Fetches registrations for each event and returns the count of distinct
// registered users across all of them — a store's "unique fans" for a period,
// as opposed to raw ticket count which double-counts repeat attendees.
export async function fetchUniqueFanCount(events, concurrency = 5) {
  const userIds = new Set()

  await mapWithConcurrency(events, concurrency, async (event) => {
    try {
      const regs = await fetchAllRegistrations(event.id)
      for (const reg of regs) {
        if (reg.user?.id != null) userIds.add(reg.user.id)
      }
    } catch {
      // Skip events whose registrations fail to load; don't block the rest
    }
  })

  return userIds.size
}

// The event's cuts, in phase order: each phase after the first with a rank
// cutoff (Top 8) or a points cutoff (a DLC's Day 2, 18+). `fromRoundId` is the
// previous phase's last round once its standings exist, the standings that
// decide who made the cut; null before then. A rank cut under 32 also gets
// an `optional` Top 32 before it (Conversion's toggle, off by default): RPH has
// no phase for it, so it reads the same final Swiss standings. Where
// `tiedLine` is 32 (a DLC's championship invite) everyone tied on 32nd
// place's match points is in it (`ties`); elsewhere it is the strict top 32.
export function phaseCuts(phases, tiedLine) {
  const swiss = phases.filter((p) => p.round_type === 'SWISS')
  return phases.slice(1).flatMap((phase, k) => {
    const prev = phases[k]
    const rank = phase.rank_required_to_enter_phase
    const points = phase.points_required_to_enter_phase
    if (!rank && !points) return []
    const last = prev.rounds?.at(-1)
    const lastIsFinal = prev.rounds?.length === prev.number_of_rounds && last?.standings_status === 'GENERATED'
    const fromRoundId = lastIsFinal ? last.id : null
    const cut = {
      label: rank ? `Top ${rank}` : swiss.indexOf(phase) === 1 ? 'Day 2' : phase.phase_name,
      cutoff: rank ? { type: 'rank', value: rank } : { type: 'points', value: points },
      fromRoundId,
    }
    return rank && rank < 32 ? [{ label: 'Top 32', cutoff: { type: 'rank', value: 32, ties: tiedLine === 32 }, fromRoundId, optional: true }, cut] : [cut]
  })
}

export function getTournamentStructure(eventDetails) {
  if (!eventDetails || !eventDetails.tournament_phases) return null

  const phases = eventDetails.tournament_phases
  const swissPhases = phases.filter((p) => p.round_type === 'SWISS')
  const eliminationPhases = phases.filter((p) => p.round_type === 'RANKED_SINGLE_ELIMINATION')
  const eliminationPhase = eliminationPhases[0]

  // Total swiss rounds across all swiss phases
  const totalSwissRounds = swissPhases.reduce((sum, p) => sum + (p.number_of_rounds || 0), 0)

  // Top cut size: prefer explicit field, fall back to rank_required on elimination phase
  const topCutSize =
    eventDetails.top_cut_size || eliminationPhase?.rank_required_to_enter_phase || null

  // Find the best round to show standings for:
  // Prefer IN_PROGRESS with standings generated, then fall back to last COMPLETE with standings generated
  let currentRoundId = null
  let currentRoundNumber = null
  let currentPhaseType = null
  let currentPhaseName = null
  let currentPhaseIndex = -1

  // The active round is the latest one that has started, whether or not its
  // standings exist yet: RPH posts a round's pairings before it generates
  // that round's standings, and the current-round logic below waits for the
  // standings. Pairings come from this round; records from the current one.
  let activeRoundId = null
  let activeRoundNumber = null
  let activePhaseType = null
  let activePhaseName = null
  for (const phase of phases) {
    for (const r of phase.rounds ?? []) {
      if (r.status === 'UPCOMING') continue
      activeRoundId = r.id
      activeRoundNumber = r.round_number
      activePhaseType = phase.round_type
      activePhaseName = phase.phase_name
    }
  }

  for (let i = 0; i < phases.length; i++) {
    const phase = phases[i]
    if (!phase.rounds) continue

    // Check for in-progress round with generated standings
    const inProgressWithStandings = phase.rounds.find(
      (r) => r.status === 'IN_PROGRESS' && r.standings_status === 'GENERATED'
    )
    if (inProgressWithStandings) {
      currentRoundId = inProgressWithStandings.id
      currentRoundNumber = inProgressWithStandings.round_number
      currentPhaseType = phase.round_type
      currentPhaseName = phase.phase_name
      currentPhaseIndex = i
      break
    }

    // Track last completed round with generated standings as fallback
    const completedWithStandings = phase.rounds.filter(
      (r) => r.status === 'COMPLETE' && r.standings_status === 'GENERATED'
    )
    if (completedWithStandings.length > 0) {
      const last = completedWithStandings[completedWithStandings.length - 1]
      currentRoundId = last.id
      currentRoundNumber = last.round_number
      currentPhaseType = phase.round_type
      currentPhaseName = phase.phase_name
      currentPhaseIndex = i
    }
  }

  const isElimination = currentPhaseType === 'RANKED_SINGLE_ELIMINATION'
  // Players in a bracket round: the cut, halved each round since the bracket
  // began (16, 8, 4, 2). Null for a Swiss round.
  const eliminationRoundIds = eliminationPhases.flatMap((p) => (p.rounds ?? []).map((r) => r.id))
  const bracketPlayers = (roundId) => {
    const i = eliminationRoundIds.indexOf(roundId)
    return i < 0 ? null : topCutSize >> i
  }
  const swissRoundsRemaining =
    currentPhaseType === 'SWISS' ? totalSwissRounds - currentRoundNumber : 0
  // Rounds left in the current phase: its cut (a DLC's Day 2) comes before
  // later Swiss phases, so their rounds can't count toward it.
  const currentPhase = phases[currentPhaseIndex]
  const phaseRoundsRemaining = currentPhase
    ? currentPhase.number_of_rounds - (currentPhase.rounds.findIndex((r) => r.id === currentRoundId) + 1)
    : 0

  // Determine what's needed to advance to the next phase
  const nextPhase =
    currentPhaseIndex >= 0 && currentPhaseIndex + 1 < phases.length
      ? phases[currentPhaseIndex + 1]
      : null

  let advancementRequirement = null
  if (nextPhase && !isElimination) {
    if (nextPhase.rank_required_to_enter_phase) {
      advancementRequirement = {
        type: 'rank',
        value: nextPhase.rank_required_to_enter_phase,
        nextPhaseName: nextPhase.phase_name,
      }
    } else if (nextPhase.points_required_to_enter_phase) {
      advancementRequirement = {
        type: 'points',
        value: nextPhase.points_required_to_enter_phase,
        nextPhaseName: nextPhase.phase_name,
      }
    } else {
      const pointsMatch = nextPhase.phase_name.match(/(\d+)\s*point/i)
      if (pointsMatch) {
        advancementRequirement = {
          type: 'points',
          value: parseInt(pointsMatch[1], 10),
          nextPhaseName: nextPhase.phase_name,
        }
      }
    }
  }

  // The line that takes ties: 32 at a North American or European DLC's Main
  // Event 1, where everyone level on match points with 32nd place gets the
  // championship invite. Null elsewhere: a CCQ's lines are strict.
  const tiedLine = tiedLineOf({
    rph_event_id: String(eventDetails.id),
    event_name: eventDetails.name,
    event_date: eventDetails.start_datetime?.slice(0, 10),
    event_tier: null,
    starting_player_count: eventDetails.starting_player_count,
    timezone: eventDetails.timezone,
  })

  return {
    totalSwissRounds,
    topCutSize,
    currentRoundId,
    currentRoundNumber,
    currentPhaseType,
    currentPhaseName,
    activeRoundId,
    activeRoundNumber,
    activePhaseType,
    activePhaseName,
    currentRoundPlayers: bracketPlayers(currentRoundId),
    activeRoundPlayers: bracketPlayers(activeRoundId),
    // Every elimination phase's phase_name, in order, present whenever the
    // event has a top-cut bracket at all, whether Swiss or the bracket is the
    // current phase. Picks the bracket matches out of the flat `allMatches`
    // list (each match carries `phase_name`). Worlds 2026 split its Top 8
    // into "Phase 4" (quarter- and semifinals) and "Finals".
    eliminationPhaseNames: eliminationPhases.map((p) => p.phase_name),
    // The Swiss phase whose final standings feed the top cut (a DLC's Day 2).
    lastSwissPhaseName: swissPhases.at(-1)?.phase_name ?? null,
    cuts: phaseCuts(phases, tiedLine),
    tiedLine,
    isElimination,
    swissRoundsRemaining,
    phaseRoundsRemaining,
    advancementRequirement,
    tiebreakers: eventDetails.tiebreakers ?? [],
    eventId: String(eventDetails.id),
    eventName: eventDetails.name,
    eventDate: eventDetails.start_datetime?.slice(0, 10) ?? null,
    startingPlayerCount: eventDetails.starting_player_count ?? null,
    timerEndDatetime: eventDetails.timer_end_datetime ?? null,
    timerIsRunning: eventDetails.timer_is_running ?? false,
    timerPausedAtDatetime: eventDetails.timer_paused_at_datetime ?? null,
    gameplayFormat: eventDetails.gameplay_format?.name ?? null,
    eventStore: eventDetails.store
      ? { name: eventDetails.store.name, address: eventDetails.full_address ?? null }
      : null,
    rulesEnforcementLevel: eventDetails.rules_enforcement_level ?? null,
    // Registrations carry a public deck_id once the event publishes its
    // decklists (see the ravensburger-tournament-api skill, "Decklists").
    decklistsPublished: eventDetails.settings?.decklist_status === 'PUBLISHED',
  }
}

export async function fetchEventMatches(eventId, roundId, page = 1, pageSize = 100) {
  try {
    const params = new URLSearchParams({
      eventId: String(eventId),
      roundId: String(roundId),
      page: String(page),
      pageSize: String(pageSize),
    })
    const response = await fetch(`/api/tournament?type=matches&${params}`)
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`${error.detail || error.error || 'Failed to fetch matches'} (HTTP ${response.status})`)
    }
    return await response.json()
  } catch (err) {
    console.error('Tournament matches fetch error:', err)
    throw err
  }
}

// Normalise the two possible response shapes:
// - Paginated: { results: [...], next_page_number: N|null }
// - Round object: { id, matches: [...], round_number, ... }
function extractMatches(data) {
  if (Array.isArray(data.results)) return { matches: data.results, nextPage: data.next_page_number ?? null }
  if (Array.isArray(data.matches)) return { matches: data.matches, nextPage: null }
  return { matches: [], nextPage: null }
}

// Every page of one round's matches. Each page costs the upstream 7–20 s, so
// the pages a field of `players` needs (half as many matches, 500 a page) are
// fetched in parallel; a page past that estimate, if any, follows in turn.
export async function fetchRoundMatches(eventId, roundId, players = 0) {
  const estimate = Math.max(1, Math.ceil(players / 2 / 500))
  const pages = await Promise.all(
    Array.from({ length: estimate }, (_, i) => fetchEventMatches(eventId, roundId, i + 1, 500).then(extractMatches))
  )
  const all = pages.flatMap((p) => p.matches)
  let next = pages.at(-1).nextPage
  while (next !== null) {
    const { matches, nextPage } = extractMatches(await fetchEventMatches(eventId, roundId, next, 500))
    all.push(...matches)
    next = nextPage
  }
  return all
}

// Fetches all matches for every round in the event, in parallel, with pagination.
// Returns flat array of match objects with `round_number` and `phase_name` injected.
export async function fetchAllRoundMatches(eventId, eventDetails) {
  if (!eventDetails?.tournament_phases) return []

  const rounds = []
  for (const phase of eventDetails.tournament_phases) {
    if (!phase.rounds) continue
    for (const round of phase.rounds) {
      // Skip only rounds that haven't started — an IN_PROGRESS round can
      // already have reported/partial match results worth showing, even
      // before its standings are regenerated.
      if (round.status === 'UPCOMING') continue
      rounds.push({ roundId: round.id, roundNumber: round.round_number, phaseName: phase.phase_name })
    }
  }

  const allMatches = []

  await Promise.all(
    rounds.map(async ({ roundId, roundNumber, phaseName }) => {
      try {
        for (const match of await fetchRoundMatches(eventId, roundId, eventDetails.starting_player_count)) {
          allMatches.push({ ...match, round_number: roundNumber, phase_name: phaseName })
        }
      } catch {
        // Skip rounds that fail; don't block the rest
      }
    })
  )

  allMatches.sort((a, b) => a.round_number - b.round_number)
  return allMatches
}

// One player's side of a match: result (WIN, LOSS, DRAW, BYE, IN PROGRESS),
// the score from their side and the opponent's name.
export function matchResultForPlayer(match, playerId) {
  if (match.match_is_bye) return { result: 'BYE', score: '', opponent: 'BYE' }
  if (match.match_is_intentional_draw || match.match_is_unintentional_draw) {
    const opp = match.player_match_relationships.find((r) => r.player.id !== playerId)
    return { result: 'DRAW', score: '—', opponent: opp?.user_event_status.best_identifier ?? '—' }
  }
  const opp = match.player_match_relationships.find((r) => r.player.id !== playerId)
  const oppName = opp?.user_event_status.best_identifier ?? '—'
  // An assigned loss (no-show, late entry) is one player, COMPLETE, with no winner.
  if (match.match_is_loss) return { result: 'LOSS', score: '—', opponent: oppName }
  // A round can be reported to the app before every match in it has a
  // winner — an unfinished match has no winning_player yet, which must not
  // be read as a loss.
  if (match.status !== 'COMPLETE' || match.winning_player == null) {
    return { result: 'IN PROGRESS', score: '—', opponent: oppName }
  }
  const won = match.winning_player === playerId
  const w = match.games_won_by_winner
  const l = match.games_won_by_loser
  const score = won ? `${w}-${l}` : `${l}-${w}`
  return { result: won ? 'WIN' : 'LOSS', score, opponent: oppName }
}

// Standings rebuilt from the Swiss matches reported so far, in Play Hub's
// standings-row shape, so a round in progress shows before Play Hub publishes
// it. Play Hub's rules, matched to 8 decimals on every OMW, GW, OGW and rank
// of Worlds 2026 rounds 8 to 10: match win % = points / (3 x matches) and
// game win % = game points / (3 x games), each floored at 0.33 (not 1/3); OMW
// and OGW average the player's unique opponents (a rematch counts once); rank
// by points, then OMW, GW, OGW. `published` is the latest standings (players,
// drops); `matches` every Swiss match, unreported ones skipped.
// A bye is a 2-0 win (verified on Worlds round 10). Percentages are rounded
// to Play Hub's 8 decimals before ranking, so float noise (0.48299999999999993
// vs 0.483) cannot break an exact tie that the next tiebreaker decides.
// ponytail: a draw's games split evenly is unverified (Worlds has had none).
const TIEBREAK_FLOOR = 0.33
const round8 = (x) => Math.round(x * 1e8) / 1e8
const matchWinPct = (s) => Math.max(TIEBREAK_FLOOR, s.points / (3 * (s.w + s.l + s.d) || 1))
const gameWinPct = (s) => Math.max(TIEBREAK_FLOOR, s.games ? s.gamePoints / (3 * s.games) : 0)

// Each player's record from the reported Swiss matches, keyed by player id:
// the input of tiebreakers(). `ids` seeds a blank record for players with no
// result yet. Every player in a match gets a record, listed or not: Play Hub
// leaves a canceled registration out of its standings but counts that
// player's results in their opponents' tiebreakers.
export function swissStats(ids, matches) {
  const blank = () => ({ points: 0, w: 0, l: 0, d: 0, gamePoints: 0, games: 0, opponents: new Set() })
  const stats = new Map(ids.map((id) => [id, blank()]))
  for (const m of matches) {
    const won = m.games_won_by_winner ?? 0
    const lost = m.games_won_by_loser ?? 0
    const drawn = m.games_drawn ?? 0
    for (const r of m.player_match_relationships) {
      const { result } = matchResultForPlayer(m, r.player.id)
      if (result === 'IN PROGRESS') continue
      if (!stats.has(r.player.id)) stats.set(r.player.id, blank())
      const s = stats.get(r.player.id)
      const opp = m.player_match_relationships.find((o) => o.player.id !== r.player.id)
      if (opp && result !== 'BYE') s.opponents.add(opp.player.id)
      if (result === 'BYE') { s.points += 3; s.w += 1; s.gamePoints += 6; s.games += 2 }
      else if (result === 'DRAW') { s.points += 1; s.d += 1; s.gamePoints += 1.5 * (won + lost) + drawn; s.games += won + lost + drawn }
      else if (result === 'WIN') { s.points += 3; s.w += 1; s.gamePoints += 3 * won + drawn; s.games += won + lost + drawn }
      else if (m.match_is_loss) { s.l += 1; s.games += 2 }
      else { s.l += 1; s.gamePoints += 3 * lost + drawn; s.games += won + lost + drawn }
    }
  }
  return stats
}

// One player's Play Hub tiebreakers from swissStats() records, in ranking
// order after match points: OMW, GW, OGW, each rounded to 8 decimals.
export function tiebreakers(stats, id) {
  const s = stats.get(id)
  const avg = (f) => {
    let sum = 0
    for (const opp of s.opponents) sum += f(stats.get(opp))
    return s.opponents.size ? sum / s.opponents.size : 0
  }
  return { omw: round8(avg(matchWinPct)), gw: round8(gameWinPct(s)), ogw: round8(avg(gameWinPct)) }
}

export function liveStandings(published, matches) {
  const stats = swissStats(published.map((e) => e.player.id), matches)
  return published
    .map((e) => {
      const s = stats.get(e.player.id)
      const record = `${s.w}-${s.l}-${s.d}`
      const { omw, gw, ogw } = tiebreakers(stats, e.player.id)
      return {
        ...e,
        match_points: s.points,
        match_record: record,
        record,
        opponent_match_win_percentage: omw,
        game_win_percentage: gw,
        opponent_game_win_percentage: ogw,
      }
    })
    .sort((a, b) => b.match_points - a.match_points
      || b.opponent_match_win_percentage - a.opponent_match_win_percentage
      || b.game_win_percentage - a.game_win_percentage
      || b.opponent_game_win_percentage - a.opponent_game_win_percentage)
    .map((e, i) => ({ ...e, rank: i + 1 }))
}

// The standings as `round` ended: liveStandings() over the Swiss matches
// through it, then the top cut as far as the bracket had got.
export function standingsAfterRound(published, matches, eliminationPhaseNames, round) {
  const through = matches.filter((m) => m.round_number <= round)
  const isBracket = (m) => eliminationPhaseNames.includes(m.phase_name)
  return withTopCut(liveStandings(published, through.filter((m) => !isBracket(m))), through.filter(isBracket))
}

// Keep backward compat
export function getCurrentRoundId(eventDetails) {
  return getTournamentStructure(eventDetails)?.currentRoundId ?? null
}

export async function fetchAllRegistrations(eventId) {
  const allResults = []
  let page = 1
  let hasMore = true

  while (hasMore) {
    const response = await fetch(
      `/api/tournament?type=registrations&eventId=${eventId}&page=${page}&pageSize=250`
    )
    if (!response.ok) break
    const data = await response.json()
    allResults.push(...data.results)
    hasMore = data.next_page_number !== null
    page = data.next_page_number || page + 1
  }

  return allResults
}

// Normalizes /registrations/ entries (available pre-tournament, before any
// round has generated standings) into the same entry shape standings rows
// use, so the standings tables, team rows and liveStandings() read them as-is.
export function registrationsToRosterEntries(regs) {
  return regs
    .map((r) => ({
      id: r.id,
      player: { id: r.user.id, best_identifier: r.user.best_identifier },
      user_event_status: { best_identifier: r.best_identifier, registration_status: r.registration_status },
      rank: null,
      match_record: `${r.matches_won ?? 0}-${r.matches_lost ?? 0}-${r.matches_drawn ?? 0}`,
      match_points: r.total_match_points ?? 0,
    }))
    .sort((a, b) => a.user_event_status.best_identifier.localeCompare(b.user_event_status.best_identifier))
}

// One submitted decklist by the deck_id a registration carries (public once
// the event publishes decklists; see the ravensburger-tournament-api skill).
export async function fetchDeck(deckId) {
  const response = await fetch(`/api/tournament?type=deck&deckId=${deckId}`)
  if (!response.ok) throw new Error(`Failed to fetch deck ${deckId} (HTTP ${response.status})`)
  return response.json()
}

// A round's full standings in one call ({ standings, round_number }), with
// match_points normalized to the current total — the standings snapshot
// field is stale mid-event. With `eventId`, the proxy caches a finished
// event's standings for a week.
export async function fetchAllStandings(roundId, eventId = '') {
  const response = await fetch(`/api/tournament?type=standings&roundId=${roundId}&eventId=${eventId}`)
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`${error.detail || error.error || 'Failed to fetch standings'} (HTTP ${response.status})`)
  }
  const { standings } = await response.json()
  return standings
}

const TIEBREAKER_LABELS = {
  opponent_match_win_percentage: 'Opp. Match Win %',
  game_win_percentage: 'Game Win %',
  opponent_game_win_percentage: 'Opp. Game Win %',
}

export function formatTiebreakers(entry, tiebreakerOrder = []) {
  const order =
    tiebreakerOrder.length > 0
      ? tiebreakerOrder
      : ['opponent_match_win_percentage', 'game_win_percentage', 'opponent_game_win_percentage']

  const values = {
    opponent_match_win_percentage: (entry.opponent_match_win_percentage * 100).toFixed(2),
    game_win_percentage: (entry.game_win_percentage * 100).toFixed(2),
    opponent_game_win_percentage: (entry.opponent_game_win_percentage * 100).toFixed(2),
  }

  return {
    rank: entry.rank,
    record: entry.match_record,
    matchPoints: entry.match_points,
    ordered: order.map((key) => ({ key, label: TIEBREAKER_LABELS[key] ?? key, value: values[key] })),
  }
}

export function analyzeAdvancement(playerEntry, structure) {
  if (!playerEntry || structure?.advancementRequirement?.type !== 'points') return null

  const { advancementRequirement, phaseRoundsRemaining } = structure
  const { value, nextPhaseName } = advancementRequirement
  const type = 'points'
  const myPoints = playerEntry.match_points
  const maxPossible = myPoints + phaseRoundsRemaining * 3
  if (myPoints >= value) {
    return { status: 'secured', nextPhaseName, value, type }
  }
  if (maxPossible < value) {
    return { status: 'eliminated', nextPhaseName, value, type }
  }
  const winsNeeded = Math.ceil((value - myPoints) / 3)
  return { status: 'possible', nextPhaseName, value, type, winsNeeded, pointsNeeded: value - myPoints }
}

const isActive = (e) => e.user_event_status?.registration_status !== 'DROPPED'

// Where the top cut will land after the remaining Swiss rounds, from the
// current match-point distribution: each remaining round splits every point
// group in half (Swiss pairs within groups). `lockPoints` is the lowest total
// that fits entirely inside the cut; `bubblePoints` is the total the cut line
// falls in, with how many of its `bubblePlayers` get the remaining `bubbleSpots`.
// ponytail: ignores draws and the odd-player bye; a Monte Carlo of the same
// Swiss agrees within a fraction of a seat.
export function projectCut(allStandings, topCutSize, swissRoundsRemaining) {
  let dist = new Map()
  for (const e of allStandings.filter(isActive)) {
    dist.set(e.match_points, (dist.get(e.match_points) ?? 0) + 1)
  }
  for (let r = 0; r < swissRoundsRemaining; r++) {
    const next = new Map()
    for (const [p, n] of dist) {
      next.set(p, (next.get(p) ?? 0) + n / 2)
      next.set(p + 3, (next.get(p + 3) ?? 0) + n / 2)
    }
    dist = next
  }
  let above = 0
  let lockPoints = null
  let bubble = null
  for (const p of [...dist.keys()].sort((a, b) => b - a)) {
    const n = dist.get(p)
    if (above + n <= topCutSize) lockPoints = p
    else if (!bubble) bubble = { points: p, spots: topCutSize - above, players: n }
    above += n
  }
  return {
    lockPoints,
    bubblePoints: bubble?.points ?? null,
    bubbleSpots: bubble ? Math.round(bubble.spots) : null,
    bubblePlayers: bubble ? Math.round(bubble.players) : null,
  }
}

// How the top cut fell, for one player, once the bracket is paired:
// `swissStandings` is the final Swiss order (liveStandings() over the Swiss
// matches) and `bracketIds` the player ids in the elimination matches. The cut
// line is the fewest points that got in; `cleanPoints` is the fewest points at
// which nobody missed (null when even the top group lost someone).
// ponytail: a player who dropped at the cut line's points counts as missing it.
export function cutResult(playerId, swissStandings, bracketIds) {
  const id = String(playerId)
  const seed = swissStandings.findIndex((e) => String(e.player.id) === id) + 1
  const made = swissStandings.filter((e) => bracketIds.has(String(e.player.id)))
  if (!seed || !made.length) return null
  const cutPoints = Math.min(...made.map((e) => e.match_points))
  const atCutIn = made.filter((e) => e.match_points === cutPoints).length
  const atCutTotal = swissStandings.filter((e) => e.match_points === cutPoints).length
  const above = made.map((e) => e.match_points).filter((pts) => pts > cutPoints)
  return {
    made: bracketIds.has(id),
    seed,
    points: swissStandings[seed - 1].match_points,
    cutSize: made.length,
    cutPoints,
    atCutIn,
    atCutTotal,
    cleanPoints: atCutIn === atCutTotal ? cutPoints : above.length ? Math.min(...above) : null,
  }
}

// Top-cut outlook for one player given the standings after the last complete
// Swiss round and the rounds still to play (`swissRoundsRemaining` counts the
// round in progress). Exact where it can be: `locked` means fewer than
// `topCutSize` others can still reach my points; `eliminated` means that many
// are already beyond my best finish. In the final round the ID question is
// answered by counting who could end above my points + 1: `safe` if even all
// of them winning leaves me in, `borderline` if that needs about half of
// those still tied with me to lose, `danger` otherwise. Earlier rounds are
// `contending`, with the projected cut and the wins it takes to reach it.
export function analyzeId(playerEntry, allStandings, structure) {
  if (!playerEntry || !allStandings || !structure?.topCutSize || structure.isElimination) return null

  const { topCutSize, swissRoundsRemaining } = structure
  const myPoints = playerEntry.match_points
  const others = allStandings.filter((e) => e.id !== playerEntry.id && isActive(e))
  const maxGain = swissRoundsRemaining * 3

  const canCatchMe = others.filter((e) => e.match_points + maxGain >= myPoints).length
  const beyondReach = others.filter((e) => e.match_points > myPoints + maxGain).length

  let status
  if (canCatchMe < topCutSize) {
    status = 'locked'
  } else if (beyondReach >= topCutSize) {
    status = 'eliminated'
  } else if (swissRoundsRemaining === 1) {
    const afterId = myPoints + 1
    const aboveAfterId = others.filter((e) => e.match_points > afterId).length
    const passOnWin = others.filter((e) => e.match_points <= afterId && e.match_points + 3 > afterId).length
    if (aboveAfterId + passOnWin < topCutSize) status = 'safe'
    else if (aboveAfterId + Math.ceil(passOnWin / 2) < topCutSize) status = 'borderline'
    else status = 'danger'
  } else {
    status = 'contending'
  }

  const projection = projectCut(allStandings, topCutSize, swissRoundsRemaining)
  const winsTo = (pts) => (pts === null ? null : Math.max(0, Math.ceil((pts - myPoints) / 3)))

  return {
    status,
    myRank: playerEntry.rank,
    topCutSize,
    inCut: playerEntry.rank <= topCutSize,
    swissRoundsRemaining,
    maxPoints: myPoints + maxGain,
    afterIdPoints: myPoints + 1,
    ...projection,
    winsToLock: winsTo(projection.lockPoints),
    winsToBubble: winsTo(projection.bubblePoints),
  }
}
