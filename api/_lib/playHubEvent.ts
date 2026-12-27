// What every server-side reader of a Play Hub event derives the same way:
// the Discord bot (discordTournamentApi.ts) and the archive import
// (tournamentImport.ts). See the `ravensburger-tournament-api` skill.

export const RAVEN_BASE = 'https://api.ravensburgerplay.com/api/v2'

// An event's phases, its bracket phase, Swiss round count and top cut size.
// Phase names vary by organizer ("Phase 1", "Day 1 Swiss", ""), so phases are
// told apart by round_type, never by name. The cut size is the event's own
// top_cut_size, else the rank the bracket phase requires.
export function phaseSummary(eventDetails: any) {
  const phases: any[] = eventDetails?.tournament_phases ?? []
  const eliminationPhase = phases.find((p) => p.round_type === 'RANKED_SINGLE_ELIMINATION')
  return {
    phases,
    eliminationPhase,
    totalSwissRounds: phases
      .filter((p) => p.round_type === 'SWISS')
      .reduce((sum: number, p) => sum + (p.number_of_rounds || 0), 0),
    topCutSize: eventDetails?.top_cut_size || eliminationPhase?.rank_required_to_enter_phase || null,
  }
}
