import { describe, it, expect } from 'vitest'
import { deckSummary, withDeckInks, cardUsage, deckField, swissRecords, deckStats, archetypeField, archetypeMatrix, hasFinishedRound, cutLine, finalResult } from '../worldsHub'
import { inkPairMeta } from '../tournamentInks'

const card = (display_name, quantity) => ({ quantity, card: { display_name } })

describe('deckSummary', () => {
  it('reads the inks from the descriptor and the main section cards', () => {
    const deck = {
      id: 'd1',
      name: 'Bling blang blow',
      descriptor: { kind: 'symbols', values: ['sapphire', 'amber'] },
      sections: [
        { section_type: 'main', cards: [card('Mowgli - Man Cub', 2), card('Judy Hopps - Lead Detective', 4)] },
        { section_type: 'other', cards: [card('Ignored', 1)] },
      ],
    }
    expect(deckSummary(deck)).toEqual({
      id: 'd1',
      inks: ['amber', 'sapphire'],
      cards: [{ name: 'Mowgli - Man Cub', count: 2 }, { name: 'Judy Hopps - Lead Detective', count: 4 }],
    })
  })
})

describe('withDeckInks', () => {
  const match = (a, b, winner) => ({
    status: 'COMPLETE',
    winning_player: winner,
    player_match_relationships: [{ player: { id: a }, user_event_status: {} }, { player: { id: b }, user_event_status: {} }],
  })

  it('stamps each player\'s inks so the ink-pair stats read them', () => {
    const inks = new Map([['1', ['amber', 'sapphire']], ['2', ['emerald', 'steel']]])
    const rows = inkPairMeta(withDeckInks([match(1, 2, 1)], inks))
    expect(rows.map((r) => [r.key, r.players, r.wins, r.losses])).toEqual([
      ['amber/sapphire', 1, 1, 0],
      ['emerald/steel', 1, 0, 1],
    ])
  })

  it('leaves a player without a deck unlabelled', () => {
    const [m] = withDeckInks([match(1, 3, 1)], new Map([['1', ['amber', 'ruby']]]))
    expect(m.player_match_relationships[1].user_event_status.deck_descriptor_label).toBeNull()
  })
})

describe('cardUsage and deckField', () => {
  const decks = [
    { inks: ['amber', 'sapphire'], cards: [{ name: 'A', count: 4 }, { name: 'B', count: 2 }] },
    { inks: ['amber', 'sapphire'], cards: [{ name: 'B', count: 3 }] },
    { inks: ['amethyst', 'ruby', 'steel'], cards: [{ name: 'C', count: 1 }] },
  ]

  it('counts decks and copies per card, most-played first', () => {
    expect(cardUsage(decks)).toEqual([
      { name: 'B', decks: 2, copies: 5 },
      { name: 'A', decks: 1, copies: 4 },
      { name: 'C', decks: 1, copies: 1 },
    ])
  })

  it('counts players per ink combination', () => {
    expect(deckField(decks)).toEqual([
      { key: 'amber/sapphire', inks: ['amber', 'sapphire'], players: 2 },
      { key: 'amethyst/ruby/steel', inks: ['amethyst', 'ruby', 'steel'], players: 1 },
    ])
  })
})

describe('swissRecords', () => {
  const m = (phase_name, winner, extra = {}) => ({
    phase_name,
    status: 'COMPLETE',
    winning_player: winner,
    games_won_by_winner: 2,
    games_won_by_loser: 0,
    player_match_relationships: [{ player: { id: 1 }, user_event_status: {} }, { player: { id: 2 }, user_event_status: {} }],
    ...extra,
  })

  it('splits a player\'s record by format, Swiss only', () => {
    const matches = [
      m('Phase 1', 1), m('Phase 1', 2), m('Phase 1', 1, { match_is_bye: true, player_match_relationships: [{ player: { id: 1 }, user_event_status: {} }] }),
      m('Phase 2', 1), m('Phase 2', null, { match_is_intentional_draw: true }), m('Phase 2', null, { status: 'IN_PROGRESS' }),
      m('Phase 4', 1),
    ]
    expect(swissRecords(matches, 1)).toEqual({
      sealed: { wins: 2, losses: 1, draws: 0 },
      core: { wins: 1, losses: 0, draws: 1 },
    })
  })
})

