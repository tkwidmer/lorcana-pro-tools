import { describe, it, expect } from 'vitest'
import { inksOfRelationship, playerInks, inkPairMeta, ratingAdjustedPairs, inkPairMatrix, inkPairCountLines, cutQualifiers, conversionFunnel, bestOfLeaders, bestOfRows, bestRankByPair, INK_PAIRS } from '../tournamentInks'
import { metaSlices } from '../streamOverlay'

const rel = (id, inks, order = 1) => ({
  player_order: order,
  player: { id },
  user_event_status: { deck_descriptor_label: inks ? { parts: [{ kind: 'descriptor', value: inks }] } : null },
})
const match = (a, b, extra = {}) => ({ player_match_relationships: [a, b].filter(Boolean), status: 'COMPLETE', ...extra })

// 1 amber/emerald, 2 emerald/steel, 3 amber/emerald, 4 unknown
const matches = [
  match(rel(1, 'emerald,amber'), rel(2, 'emerald,steel', 2), { winning_player: 1 }),
  match(rel(3, 'amber,emerald'), rel(2, 'emerald,steel', 2), { winning_player: 2 }),
  match(rel(1, 'amber,emerald'), rel(3, 'amber,emerald', 2), { winning_player: 3 }),
  match(rel(2, 'emerald,steel'), rel(4, null, 2), { winning_player: 2 }),
  match(rel(1, 'amber,emerald'), rel(2, 'emerald,steel', 2), { match_is_intentional_draw: true }),
  match(rel(3, 'amber,emerald'), rel(2, 'emerald,steel', 2), { status: 'IN_PROGRESS', winning_player: null }),
  match(rel(3, 'amber,emerald'), null, { match_is_bye: true }),
]

