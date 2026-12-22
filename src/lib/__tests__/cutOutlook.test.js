import { describe, it, expect, vi } from 'vitest'
import { cutForecast, cutOutlook, drawClass, intentionalDraws } from '../cutOutlook'
import { analyzeId, liveStandings } from '../tournamentApi'
import fixture from './fixtures/cutOutlookEvent.json'

// Thousands of simulated finishes a test: about half a second each here, and
// ten times that on a CI runner busy with the other files.
vi.setConfig({ testTimeout: 30000 })

// Play Hub event 1225619 going into round 7 (see the fixture's note).
const rel = (id) => ({ player: { id }, user_event_status: { best_identifier: `Player ${id}` } })
const ME = fixture.playerId

function expandMatch([round, p1, p2, winner, won, lost, drawn, intentional], i, reported) {
  const base = { id: i + 1, round_number: round, phase_name: 'Phase 1', games_won_by_winner: won, games_won_by_loser: lost, games_drawn: drawn }
  if (p2 == null) return { ...base, status: 'COMPLETE', match_is_bye: true, winning_player: p1, player_match_relationships: [rel(p1)] }
  const rels = [rel(p1), rel(p2)]
  if (!reported) return { ...base, status: 'IN_PROGRESS', winning_player: null, player_match_relationships: rels }
  return {
    ...base,
    status: 'COMPLETE',
    winning_player: winner === 0 ? null : winner === 1 ? p1 : p2,
    match_is_intentional_draw: winner === 0 && intentional === 1,
    match_is_unintentional_draw: winner === 0 && intentional === 0,
    player_match_relationships: rels,
  }
}

// `reported(row)` says whether a round 7 match already has its real result.
function event({ rounds = 7, reported = () => false } = {}) {
  const standings = fixture.standings.map(([id, dropped]) => ({
    id,
    player: { id, best_identifier: `Player ${id}` },
    user_event_status: { registration_status: dropped ? 'DROPPED' : 'COMPLETE' },
  }))
  const matches = fixture.matches
    .filter(([round]) => round <= rounds)
    .map((row, i) => expandMatch(row, i, row[0] < 7 || reported(row)))
  const structure = {
    eventId: '1225619',
    activePhaseType: 'SWISS',
    activePhaseName: 'Phase 1',
    lastSwissPhaseName: 'Phase 1',
    activeRoundNumber: rounds,
    totalSwissRounds: 7,
    topCutSize: fixture.topCutSize,
    eliminationPhaseNames: ['Phase 2'],
    tiedLine: null,
  }
  return { standings, matches, structure, playerId: ME }
}
const row = (out, result) => out.rows.find((r) => r.result === result)
const mine = ([, p1, p2]) => p1 === ME || p2 === ME

