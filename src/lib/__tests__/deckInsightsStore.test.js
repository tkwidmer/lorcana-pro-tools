import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  loadSetting, saveSetting, loadDeckText, saveDeckText, nextId,
  encodeShareState, decodeShareState, importShareLink,
} from '../deckInsightsStore'

const STATE = {
  deckText: '4 Tipo - Growing Son\n2 You\'re Welcome — “é”',
  deckSize: 58,
  goingFirst: false,
  maxMulligan: 5,
  additionalDraws: 1,
  groups: [{ id: 2, name: 'Early', cardNames: ['Tipo - Growing Son'], keepInMulligan: true, targetTurn: 3, need: 2 }],
  scrySources: [{ id: 1, name: 'Develop Your Brain', lookAt: 2, keep: 1, cost: 1, mulliganMode: 'keep' }],
}

let store
beforeEach(() => {
  store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('settings', () => {
  it('round-trips JSON values under the drawOdds. prefix', () => {
    saveSetting('groups', STATE.groups)
    saveSetting('goingFirst', false)
    expect(store.get('drawOdds.groups')).toBe(JSON.stringify(STATE.groups))
    expect(loadSetting('groups', [])).toEqual(STATE.groups)
    expect(loadSetting('goingFirst', true)).toBe(false)
  })

  it('falls back when nothing is saved, the value is not JSON, or storage throws', () => {
    expect(loadSetting('deckSize', 60)).toBe(60)
    store.set('drawOdds.deckSize', '{oops')
    expect(loadSetting('deckSize', 60)).toBe(60)
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } })
    expect(loadSetting('deckSize', 60)).toBe(60)
    expect(() => saveSetting('deckSize', 40)).not.toThrow()
  })

  it('falls back when the saved value is not the kind of value the setting holds', () => {
    store.set('drawOdds.groups', '{}')
    expect(loadSetting('groups', [])).toEqual([])
    store.set('drawOdds.deckSize', '"60"')
    expect(loadSetting('deckSize', 60)).toBe(60)
    store.set('drawOdds.goingFirst', 'null')
    expect(loadSetting('goingFirst', true)).toBe(true)
  })

  it('stores the deck text as typed, not as JSON', () => {
    expect(loadDeckText()).toBe('')
    saveDeckText('4 Tipo')
    expect(store.get('drawOdds.deckText')).toBe('4 Tipo')
    expect(loadDeckText()).toBe('4 Tipo')
  })
})

describe('nextId', () => {
  it('is one past the highest id, starting at 1', () => {
    expect(nextId([])).toBe(1)
    expect(nextId([{ id: 3 }, { id: 7 }, { id: 2 }])).toBe(8)
  })
})

describe('share links', () => {
  it('round-trips the whole state, non-ASCII deck text included', () => {
    const hash = `#d=${encodeShareState(STATE)}`
    expect(hash).toMatch(/^#d=[A-Za-z0-9+/=]+$/)
    expect(decodeShareState(hash)).toEqual(STATE)
  })

  it('fills in defaults for anything a link leaves out', () => {
    const hash = `#d=${btoa(encodeURIComponent(JSON.stringify({ v: 1 })))}`
    expect(decodeShareState(hash)).toEqual({
      deckText: '', deckSize: 60, goingFirst: true, maxMulligan: 7, additionalDraws: 0, groups: [], scrySources: [],
    })
  })

  it('ignores other hashes, other versions and garbage', () => {
    expect(decodeShareState('')).toBeNull()
    expect(decodeShareState('#section')).toBeNull()
    expect(decodeShareState('#d=not base64!')).toBeNull()
    expect(decodeShareState(`#d=${btoa(encodeURIComponent(JSON.stringify({ v: 2, d: 'x' })))}`)).toBeNull()
    expect(decodeShareState(`#d=${btoa('null')}`)).toBeNull()
  })

  it('importShareLink writes the shared state to storage and clears the hash', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', { location: { hash: `#d=${encodeShareState(STATE)}`, pathname: '/deck-insights' } })
    vi.stubGlobal('history', { replaceState })
    saveSetting('deckSize', 60)
    importShareLink()
    expect(loadDeckText()).toBe(STATE.deckText)
    // The fallbacks the page passes; each names the kind of value its setting holds.
    const fallbacks = { deckSize: 60, goingFirst: true, maxMulligan: 7, additionalDraws: 0, groups: [], scrySources: [] }
    for (const [name, fallback] of Object.entries(fallbacks)) {
      expect(loadSetting(name, fallback)).toEqual(STATE[name])
    }
    expect(replaceState).toHaveBeenCalledWith(null, '', '/deck-insights')
  })

  it('importShareLink leaves storage and the address alone without a share link', () => {
    const replaceState = vi.fn()
    vi.stubGlobal('window', { location: { hash: '', pathname: '/deck-insights' } })
    vi.stubGlobal('history', { replaceState })
    saveSetting('deckSize', 40)
    importShareLink()
    expect(store.size).toBe(1)
    expect(replaceState).not.toHaveBeenCalled()
  })
})
