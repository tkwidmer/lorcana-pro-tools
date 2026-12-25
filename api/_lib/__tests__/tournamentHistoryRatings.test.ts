import { describe, it, expect } from 'vitest'
import { ratingRowsOf } from '../tournamentHistoryRatings'
import { INITIAL_RATING } from '../glicko'

const events = [
  { id: 'db-1', rph_event_id: '100', event_date: '2026-01-10' },
  { id: 'db-2', rph_event_id: '200', event_date: '2026-03-10' },
]
const match = (event_id: string, p1: [string, string | null], p2: [string, string | null], winner_id: string | null, is_draw = false) => ({
  event_id, player1_id: p1[0], player1_name: p1[1], player2_id: p2[0], player2_name: p2[1], winner_id, is_draw,
})

describe('ratingRowsOf', () => {
  it('gives every player in a match one row, stamped with the run time', () => {
    const rows = ratingRowsOf(events, [match('db-1', ['1', 'Ann'], ['2', 'Bo'], '1'), match('db-2', ['1', 'Ann'], ['3', 'Cy'], null, true)], 'run-1')
    expect(rows.map((r) => r.player_id).sort()).toEqual(['1', '2', '3'])
    expect(rows.every((r) => r.updated_at === 'run-1')).toBe(true)
    const ann = rows.find((r) => r.player_id === '1')!
    expect(ann).toMatchObject({ player_name: 'Ann', matches: 2, wins: 1, losses: 0, draws: 1, last_event_date: '2026-03-10' })
    expect(ann.history).toHaveLength(2)
    expect(ann.rating).toBeGreaterThan(INITIAL_RATING)
    expect(rows.find((r) => r.player_id === '2')).toMatchObject({ wins: 0, losses: 1, draws: 0, last_event_date: '2026-01-10' })
  })
  it('names each player as their latest event did, whatever order the matches come in', () => {
    const rows = ratingRowsOf(events, [
      match('db-2', ['1', 'Ann W'], ['2', 'Bo'], '1'),
      match('db-1', ['1', 'Ann'], ['2', null], '2'),
    ], 'run')
    expect(rows.find((r) => r.player_id === '1')!.player_name).toBe('Ann W')
    expect(rows.find((r) => r.player_id === '2')!.player_name).toBe('Bo')
  })
  it('leaves the name null for a player no match names', () => {
    const rows = ratingRowsOf(events, [match('db-1', ['1', null], ['2', 'Bo'], '1')], 'run')
    expect(rows.find((r) => r.player_id === '1')!.player_name).toBeNull()
  })
  it('has no rows for an archive with no rated match', () => {
    expect(ratingRowsOf(events, [], 'run')).toEqual([])
    expect(ratingRowsOf([], [], 'run')).toEqual([])
  })
})
