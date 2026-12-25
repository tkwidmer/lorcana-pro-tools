import { describe, it, expect, beforeEach, vi } from 'vitest'
import { getIgnored, ignorePlayer, unignorePlayer } from '../ignoredPlayers'

let store
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
  })
})

describe('ignoredPlayers', () => {
  it('starts empty', () => {
    expect(getIgnored()).toEqual([])
  })

  it('adds a name once and removes it', () => {
    ignorePlayer('Alice')
    ignorePlayer('Bob')
    ignorePlayer('Alice')
    expect(getIgnored()).toEqual(['Alice', 'Bob'])
    expect(store.lorcana_ignored_players).toBe('["Alice","Bob"]')
    unignorePlayer('Alice')
    expect(getIgnored()).toEqual(['Bob'])
  })

  it('removing a name that is not there changes nothing', () => {
    ignorePlayer('Alice')
    unignorePlayer('Zed')
    expect(getIgnored()).toEqual(['Alice'])
  })

  it('reads stored text that is not JSON as empty', () => {
    store.lorcana_ignored_players = '{oops'
    expect(getIgnored()).toEqual([])
  })

  it.each(['{bad', 'null', '{}', '5'])('reads a stored %s as no ignored players, and the next change replaces it', (text) => {
    store.lorcana_ignored_players = text
    expect(getIgnored()).toEqual([])
    ignorePlayer('Alice')
    expect(store.lorcana_ignored_players).toBe('["Alice"]')
  })
})
