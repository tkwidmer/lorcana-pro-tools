import { describe, it, expect } from 'vitest'
import {
  toLocalInput, emptyForm, formFromSession, rowFromForm, sortSessions, filterSessions,
  openCount, openActionItems, toggleActionItem, canAttach, gameFromFlag,
} from '../coachingLog'

const session = (over) => ({
  id: 's1', session_at: '2026-12-05T19:30:00.000Z', title: 'Mulligans vs Ruby/Amethyst', coach: 'Dana',
  notes: 'Keep a **turn-2** play', takeaways: ['Tempo first'], action_items: [{ text: 'Play 10 games', done: true }, { text: 'Flag inked finishers', done: false }],
  games: [], ...over,
})

describe('coachingLog', () => {
  it('formats a date for a datetime-local input in local time', () => {
    expect(toLocalInput(new Date(2026, 11, 5, 9, 7))).toBe('2026-12-05T09:07')
  })

  it('starts a new session at now', () => {
    expect(emptyForm(new Date(2026, 0, 2, 20, 0))).toMatchObject({ title: '', session_at: '2026-01-02T20:00', takeaways: [], action_items: [], games: [] })
  })

  it('round-trips a session through the form', () => {
    const s = session()
    const { id, ...row } = s
    expect(id).toBe('s1')
    expect(rowFromForm(formFromSession(s))).toEqual(row)
  })

  it('trims text and drops blank list entries on save', () => {
    const row = rowFromForm({
      ...emptyForm(new Date(2026, 0, 2, 20, 0)), title: '  Prep  ', coach: ' Dana ', notes: '\nnotes\n',
      takeaways: [' one ', '  '], action_items: [{ text: '', done: false }, { text: ' do it ', done: true }],
    })
    expect(row).toMatchObject({ title: 'Prep', coach: 'Dana', notes: 'notes', takeaways: ['one'], action_items: [{ text: 'do it', done: true }] })
  })

  it('refuses a session without a title or a date', () => {
    const form = emptyForm(new Date())
    expect(() => rowFromForm(form)).toThrow('title')
    expect(() => rowFromForm({ ...form, title: 'x', session_at: '' })).toThrow('date')
  })

  it('sorts newest first', () => {
    const sorted = sortSessions([session({ id: 'old', session_at: '2026-10-01T00:00:00.000Z' }), session({ id: 'new' })])
    expect(sorted.map(s => s.id)).toEqual(['new', 'old'])
  })

  it('searches every field, all words, case ignored', () => {
    const all = [session(), session({ id: 's2', title: 'Questing', coach: 'Marcus', notes: '', takeaways: [], action_items: [] })]
    expect(filterSessions(all, '')).toBe(all)
    expect(filterSessions(all, 'dana').map(s => s.id)).toEqual(['s1'])
    expect(filterSessions(all, 'MARCUS quest').map(s => s.id)).toEqual(['s2'])
    expect(filterSessions(all, 'tempo').map(s => s.id)).toEqual(['s1'])
    expect(filterSessions(all, 'inked finishers').map(s => s.id)).toEqual(['s1'])
    expect(filterSessions(all, 'dana quest')).toEqual([])
  })

  it('collects open action items with their place in the session', () => {
    const done = session({ id: 'done', action_items: [{ text: 'x', done: true }] })
    expect(openCount(session())).toBe(1)
    expect(openActionItems([session(), done])).toEqual([
      { session: session(), items: [{ index: 1, text: 'Flag inked finishers', done: false }] },
    ])
  })

  it('toggles one action item without touching the session', () => {
    const s = session()
    expect(toggleActionItem(s, 1)[1]).toEqual({ text: 'Flag inked finishers', done: true })
    expect(s.action_items[1].done).toBe(false)
  })

  it('attaches a flag only once its replay is known, as a copy of its saved columns', () => {
    const flag = { kind: 'game', duels_id: 'g1', note: 'n', created_at: 't', replay_id: null, result: null, opp_name: null, opp_colors: null, decklist: null, archived_at: null }
    expect(canAttach(flag)).toBe(false)
    expect(canAttach({ ...flag, replay_id: 'r1' })).toBe(true)
    expect(canAttach({ ...flag, kind: 'replay' })).toBe(true)
    expect(gameFromFlag({ ...flag, replay_id: 'r1' })).not.toHaveProperty('archived_at')
  })
})
