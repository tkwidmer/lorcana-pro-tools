import { describe, it, expect } from 'vitest'
import { qualificationsOf } from '../qualifications'

const row = (id: number, rank: number, match_points: number, disqualified = false) => ({
  rph_player_id: String(id), player_name: `P${id}`, rank, match_points, disqualified,
})
const base = { eventId: '1', event: 'DLC Test', region: 'Europe', year: 2027 }

describe('qualificationsOf', () => {
  // ranks 1..5 on 12, 9, 9, 9, 6 points
  const standings = [row(5, 5, 6), row(1, 1, 12), row(2, 2, 9), row(3, 3, 9), row(4, 4, 9)]

  it('a hard cut takes the top ranks only, best first', () => {
    const got = qualificationsOf({ ...base, top: 2 }, standings)
    expect(got.map((q) => q.playerId)).toEqual(['1', '2'])
    expect(got.every((q) => !q.worlds)).toBe(true)
  })

  it('with ties, everyone level on points with the last rank is in', () => {
    expect(qualificationsOf({ ...base, top: 2, ties: true }, standings).map((q) => q.playerId)).toEqual(['1', '2', '3', '4'])
  })

  it('the winner earns Worlds only where the event awards it', () => {
    const got = qualificationsOf({ ...base, top: 2, worlds: true }, standings)
    expect(got.map((q) => q.worlds)).toEqual([true, false])
  })

  it('a disqualified player earns nothing', () => {
    const dq = [row(1, 1, 12, true), row(2, 2, 9)]
    expect(qualificationsOf({ ...base, top: 2, worlds: true }, dq).map((q) => [q.playerId, q.worlds])).toEqual([['2', false]])
  })
})
