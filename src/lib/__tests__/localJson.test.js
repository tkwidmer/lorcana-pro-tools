import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readJson, writeJson } from '../localJson'

let store
beforeEach(() => {
  store = {}
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('readJson', () => {
  it('returns the empty value itself when the key is missing', () => {
    const empty = {}
    expect(readJson('k', empty)).toBe(empty)
    expect(readJson('k', [])).toEqual([])
    expect(readJson('k', null)).toBeNull()
    expect(readJson('k', 60)).toBe(60)
  })

  it.each(['{bad', '', 'undefined', "{'a':1}"])('returns the empty value for text that is not JSON: %j', (text) => {
    store.k = text
    expect(readJson('k', {})).toEqual({})
    expect(readJson('k', [])).toEqual([])
    expect(readJson('k', null)).toBeNull()
  })

  it('returns the empty value when storage cannot be read', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') } })
    expect(readJson('k', [1])).toEqual([1])
  })

  it('reads a stored object for an object', () => {
    store.k = '{"a":{"b":[1]}}'
    expect(readJson('k', {})).toEqual({ a: { b: [1] } })
  })

  it.each(['[]', '[1]', '"x"', '5', 'true', 'null'])('reads %s as empty for an object', (text) => {
    store.k = text
    expect(readJson('k', {})).toEqual({})
  })

  it('reads a stored array for an array', () => {
    store.k = '[1,"a",{"b":2}]'
    expect(readJson('k', [])).toEqual([1, 'a', { b: 2 }])
  })

  it.each(['{}', '{"length":1}', '"x"', '5', 'true', 'null'])('reads %s as empty for an array', (text) => {
    store.k = text
    expect(readJson('k', [])).toEqual([])
  })

  it('with null as empty reads a stored object, and anything else as null', () => {
    store.k = '{"id":null}'
    expect(readJson('k', null)).toEqual({ id: null })
    for (const text of ['[]', '[{}]', '"x"', '5', 'false', 'null']) {
      store.k = text
      expect(readJson('k', null)).toBeNull()
    }
  })

  it('reads a number, a boolean and a string only as its own kind', () => {
    store.k = '40'
    expect(readJson('k', 60)).toBe(40)
    expect(readJson('k', true)).toBe(true)
    expect(readJson('k', 'x')).toBe('x')
    store.k = 'false'
    expect(readJson('k', true)).toBe(false)
    expect(readJson('k', 60)).toBe(60)
    store.k = '"40"'
    expect(readJson('k', 60)).toBe(60)
    expect(readJson('k', '')).toBe('40')
    store.k = '0'
    expect(readJson('k', 7)).toBe(0)
  })
})

describe('writeJson', () => {
  it('stores the value as JSON, which readJson reads back', () => {
    writeJson('k', { a: [1, 2] })
    expect(store.k).toBe('{"a":[1,2]}')
    expect(readJson('k', {})).toEqual({ a: [1, 2] })
    writeJson('k', [])
    expect(store.k).toBe('[]')
  })

  it('throws when storage refuses the write', () => {
    vi.stubGlobal('localStorage', { setItem() { throw new Error('quota') } })
    expect(() => writeJson('k', 1)).toThrow('quota')
  })
})
