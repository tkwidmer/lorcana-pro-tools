import { describe, it, expect } from 'vitest'
import { COCONUT_CARDS, coconutDisplayName, coconutCardsByInk, getCoconutCard, coconutCardImageUrl } from '../coconutCards'
import { VALID_INKS } from '../inkColors'

describe('coconutDisplayName', () => {
  it('joins name and quoted version with an en dash', () => {
    expect(coconutDisplayName({ name: 'Nick Wilde', version: 'Wily Fox' })).toBe('Nick Wilde – "Wily Fox"')
  })
  it('is the bare name with no version', () => {
    expect(coconutDisplayName({ name: 'The Vine' })).toBe('The Vine')
    expect(coconutDisplayName({ name: 'The Vine', version: '' })).toBe('The Vine')
  })
})

describe('coconutCardsByInk', () => {
  it('lists a single-ink card once and a duo card under both its inks, in catalog order', () => {
    const a = { id: 'a', inks: ['amber'] }
    const duo = { id: 'duo', inks: ['ruby', 'amber'] }
    const r = { id: 'r', inks: ['ruby'] }
    expect(coconutCardsByInk([a, duo, r])).toEqual({ amber: [a, duo], ruby: [duo, r] })
  })
  it('has no key for an ink without cards', () => {
    expect(coconutCardsByInk([])).toEqual({})
  })
  it('places every catalog card under each of its inks, all of them real inks', () => {
    const byInk = coconutCardsByInk()
    expect(Object.keys(byInk).every(ink => VALID_INKS.includes(ink))).toBe(true)
    const listed = Object.values(byInk).reduce((n, list) => n + list.length, 0)
    expect(listed).toBe(COCONUT_CARDS.reduce((n, c) => n + c.inks.length, 0))
    for (const c of COCONUT_CARDS) for (const ink of c.inks) expect(byInk[ink]).toContain(c)
  })
})

describe('getCoconutCard / coconutCardImageUrl', () => {
  it('finds a card by id, null when unknown', () => {
    expect(getCoconutCard('nick-wilde-wily-fox').baseFullName).toBe('Nick Wilde - Wily Fox')
    expect(getCoconutCard('nope')).toBeNull()
    expect(getCoconutCard(null)).toBeNull()
  })
  it('builds the bundled face path from the id', () => {
    expect(coconutCardImageUrl('nick-wilde-wily-fox')).toBe('/coconut-cards/nick-wilde-wily-fox.jpg')
  })
})
