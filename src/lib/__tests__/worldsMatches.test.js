import { describe, it, expect } from 'vitest'
import { formatOfMatch, deckInksById, pairingMatches, worldsNotesPath } from '../worldsMatches'
import { inksOfRelationship } from '../tournamentInks'

const rel = (id) => ({ player: { id }, user_event_status: { best_identifier: `P${id}` } })
const match = (id, phase, a, b) => ({ id, phase_name: phase, player_match_relationships: [rel(a), rel(b)] })
const deck = (id, ...inks) => ({ id, inks })
const byFormat = {
  sealed: new Map([['1', deck('s1', 'amber', 'ruby', 'steel')]]),
  core: new Map([['1', deck('c1', 'amber', 'steel')], ['2', deck('c2', 'emerald', 'ruby')]]),
  infinity: new Map([['2', deck('i2', 'amethyst', 'sapphire')]]),
}

describe('formatOfMatch', () => {
  it('reads the format from the phase a match is in', () => {
    expect(formatOfMatch(match(1, 'Phase 1', 1, 2)).key).toBe('sealed')
    expect(formatOfMatch(match(1, 'Phase 2', 1, 2)).key).toBe('core')
    expect(formatOfMatch(match(1, 'Phase 3', 1, 2)).key).toBe('infinity')
  })
  it('plays the Top 8 in Core', () => {
    expect(formatOfMatch(match(1, 'Phase 4', 1, 2)).key).toBe('core')
    expect(formatOfMatch(match(1, 'Finals', 1, 2)).label).toBe('Core')
  })
  it('is undefined for a phase Worlds does not have', () => {
    expect(formatOfMatch(match(1, 'Phase 9', 1, 2))).toBeUndefined()
  })
})

describe('deckInksById', () => {
  it('maps each player to their deck\'s inks', () => {
    expect([...deckInksById(byFormat.core)]).toEqual([['1', ['amber', 'steel']], ['2', ['emerald', 'ruby']]])
    expect(deckInksById(new Map()).size).toBe(0)
  })
})

describe('pairingMatches', () => {
  const matches = [match('a', 'Phase 2', 1, 2), match('b', 'Phase 1', 1, 2), match('c', 'Finals', 2, 1), match('d', 'Phase 3', 1, 2)]
  const out = pairingMatches(matches, byFormat)
  const inks = (m) => m.player_match_relationships.map((r) => inksOfRelationship(r))

  it('orders the matches by format: Sealed, Core, Infinity', () => {
    expect(out.map((m) => m.id)).toEqual(['b', 'a', 'c', 'd'])
  })
  it('stamps each player with the inks of that format\'s deck', () => {
    expect(inks(out[0])).toEqual([['amber', 'ruby', 'steel'], null])
    expect(inks(out[1])).toEqual([['amber', 'steel'], ['emerald', 'ruby']])
    expect(inks(out[2])).toEqual([['emerald', 'ruby'], ['amber', 'steel']])
    expect(inks(out[3])).toEqual([null, ['amethyst', 'sapphire']])
  })
  it('leaves out a match in a phase no format plays', () => {
    expect(pairingMatches([match('x', 'Phase 9', 1, 2)], byFormat)).toEqual([])
  })
})

describe('worldsNotesPath', () => {
  const recordOf = (id) => ({ 1: '3-0-0', 2: '2-1-0' })[id]
  const params = (path) => Object.fromEntries(new URLSearchParams(path.split('?')[1]))

  it('links the notes page with both players, their records and their decks for the round\'s format', () => {
    const [m] = pairingMatches([match('a', 'Phase 2', 1, 2)], byFormat)
    const path = worldsNotesPath(...m.player_match_relationships, m, byFormat, recordOf)
    expect(path.startsWith('/stream-overlay/notes?')).toBe(true)
    expect(params(path)).toEqual({
      p1: '1', n1: 'P1', r1: '3-0-0', i1: 'amber,steel',
      p2: '2', n2: 'P2', r2: '2-1-0', i2: 'emerald,ruby',
      event: 'Disney Lorcana World Championship 2026', eid: '1294131', d1: 'c1', d2: 'c2',
    })
  })
  it('leaves out the deck of a player who submitted none for that format', () => {
    const m = match('d', 'Phase 3', 1, 2)
    const p = params(worldsNotesPath(...m.player_match_relationships, m, byFormat, recordOf))
    expect(p.d1).toBeUndefined()
    expect(p.d2).toBe('i2')
  })
})