describe('archetypeField', () => {
  const rel = (id) => ({ player: { id }, user_event_status: {} })
  const m = (a, b, winner, extra = {}) => ({ status: 'COMPLETE', winning_player: winner, player_match_relationships: [rel(a), rel(b)], ...extra })
  const decks = new Map([['1', { inks: ['amber', 'steel'] }], ['2', { inks: ['amber', 'steel'] }], ['3', { inks: ['emerald', 'ruby'] }], ['4', { inks: ['emerald', 'ruby'] }]])
  const archetypes = new Map([['1', 'Rockstar Aggro'], ['2', 'Rockstar Aggro'], ['3', 'Ruby R.E.D.'], ['4', null]])

  it('groups decks by archetype, unmatched by inks, with non-mirror records', () => {
    const rows = archetypeField(decks, archetypes, [
      m(1, 3, 1), m(3, 2, 3), m(4, 1, 4), m(1, 2, 1),
      m(2, 3, null, { match_is_intentional_draw: true }), m(2, 4, null, { status: 'IN_PROGRESS' }),
    ])
    expect(rows).toEqual([
      { key: 'Rockstar Aggro', name: 'Rockstar Aggro', inks: ['amber', 'steel'], players: 2, share: 0.5, wins: 1, losses: 2, draws: 1 },
      { key: 'Ruby R.E.D.', name: 'Ruby R.E.D.', inks: ['emerald', 'ruby'], players: 1, share: 0.25, wins: 1, losses: 1, draws: 1 },
      { key: 'other:emerald/ruby', name: null, inks: ['emerald', 'ruby'], players: 1, share: 0.25, wins: 1, losses: 0, draws: 0 },
    ])
  })

  it('archetypeMatrix gives each side its record against the other, mirrors once on the diagonal', () => {
    const cells = archetypeMatrix(decks, archetypes, [
      m(1, 3, 1), m(3, 2, 3), m(1, 2, 1),
      m(2, 3, null, { match_is_intentional_draw: true }), m(2, 4, null, { status: 'IN_PROGRESS' }),
    ])
    expect(Object.fromEntries(cells)).toEqual({
      'Rockstar Aggro|Ruby R.E.D.': { wins: 1, losses: 1, draws: 1 },
      'Ruby R.E.D.|Rockstar Aggro': { wins: 1, losses: 1, draws: 1 },
      'Rockstar Aggro|Rockstar Aggro': { wins: 1, losses: 0, draws: 0 },
    })
  })
})

describe('deckStats', () => {
  it('counts cards, inkable copies, average cost, kinds and the curve', () => {
    const c = (cost, type, inkwell, subtypes = []) => ({ cost, type, inkwell, subtypes })
    const stats = deckStats([
      { count: 4, card: c(0, 'Character', true) },
      { count: 2, card: c(3, 'Action', false, ['Song']) },
      { count: 2, card: c(2, 'Action', true) },
      { count: 1, card: c(10, 'Item', false) },
      { count: 3, card: null },
    ])
    expect(stats).toEqual({
      cards: 12,
      inkable: 6,
      avgCost: (0 + 6 + 4 + 10) / 9,
      kinds: { Characters: 4, Actions: 2, Songs: 2, Items: 1, Locations: 0 },
      curve: [4, 2, 2, 0, 0, 0, 0, 0, 1],
    })
  })
})

describe('hasFinishedRound', () => {
  const m = (round, status, winner) => ({
    round_number: round, status, winning_player: winner,
    player_match_relationships: [1, 2].map((id) => ({ player: { id }, user_event_status: { best_identifier: `P${id}` } })),
  })
  it('is false while every round still has a match in progress', () => {
    expect(hasFinishedRound([m(4, 'COMPLETE', 1), m(4, 'IN_PROGRESS', null)])).toBe(false)
    expect(hasFinishedRound([])).toBe(false)
  })
  it('is true once one round has every match decided', () => {
    expect(hasFinishedRound([m(4, 'COMPLETE', 1), m(4, 'COMPLETE', 2), m(5, 'IN_PROGRESS', null)])).toBe(true)
  })
})

describe('cutLine', () => {
  const row = (match_points, status = 'COMPLETE') => ({ match_points, user_event_status: { registration_status: status } })
  const rows = (pts, n) => Array.from({ length: n }, () => row(pts))

  it('projects the line from the standings after round 9 of 11', () => {
    const standings = [...rows(24, 1), ...rows(21, 2), ...rows(18, 6), ...rows(15, 10), ...rows(12, 10), ...rows(9, 5), ...rows(6, 4, 'DROPPED')]
    expect(cutLine(standings, 2, 11)).toEqual({ safe: '8-3', bubble: '7-4', spots: 4, players: 6 })
  })

  it('writes draws as a third number and is null once Swiss is over', () => {
    expect(cutLine([...rows(22, 8), ...rows(19, 8)], 0, 11)).toBeNull()
    // one round left: 22 ×2, 19 ×6, 16 ×4; the line lands exactly under 19, so no bubble
    expect(cutLine([...rows(19, 4), ...rows(16, 8)], 1, 11)).toMatchObject({ safe: '6-4-1', bubble: null })
    // 22 ×3, 19 ×6: 3 safe, 5 of 6 on 19
    expect(cutLine([...rows(19, 6), ...rows(16, 6)], 1, 11)).toMatchObject({ safe: '7-3-1', bubble: '6-4-1', spots: 5, players: 6 })
  })
})

describe('finalResult', () => {
  const match = (phase, round, status, winner, ids) => ({
    phase_name: phase, round_number: round, status, winning_player: winner,
    games_won_by_winner: 2, games_won_by_loser: 0,
    player_match_relationships: ids.map((id) => ({ player: { id } })),
  })
  const semis = [match('Phase 4', 13, 'COMPLETE', 1, [1, 2]), match('Phase 4', 13, 'COMPLETE', 3, [3, 4])]

  it('names the winner and runner-up of the one match in the last round', () => {
    expect(finalResult([...semis, match('Finals', 14, 'COMPLETE', 3, [1, 3])], ['Phase 4', 'Finals']))
      .toEqual({ winnerId: '3', loserId: '1', score: '2–0' })
  })

  it('is null before the Final is reported, and before the bracket exists', () => {
    expect(finalResult(semis, ['Phase 4', 'Finals'])).toBeNull()
    expect(finalResult([...semis, match('Finals', 14, 'IN_PROGRESS', null, [1, 3])], ['Phase 4', 'Finals'])).toBeNull()
    expect(finalResult([match('Phase 2', 5, 'COMPLETE', 1, [1, 2])], ['Phase 4', 'Finals'])).toBeNull()
  })
})
