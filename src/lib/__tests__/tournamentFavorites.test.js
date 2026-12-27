import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('../supabaseClient', () => ({ supabase: {} }))
const { loadFavorites, toggleFavorite } = await import('../tournamentFavorites')

const KEY = 'lorcana_tournament_favorites'

describe('tournamentFavorites, signed out', () => {
  let store
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v) },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('has no favorites with nothing stored', async () => {
    expect(await loadFavorites(null)).toEqual({})
  })

  it('stars and unstars a player in localStorage', async () => {
    const starred = await toggleFavorite(null, {}, 8770, 'Teagan W')
    expect(starred).toEqual({ 8770: { name: 'Teagan W' } })
    expect(await loadFavorites(null)).toEqual(starred)
    expect(await toggleFavorite(null, starred, 8770, 'Teagan W')).toEqual({})
    expect(store[KEY]).toBe('{}')
  })

  it.each(['{bad', 'null', '[]', '"x"', '5'])('reads a stored %s as no favorites', async (text) => {
    store[KEY] = text
    expect(await loadFavorites(null)).toEqual({})
  })
})
