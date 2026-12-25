import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  cacheDeckDetail, getDeletedDeckIds, markDeckDeleted, readDeckDetails, readDeckNames, readMyName, saveDeckNames,
} from '../matchHistoryStore'

let store
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
  })
})

describe('matchHistoryStore', () => {
  it('reads and writes deck names under lorcana_deck_names', () => {
    expect(readDeckNames()).toEqual({})
    saveDeckNames({ d1: 'Tempo' })
    expect(store.lorcana_deck_names).toBe('{"d1":"Tempo"}')
    expect(readDeckNames()).toEqual({ d1: 'Tempo' })
  })

  it.each(['{bad', '"x"', '[]', 'null', '5'])('reads deck names and deck details stored as %s as none', (text) => {
    store.lorcana_deck_names = text
    store.lorcana_deck_details = text
    expect(readDeckNames()).toEqual({})
    expect(readDeckDetails()).toEqual({})
  })

  it('replaces corrupt deck details with the next cached deck', () => {
    store.lorcana_deck_details = '{bad'
    cacheDeckDetail('d1', { cardIds: ['1-1'] })
    expect(JSON.parse(store.lorcana_deck_details)).toEqual({ d1: { cardIds: ['1-1'] } })
  })

  it('reads the stored player name, empty when unset', () => {
    expect(readMyName()).toBe('')
    store.lorcana_my_name = 'Teagan'
    expect(readMyName()).toBe('Teagan')
  })

  it('caches deck details one deck at a time', () => {
    expect(readDeckDetails()).toEqual({})
    cacheDeckDetail('d1', { cardIds: ['1-1'] })
    cacheDeckDetail('d2', { cardIds: ['2-2'] })
    cacheDeckDetail('d1', { cardIds: ['9-9'] })
    expect(JSON.parse(store.lorcana_deck_details)).toEqual({ d1: { cardIds: ['9-9'] }, d2: { cardIds: ['2-2'] } })
  })

  it('remembers deleted deck ids without repeats', () => {
    expect([...getDeletedDeckIds()]).toEqual([])
    markDeckDeleted('d1')
    markDeckDeleted('d2')
    markDeckDeleted('d1')
    expect(store.lorcana_deleted_deck_ids).toBe('["d1","d2"]')
    expect(getDeletedDeckIds().has('d2')).toBe(true)
  })

  it.each(['[', '{}', '"abc"', 'null', '5'])('reads deleted ids stored as %s as none', (text) => {
    store.lorcana_deleted_deck_ids = text
    expect(getDeletedDeckIds().size).toBe(0)
  })
})
