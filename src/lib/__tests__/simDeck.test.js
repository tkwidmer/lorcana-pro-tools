import { describe, it, expect } from 'vitest'
import { hashSeed, mulberry32, shuffle, shuffleDeck, drawPool, rejoinPool } from '../simDeck'

describe('hashSeed', () => {
  it('is stable, unsigned, and sensitive to order and to typed-array contents', () => {
    expect(hashSeed([60, 0])).toBe(hashSeed([60, 0]))
    expect(hashSeed([60, 0])).toBeGreaterThanOrEqual(0)
    expect(hashSeed([60, 1])).not.toBe(hashSeed([1, 60]))
    expect(hashSeed([Uint8Array.of(1, 2, 3)])).not.toBe(hashSeed([Uint8Array.of(1, 2, 4)]))
    expect(hashSeed([Uint8Array.of(1, 2, 3)])).toBe(hashSeed([Int16Array.of(1, 2, 3)]))
  })
})

describe('mulberry32', () => {
  it('replays the same sequence in [0, 1) for the same seed', () => {
    const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43)
    const seqA = Array.from({ length: 50 }, a)
    expect(Array.from({ length: 50 }, b)).toEqual(seqA)
    expect(Array.from({ length: 50 }, c)).not.toEqual(seqA)
    for (const v of seqA) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1) }
  })
})

describe('shuffle / shuffleDeck', () => {
  it('permutes only the first n entries', () => {
    const arr = Int32Array.from({ length: 20 }, (_, i) => i)
    shuffle(arr, 10, mulberry32(7))
    expect([...arr.slice(0, 10)].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect([...arr.slice(0, 10)]).not.toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect([...arr.slice(10)]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
  })

  it('shuffleDeck starts from identity, so the same rng state gives the same deal whatever was there', () => {
    const a = new Int32Array(60), b = new Int32Array(60).fill(5)
    shuffleDeck(a, 60, mulberry32(1))
    shuffleDeck(b, 60, mulberry32(1))
    expect(a).toEqual(b)
    expect([...a].sort((x, y) => x - y)).toEqual(Array.from({ length: 60 }, (_, i) => i))
  })
})

describe('drawPool / rejoinPool', () => {
  const order = Int32Array.from({ length: 12 }, (_, i) => i)

  it('the pool is the cards behind the opening seven', () => {
    const pool = new Int32Array(12)
    expect(drawPool(pool, order, 12, mulberry32(3))).toBe(5)
    expect([...pool.slice(0, 5)].sort((x, y) => x - y)).toEqual([7, 8, 9, 10, 11])
  })

  it('sent-back cards replace the drawn replacements and the pool keeps its size', () => {
    const pool = new Int32Array(12)
    const size = drawPool(pool, order, 12, mulberry32(3))
    const replacements = [...pool.slice(0, 2)]
    rejoinPool(pool, size, 2, Int32Array.of(0, 1, 2), mulberry32(4))
    const after = [...pool.slice(0, size)].sort((x, y) => x - y)
    expect(after).toEqual([0, 1, ...[7, 8, 9, 10, 11].filter(c => !replacements.includes(c))].sort((x, y) => x - y))
  })

  it('sending nothing back leaves the same cards in the pool', () => {
    const pool = new Int32Array(12)
    const size = drawPool(pool, order, 12, mulberry32(3))
    rejoinPool(pool, size, 0, new Int32Array(7), mulberry32(4))
    expect([...pool.slice(0, size)].sort((x, y) => x - y)).toEqual([7, 8, 9, 10, 11])
  })
})