describe('cutOutlook', () => {
  it('gives win, draw and loss rows for every line once the last round is paired', () => {
    const out = cutOutlook(event())
    expect(out).toMatchObject({ roundNumber: 7, totalRounds: 7, paired: true, runs: 4000, lines: [8, 16, 32, 64], cutLine: 8 })
    expect(out.opponentName).toMatch(/^Player \d+$/)
    expect(out.rows.map((r) => r.result)).toEqual(['win', 'draw', 'loss'])
    // What the pairings prove: at most 14 others can end on 15 points or more,
    // and ten players already have 15 or more.
    expect(row(out, 'win').chance[16]).toBe(1)
    expect(row(out, 'draw').chance[8]).toBe(0)
    expect(row(out, 'loss').chance[8]).toBe(0)
    for (const line of out.lines) {
      expect(row(out, 'win').chance[line]).toBeGreaterThanOrEqual(row(out, 'draw').chance[line])
      expect(row(out, 'draw').chance[line]).toBeGreaterThanOrEqual(row(out, 'loss').chance[line])
    }
  })

  it('is exact when only the selected match is open, and lands on Play Hub’s published rank', () => {
    const out = cutOutlook(event({ reported: (m) => !mine(m) }))
    expect(row(out, 'win').finish).toEqual([fixture.finalRank, fixture.finalRank])
    expect(row(out, 'win').chance).toEqual({ 8: 0, 16: 1, 32: 1, 64: 1 })
    for (const r of out.rows) for (const line of out.lines) expect([0, 1]).toContain(r.chance[line])
  })

  it('shows one row when the selected match is already reported', () => {
    const out = cutOutlook(event({ reported: mine }))
    expect(out.rows.map((r) => r.result)).toEqual(['in'])
    expect(out.opponentName).toBeNull()
  })

  it('simulates the pairing before the next round is paired', () => {
    const e = event({ rounds: 6 })
    const out = cutOutlook(e)
    expect(out).toMatchObject({ roundNumber: 7, totalRounds: 7, paired: false, opponentName: null })
    expect(out.rows.map((r) => r.result)).toEqual(['win', 'draw', 'loss'])
    expect(row(out, 'draw').chance[8]).toBe(0)
  })

  it('reads 0% at the cut for a player the exact check calls eliminated', () => {
    const e = event()
    const before = liveStandings(e.standings, e.matches.filter((m) => m.round_number < 7))
    const structure = { topCutSize: 8, swissRoundsRemaining: 1, isElimination: false }
    const out = before.filter((p) => analyzeId(p, before, structure)?.status === 'eliminated' && p.user_event_status.registration_status === 'COMPLETE').slice(0, 3)
    expect(out.length).toBe(3)
    for (const p of out) {
      for (const r of cutOutlook({ ...e, playerId: p.player.id }).rows) expect(r.chance[8]).toBe(0)
    }
    // Three full simulations: 4 to 6 seconds on CI, either side of the 5 second default.
  }, 20000)

  it('gives the chance with nothing fixed and the record each line takes', () => {
    const out = cutOutlook(event())
    const line = out.lines[0]
    const chances = ['win', 'draw', 'loss'].map((r) => row(out, r).chance[line])
    expect(out.overall[line]).toBeGreaterThanOrEqual(Math.min(...chances))
    expect(out.overall[line]).toBeLessThanOrEqual(Math.max(...chances))
    for (const n of out.lines) {
      expect(out.needs[n].record).toMatch(/^\d+-\d+-\d+$/)
      expect(out.needs[n].chance).toBeGreaterThanOrEqual(0)
    }
    // A wider line never asks for a better record.
    const pts = (rec) => { const [w, , d] = rec.split('-').map(Number); return 3 * w + d }
    expect(pts(out.needs[out.lines.at(-1)].record)).toBeLessThanOrEqual(pts(out.needs[line].record))
  })

  it('gives the same numbers for the same data', () => {
    expect(cutOutlook(event())).toEqual(cutOutlook(event()))
  })

  it('is hidden outside the last Swiss phase, once Swiss is over and for a player who is out', () => {
    const e = event()
    expect(cutOutlook({ ...e, structure: { ...e.structure, activePhaseType: 'RANKED_SINGLE_ELIMINATION', activePhaseName: 'Phase 2' } })).toBeNull()
    expect(cutOutlook({ ...e, structure: { ...e.structure, lastSwissPhaseName: 'Day Two Swiss' } })).toBeNull()
    expect(cutOutlook(event({ reported: () => true }))).toBeNull()
    const dropped = fixture.standings.find(([, isDropped]) => isDropped)[0]
    expect(cutOutlook({ ...e, playerId: dropped })).toBeNull()
    expect(cutOutlook({ ...e, matches: null })).toBeNull()
  })
})

// A DLC's Top 32: everyone level on points with 32nd place is in.
const withTies = (e) => ({ ...e, structure: { ...e.structure, tiedLine: 32 } })

