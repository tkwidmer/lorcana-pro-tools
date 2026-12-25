import { describe, it, expect } from 'vitest'
import { phaseSummary } from '../playHubEvent'
import { getTournamentStructure } from '../discordTournamentApi'
import { deriveTournamentStructure, eliminationPhaseName } from '../tournamentImport'

const swiss = (name: string, rounds?: number) => ({ phase_name: name, round_type: 'SWISS', number_of_rounds: rounds, rounds: [] })
const bracket = { phase_name: 'Top 8', round_type: 'RANKED_SINGLE_ELIMINATION', number_of_rounds: 3, rank_required_to_enter_phase: 8, rounds: [] }
const dlc = { name: 'DLC', tournament_phases: [swiss('Day 1', 8), swiss('Day 2', 7), bracket] }

describe('phaseSummary', () => {
  it('sums the Swiss phases and takes the cut from the bracket phase', () => {
    expect(phaseSummary(dlc)).toEqual({ phases: dlc.tournament_phases, eliminationPhase: bracket, totalSwissRounds: 15, topCutSize: 8 })
  })

  it("prefers the event's own top_cut_size", () => {
    expect(phaseSummary({ ...dlc, top_cut_size: 16 }).topCutSize).toBe(16)
  })

  it('counts a phase with no round count as zero and has no cut without a bracket', () => {
    const summary = phaseSummary({ tournament_phases: [swiss('Swiss', 4), swiss('')] })
    expect(summary).toMatchObject({ eliminationPhase: undefined, totalSwissRounds: 4, topCutSize: null })
  })

  it('reads an event with no phases as empty', () => {
    for (const event of [null, undefined, {}]) {
      expect(phaseSummary(event)).toEqual({ phases: [], eliminationPhase: undefined, totalSwissRounds: 0, topCutSize: null })
    }
  })

  it('is what the Discord bot and the archive import both report', () => {
    for (const event of [dlc, { ...dlc, top_cut_size: 16 }, { name: 'Locals', tournament_phases: [swiss('Swiss', 4)] }]) {
      const { totalSwissRounds, topCutSize, eliminationPhase } = phaseSummary(event)
      expect(getTournamentStructure(event)).toMatchObject({ totalSwissRounds, topCutSize })
      expect(deriveTournamentStructure(event)).toMatchObject({ totalSwissRounds, topCutSize, hasElimination: Boolean(eliminationPhase) })
      expect(eliminationPhaseName(event)).toBe(eliminationPhase?.phase_name ?? null)
    }
  })
})
