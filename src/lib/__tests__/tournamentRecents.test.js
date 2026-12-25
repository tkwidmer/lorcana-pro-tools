import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getRecents, saveRecent, removeRecent } from '../tournamentRecents'

const KEY = 'lorcana_tournament_recents'
const entry = (eventId, name = `Event ${eventId}`) => ({ eventId, url: `https://tcg.ravensburgerplay.com/events/${eventId}`, eventName: name, lastViewedAt: 1 })

describe('tournamentRecents', () => {
  let store
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is empty with nothing stored or with something unreadable', () => {
    expect(getRecents()).toEqual([])
    store.set(KEY, '{not json')
    expect(getRecents()).toEqual([])
  })

  it('puts the latest event first and returns what it stored', () => {
    saveRecent(entry('1'))
    expect(saveRecent(entry('2'))).toEqual([entry('2'), entry('1')])
    expect(JSON.parse(store.get(KEY))).toEqual([entry('2'), entry('1')])
    expect(getRecents()).toEqual([entry('2'), entry('1')])
  })

  it('moves an event viewed again to the front with its new details', () => {
    saveRecent(entry('1'))
    saveRecent(entry('2'))
    expect(saveRecent(entry('1', 'Renamed'))).toEqual([entry('1', 'Renamed'), entry('2')])
  })

  it('keeps the eight most recent', () => {
    for (let i = 1; i <= 10; i++) saveRecent(entry(String(i)))
    expect(getRecents().map((t) => t.eventId)).toEqual(['10', '9', '8', '7', '6', '5', '4', '3'])
  })

  it('removes one event and leaves the rest in order', () => {
    for (const id of ['1', '2', '3']) saveRecent(entry(id))
    expect(removeRecent('2').map((t) => t.eventId)).toEqual(['3', '1'])
    expect(removeRecent('nope').map((t) => t.eventId)).toEqual(['3', '1'])
    expect(getRecents().map((t) => t.eventId)).toEqual(['3', '1'])
  })

  it.each(['null', '{}', '5'])('reads a stored %s as no recents, and the next save replaces it', (text) => {
    store.set(KEY, text)
    expect(getRecents()).toEqual([])
    expect(saveRecent(entry('1'))).toEqual([entry('1')])
  })
})
