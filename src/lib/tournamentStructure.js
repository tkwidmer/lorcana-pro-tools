// The shape of a Play Hub event: its phases, rounds and cuts, read from the
// event details (pure; tournamentApi.js does the fetching).
import { tiedLineOf } from '../../api/_lib/qualifications'

export const rphEventUrl = (eventId) => `https://tcg.ravensburgerplay.com/events/${eventId}`

// The numeric event id from a Play Hub event URL, or null.
export function extractEventId(url) {
  const match = String(url ?? '').match(/\/events\/(\d+)/)
  return match ? match[1] : null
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