describe('tournamentInks', () => {
  it('reads and sorts the deck descriptor', () => {
    expect(inksOfRelationship(rel(1, 'steel,amber'))).toEqual(['amber', 'steel'])
    expect(inksOfRelationship(rel(1, null))).toBeNull()
  })

  it('maps each player to their pair, skipping players without one', () => {
    const map = playerInks(matches)
    expect(map.get('1')).toEqual(['amber', 'emerald'])
    expect(map.has('4')).toBe(false)
    expect(map.size).toBe(3)
  })

  it('builds the field: players, share and the non-mirror record', () => {
    const [ae, es] = inkPairMeta(matches)
    expect(ae).toMatchObject({ key: 'amber/emerald', players: 2, wins: 1, losses: 1, draws: 1 })
    expect(ae.share).toBeCloseTo(66.67, 1)
    expect(ae.winRate).toBe(50)
    expect(es).toMatchObject({ key: 'emerald/steel', players: 1, wins: 1, losses: 1, draws: 1 })
  })

  it('adjusts a pair for its players, over matches between rated players only', () => {
    const rated = (r1, r2) => new Map([['1', { rating: r1, rd: 60 }], ['2', { rating: r2, rd: 60 }]])
    // 1 v 2 went one win and one draw to player 1: 75%.
    const even = ratingAdjustedPairs(matches, rated(1500, 1500))
    expect(even.get('amber/emerald')).toEqual({ matches: 2, actual: 75, expected: 50, adjusted: 75 })
    expect(even.get('emerald/steel').adjusted).toBe(25)
    const favourite = ratingAdjustedPairs(matches, rated(1700, 1500)).get('amber/emerald')
    expect(favourite.expected).toBeGreaterThan(60)
    expect(favourite.adjusted).toBeCloseTo(125 - favourite.expected)
    expect(ratingAdjustedPairs(matches, new Map()).size).toBe(0)
  })

  it('writes the field as Metagame card lines the overlay parses back', () => {
    expect(inkPairCountLines(matches)).toEqual(['Amber/Emerald 2', 'Emerald/Steel 1'])
    expect(metaSlices(inkPairCountLines(matches).join('\n'), null).slices.map((s) => [s.inks, s.count]))
      .toEqual([[['amber', 'emerald'], 2], [['emerald', 'steel'], 1]])
  })

  it('builds the pair-vs-pair matrix from both sides, mirrors on the diagonal', () => {
    const cells = inkPairMatrix(matches)
    expect(cells.get('amber/emerald|emerald/steel')).toEqual({ wins: 1, losses: 1, draws: 1 })
    expect(cells.get('emerald/steel|amber/emerald')).toEqual({ wins: 1, losses: 1, draws: 1 })
    expect(cells.get('amber/emerald|amber/emerald')).toEqual({ wins: 0, losses: 1, draws: 0 })
  })

  it('picks the best-ranked player on each of the 15 pairs', () => {
    const standing = (id, rank) => ({ rank, player: { id } })
    // ranks out of order on purpose; 4 has no pair
    const rows = bestOfLeaders([standing(3, 1), standing(2, 4), standing(1, 2), standing(4, 3)], playerInks(matches))
    expect(INK_PAIRS).toHaveLength(15)
    expect(rows).toHaveLength(15)
    expect(rows[0]).toMatchObject({ key: 'amber/emerald', entry: { rank: 1 } })
    expect(rows[1]).toMatchObject({ key: 'emerald/steel', entry: { rank: 4 } })
    expect(rows.slice(2).every((r) => r.entry === null)).toBe(true)
  })

  it('lists the pair\'s other players on the leader\'s points as tied, in standings order', () => {
    const inksById = new Map([['1', ['amber', 'emerald']], ['3', ['amber', 'emerald']], ['5', ['amber', 'emerald']], ['2', ['emerald', 'steel']]])
    const standing = (id, rank, match_points) => ({ rank, match_points, player: { id } })
    const rows = bestOfLeaders([standing(5, 9, 12), standing(3, 4, 15), standing(1, 2, 15), standing(2, 1, 15)], inksById)
    const ae = rows.find((r) => r.key === 'amber/emerald')
    expect(ae.entry.rank).toBe(2)
    expect(ae.tied.map((e) => e.rank)).toEqual([4])
    expect(rows.find((r) => r.key === 'emerald/steel').tied).toEqual([])
    expect(rows.find((r) => r.entry === null).tied).toEqual([])
    expect(bestRankByPair([standing(5, 9, 12), standing(3, 4, 15), standing(1, 2, 15), standing(2, 1, 15)], inksById))
      .toEqual(new Map([['emerald/steel', 1], ['amber/emerald', 2]]))
    expect(bestRankByPair(null, inksById).size).toBe(0)
  })
  it('settles a pair\'s Best Of on the standings of the round the pair went out', () => {
    const played = (round, winner, loser, lost, inksW, inksL) => match(rel(winner, inksW), rel(loser, inksL, 2), {
      round_number: round, phase_name: 'Swiss', winning_player: winner, games_won_by_winner: 2, games_won_by_loser: lost,
    })
    // 1 and 2 (amber/emerald) both win round 1 and stop: 1 leads on game win %.
    // Round 2 then lifts 2's opponent, so the final standings put 2 above 1.
    const rounds = [
      played(1, 1, 3, 0, 'amber,emerald', 'emerald,steel'),
      played(1, 2, 4, 1, 'amber,emerald', 'emerald,steel'),
      played(2, 4, 3, 0, 'emerald,steel', 'emerald,steel'),
    ]
    const inksById = playerInks(rounds)
    const final = [4, 2, 1, 3].map((id, i) => ({ rank: i + 1, match_points: 3, player: { id } }))
    expect(bestOfLeaders(final, inksById).find((r) => r.key === 'amber/emerald').entry.player.id).toBe(2)
    const rows = bestOfRows({ standings: final, inksById, matches: rounds, eliminationPhaseNames: [] })
    expect(rows).toHaveLength(15)
    expect(rows[0]).toMatchObject({ key: 'emerald/steel', round: 2, entry: { rank: 1, player: { id: 4 } } })
    expect(rows[1]).toMatchObject({ key: 'amber/emerald', round: 1, entry: { rank: 1, player: { id: 1 }, match_record: '1-0-0' } })
    expect(rows[1].tied.map((e) => e.player.id)).toEqual([2])
    expect(rows[2]).toMatchObject({ entry: null, round: null })
  })

  it('picks a cut by points or by rank', () => {
    const standings = [{ player: { id: 1 }, rank: 1, match_points: 21 }, { player: { id: 2 }, rank: 2, match_points: 18 }, { player: { id: 3 }, rank: 3, match_points: 15 }]
    expect([...cutQualifiers(standings, { type: 'points', value: 18 })]).toEqual(['1', '2'])
    expect([...cutQualifiers(standings, { type: 'rank', value: 1 })]).toEqual(['1'])
    const tiedAt2 = [...standings.slice(0, 2), { player: { id: 3 }, rank: 3, match_points: 18 }, { player: { id: 4 }, rank: 4, match_points: 15 }]
    expect([...cutQualifiers(tiedAt2, { type: 'rank', value: 2, ties: true })]).toEqual(['1', '2', '3'])
  })

  it('converts each pair through each cut against the field', () => {
    // Day 2: players 1 (amber/emerald) and 2 (emerald/steel); Top 1: player 2.
    const { field, rows } = conversionFunnel(matches, [
      { label: 'Day 2', ids: new Set(['1', '2']) },
      { label: 'Top 1', ids: new Set(['2']) },
    ])
    expect(field).toEqual({ players: 3, stages: [{ count: 2, conversion: (2 / 3) * 100 }, { count: 1, conversion: 50 }] })
    const [es, ae] = rows // sorted by the last stage's lift
    expect(es.key).toBe('emerald/steel')
    expect(es.stages[0]).toMatchObject({ count: 1, conversion: 100 })
    expect(es.stages[0].lift).toBeCloseTo(1.5)
    expect(es.stages[1]).toMatchObject({ count: 1, conversion: 100, lift: 2 })
    expect(ae.stages[0]).toMatchObject({ count: 1, conversion: 50 })
    expect(ae.stages[0].lift).toBeCloseTo(0.75)
    expect(ae.stages[1]).toMatchObject({ count: 0, conversion: 0, lift: 0 })
  })

  it('breaks a tie at the last cut by the cut before it, not by field size', () => {
    // amber/emerald: 2 players, none in Day 2. emerald/steel: 1 player, in Day 2. Top 4 and Top 1: player 5 (ruby/sapphire).
    const field = [...matches, match(rel(5, 'ruby,sapphire'), rel(6, 'ruby,sapphire', 2), { winning_player: 5 })]
    const { rows } = conversionFunnel(field, [
      { label: 'Day 2', ids: new Set(['2', '5']) },
      { label: 'Top 4', ids: new Set(['5']) },
      { label: 'Top 1', ids: new Set(['5']) },
    ])
    expect(rows.map((r) => r.key)).toEqual(['ruby/sapphire', 'emerald/steel', 'amber/emerald'])
  })
})