describe('cutForecast', () => {
  it('gives the share of each final points total inside each line', () => {
    const out = cutForecast(event())
    expect(out.lines).toEqual([8, 16, 32, 64])
    expect(out.players).toBe(76)
    expect(out.rows.map((r) => r.points)).toEqual([...out.rows.map((r) => r.points)].sort((a, b) => b - a))
    out.rows.forEach((r, i) => {
      expect(r.record).toMatch(/^\d+-\d+-\d+$/)
      out.lines.forEach((n, k) => {
        // More points never does worse, and a wider line never takes fewer.
        if (i) expect(r.chance[n]).toBeLessThanOrEqual(out.rows[i - 1].chance[n])
        if (k) expect(r.chance[n]).toBeGreaterThanOrEqual(r.chance[out.lines[k - 1]])
      })
    })
    // Ten players went into round 7 on 15 or more: no 12 can make a Top 8 on 15... but a 15 can.
    expect(out.rows.find((r) => r.points === 15).chance[8]).toBeGreaterThan(0)
    expect(out.rows.find((r) => r.points === 15).chance[8]).toBeLessThan(0.5)
    expect(out.rows.find((r) => r.points === 13).chance[8]).toBe(0)
    expect([15, 16]).toContain(out.lastSeat[8].points)
    expect(out.rows[0].plus).toBe(true)
    // Cumulative counts everyone on a total or more: it only grows, by at least the row's own players.
    out.rows.forEach((r, i) => i && expect(r.cumulative).toBeGreaterThanOrEqual(out.rows[i - 1].cumulative + r.players - 1e-9))
    expect(out.rows.at(-1).cumulative).toBeLessThanOrEqual(76)
    expect(out.size).toEqual({})
  })

  it('checks how many IDs each line holds, and what the draws in have done to it', () => {
    // Paired, nothing reported: two tables can draw into the Top 8 on 16, and both fit.
    const { ids, lastSeat } = cutForecast(event())
    expect(ids[8]).toMatchObject({ total: 16, tables: 2, holds: 2, drawn: 0, open: 2, room: 2, over: false })
    expect(ids[8].ifAllDraw.lastSeat.points).toBeGreaterThanOrEqual(lastSeat[8].points)
    for (const n of [16, 32, 64]) expect(ids[n].holds).toBeLessThanOrEqual(ids[n].tables)
    // As played: both drew, and so did two 15-point tables, so nine players reached 16 for eight seats.
    const drawn = cutForecast(event({ reported: (row) => row[3] === 0 })).ids[8]
    expect(drawn).toMatchObject({ drawn: 2, open: 0, room: 0, over: true, ifAllDraw: null })
    // Before the last round there is nothing to check.
    expect(cutForecast(event({ rounds: 6 })).ids).toBeNull()
  })

  it('checks a player\'s own table: safe to draw until the other draws come in', () => {
    const top = fixture.matches.find(([round, , , winner, , , , intentional]) => round === 7 && winner === 0 && intentional === 1)[1]
    expect(cutOutlook({ ...event(), playerId: top }).ids[8]).toMatchObject({ mine: true, mineSafe: true })
    const late = cutOutlook({ ...event({ reported: (row) => row[3] === 0 && row[1] !== top }), playerId: top }).ids[8]
    expect(late).toMatchObject({ mine: true, mineSafe: false })
    // 12 points going in: a draw locks no Top 8.
    expect(cutOutlook({ ...event(), playerId: ME }).ids[8].mine).toBe(false)
  })

  it('takes everyone level with the last seat on a tied line', () => {
    const strict = cutForecast(event())
    const tied = cutForecast(withTies(event()))
    expect(tied.tied).toEqual([32])
    expect(tied.lastSeat).toEqual(strict.lastSeat)
    for (const r of tied.rows) {
      expect(r.chance[8]).toBe(strict.rows.find((x) => x.points === r.points).chance[8])
      expect(r.chance[32]).toBeGreaterThanOrEqual(strict.rows.find((x) => x.points === r.points).chance[32])
    }
    // The last seat's total gets in whole: 12 points, where a strict Top 32 splits it.
    expect(tied.rows.find((r) => r.points === 12).chance[32]).toBeGreaterThan(strict.rows.find((r) => r.points === 12).chance[32])
    expect(tied.size[32][0]).toBeGreaterThanOrEqual(32)
    expect(tied.size[32][1]).toBeGreaterThanOrEqual(tied.size[32][0])
  })

  it('reads a tied line by points alone in a player\'s outlook', () => {
    const e = event()
    const id = liveStandings(e.standings, e.matches.filter((m) => m.round_number < 7)).find((p) => p.match_points === 9 && p.user_event_status.registration_status !== 'DROPPED').player.id
    const strict = cutOutlook({ ...e, playerId: id })
    const tied = cutOutlook({ ...withTies(e), playerId: id })
    expect(tied.overall[8]).toBe(strict.overall[8])
    expect(tied.overall[32]).toBeGreaterThan(strict.overall[32])
  })

  it('holds still, and is hidden when the outlook is', () => {
    expect(cutForecast(event())).toEqual(cutForecast(event()))
    expect(cutForecast(event({ reported: () => true }))).toBeNull()
    const e = event()
    expect(cutForecast({ ...e, structure: { ...e.structure, lastSwissPhaseName: 'Day Two Swiss' } })).toBeNull()
  })
})

describe('intentionalDraws', () => {
  it('counts flagged IDs and draws reported within 8 minutes of pairings', () => {
    const at = (minutes) => new Date(Date.UTC(2026, 11, 20, 0, minutes)).toISOString()
    const m = (updated, extra) => ({ created_at: at(0), updated_at: at(updated), ...extra })
    const round = [
      m(3, { match_is_intentional_draw: true }),
      m(40, { match_is_intentional_draw: true }), // flagged: counts whenever it came in
      m(7, { match_is_unintentional_draw: true }), // unflagged but early: an ID
      m(66, { match_is_unintentional_draw: true }), // a real draw
      m(5, { winning_player: 1 }), // a fast win is not a draw
    ]
    expect(intentionalDraws(round)).toEqual([round[0], round[1], round[2]])
  })
})

describe('drawClass', () => {
  // Ten players going into the last round of a Top 4: three on 12, two on 10, two on 9, three on 6.
  const points = [12, 12, 12, 10, 10, 9, 9, 6, 6, 6]
  const atLeast = (x) => points.filter((p) => p >= x).length
  it('sorts last-round tables by who is locked on a draw', () => {
    // 12 v 12: taking the draw, only the third 12 can still finish above 13.
    expect(drawClass(12, 12, atLeast, 4)).toBe('bothLocked')
    // 12 v 10: the 12 is locked; on 11 the 10 could be passed by six others.
    expect(drawClass(12, 10, atLeast, 4)).toBe('oneLocked')
    // 10 v 10: three players are ahead, so both are inside a Top 4, but the
    // 12s and the 9s could all finish above 11.
    expect(drawClass(10, 10, atLeast, 4)).toBe('bothInside')
    expect(drawClass(10, 6, atLeast, 4)).toBe('other')
    expect(drawClass(6, 6, atLeast, 4)).toBe('other')
  })
  it('has no locked or inside tables without a top cut', () => {
    expect(drawClass(12, 12, atLeast, null)).toBe('other')
  })
})
