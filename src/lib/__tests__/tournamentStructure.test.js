import { describe, it, expect } from 'vitest'
import { phaseCuts, rphEventUrl, extractEventId } from '../tournamentStructure'
import * as api from '../tournamentApi'

const round = (id, standings = 'GENERATED') => ({ id, standings_status: standings })
const swiss = (name, n, rounds, over = {}) => ({ round_type: 'SWISS', phase_name: name, number_of_rounds: n, rounds, ...over })
const bracket = (rank, over = {}) => ({ round_type: 'RANKED_SINGLE_ELIMINATION', phase_name: 'Top Cut', rank_required_to_enter_phase: rank, rounds: [], ...over })

describe('rphEventUrl', () => {
  it('is the Play Hub event page extractEventId() reads back', () => {
    expect(rphEventUrl('1323660')).toBe('https://tcg.ravensburgerplay.com/events/1323660')
    expect(extractEventId(rphEventUrl(528227))).toBe('528227')
  })
})

describe('phaseCuts', () => {
  it('has no cut in an event of one phase, or between phases with no cutoff', () => {
    expect(phaseCuts([swiss('Swiss', 2, [round('a'), round('b')])])).toEqual([])
    expect(phaseCuts([swiss('Day 1', 1, [round('a')]), swiss('Day 2', 1, [])])).toEqual([])
  })

  it('reads a Top 8 from the last Swiss round once it has standings, with an optional Top 32 before it', () => {
    const phases = [swiss('Swiss', 2, [round('a'), round('b')]), bracket(8)]
    expect(phaseCuts(phases, null)).toEqual([
      { label: 'Top 32', cutoff: { type: 'rank', value: 32, ties: false }, fromRoundId: 'b', optional: true },
      { label: 'Top 8', cutoff: { type: 'rank', value: 8 }, fromRoundId: 'b' },
    ])
  })

  it('takes ties into the Top 32 only where the tied line is 32', () => {
    const phases = [swiss('Swiss', 1, [round('a')]), bracket(8)]
    expect(phaseCuts(phases, 32)[0].cutoff).toEqual({ type: 'rank', value: 32, ties: true })
    expect(phaseCuts(phases, 16)[0].cutoff.ties).toBe(false)
  })

  it('adds no Top 32 before a cut of 32 or more', () => {
    expect(phaseCuts([swiss('Swiss', 1, [round('a')]), bracket(32)]).map((c) => c.label)).toEqual(['Top 32'])
    expect(phaseCuts([swiss('Swiss', 1, [round('a')]), bracket(64)])).toEqual([{ label: 'Top 64', cutoff: { type: 'rank', value: 64 }, fromRoundId: 'a' }])
  })

  it('is undecided until every round of the phase before exists and the last has standings', () => {
    const cutsOf = (rounds) => phaseCuts([swiss('Swiss', 2, rounds), bracket(8)]).map((c) => c.fromRoundId)
    expect(cutsOf([round('a')])).toEqual([null, null])
    expect(cutsOf([round('a'), round('b', 'PENDING')])).toEqual([null, null])
    expect(cutsOf([])).toEqual([null, null])
  })

  it('labels a points cut into the second Swiss phase Day 2, and a later one by its phase name', () => {
    const phases = [
      swiss('Phase 1', 1, [round('a')]),
      swiss('Phase 2', 1, [round('b')], { points_required_to_enter_phase: 18 }),
      swiss('Gold Bracket', 1, [], { points_required_to_enter_phase: 30 }),
    ]
    expect(phaseCuts(phases)).toEqual([
      { label: 'Day 2', cutoff: { type: 'points', value: 18 }, fromRoundId: 'a' },
      { label: 'Gold Bracket', cutoff: { type: 'points', value: 30 }, fromRoundId: 'b' },
    ])
  })
})

describe('tournamentApi', () => {
  it('still exports the structure helpers its other importers read', () => {
    for (const name of ['extractEventId', 'withPhasePoints', 'phaseCuts', 'getTournamentStructure']) expect(typeof api[name]).toBe('function')
  })
})
