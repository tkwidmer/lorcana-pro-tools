import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn(() => Promise.resolve({ error: null }))
vi.mock('../supabaseClient', () => ({ supabase: { rpc: (...args) => rpc(...args) }, getCurrentUser: vi.fn() }))

const { failureTracker, readUploadedRoom, storeUploadedRoom } = await import('../streamTables')

describe('failureTracker', () => {
  beforeEach(() => { rpc.mockClear(); vi.spyOn(console, 'warn').mockImplementation(() => {}) })

  it('logs the first failure of a run and the recovery, never the repeats', () => {
    vi.useFakeTimers()
    const t = failureTracker('table-1', 'panel', 'rph_poll')
    t.ok()
    t.fail(new Error('HTTP 502'))
    t.fail(new Error('HTTP 502'))
    vi.advanceTimersByTime(45_000)
    t.ok()
    t.ok()
    vi.useRealTimers()
    expect(rpc.mock.calls.map(([, a]) => [a.p_kind, a.p_detail])).toEqual([
      ['rph_poll_failed', 'HTTP 502'],
      ['rph_poll_recovered', 'after 45s'],
    ])
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_table_id: 'table-1', p_surface: 'panel' })
  })
})

describe('the uploaded room', () => {
  let store
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v) },
      removeItem: (k) => { delete store[k] },
    })
  })

  it('is stored under lorcana_stream_room and forgotten with null', () => {
    expect(readUploadedRoom()).toBeNull()
    const room = { event: 'DLC', decks: [{ player: 'Teagan W', list: '4 Tipo' }] }
    storeUploadedRoom(room)
    expect(JSON.parse(store.lorcana_stream_room)).toEqual(room)
    expect(readUploadedRoom()).toEqual(room)
    storeUploadedRoom(null)
    expect(store).toEqual({})
    expect(readUploadedRoom()).toBeNull()
  })

  it.each(['{bad', 'null', '[]', '"x"', '5'])('reads a stored %s as no room', (text) => {
    store.lorcana_stream_room = text
    expect(readUploadedRoom()).toBeNull()
  })
})
