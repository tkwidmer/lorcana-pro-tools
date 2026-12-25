import { describe, it, expect } from 'vitest'
import { deckKeyInks, filterPlayers, formatRelativeTime } from '../scoutingLibrary'

describe('deckKeyInks', () => {
  it('splits a deck key into its inks', () => {
    expect(deckKeyInks('amber+steel')).toEqual(['amber', 'steel'])
    expect(deckKeyInks('ruby')).toEqual(['ruby'])
  })

  it('has no inks for an empty key', () => {
    expect(deckKeyInks('')).toEqual([])
  })
})

describe('filterPlayers', () => {
  const players = [
    { name: 'Alice', deckKeys: ['amber+steel', 'ruby+sapphire'] },
    { name: 'Bob', deckKeys: ['ruby+sapphire'] },
    { name: 'alina', deckKeys: [] },
  ]
  const names = (opts) => filterPlayers(players, opts).map(p => p.name)

  it('returns everyone with no filter', () => {
    expect(names()).toEqual(['Alice', 'Bob', 'alina'])
    expect(names({ search: '   ', inks: [] })).toEqual(['Alice', 'Bob', 'alina'])
  })

  it('matches part of a name, any case, ignoring outer spaces', () => {
    expect(names({ search: ' ALI ' })).toEqual(['Alice', 'alina'])
    expect(names({ search: 'ob' })).toEqual(['Bob'])
    expect(names({ search: 'zzz' })).toEqual([])
  })

  it('keeps players who have played every chosen ink', () => {
    expect(names({ inks: ['ruby'] })).toEqual(['Alice', 'Bob'])
    expect(names({ inks: ['steel'] })).toEqual(['Alice'])
    expect(names({ inks: ['emerald'] })).toEqual([])
  })

  it('counts inks across a player\'s decks, not within one deck', () => {
    expect(names({ inks: ['amber', 'ruby'] })).toEqual(['Alice'])
  })

  it('applies name and inks together', () => {
    expect(names({ search: 'ali', inks: ['ruby'] })).toEqual(['Alice'])
  })
})

describe('formatRelativeTime', () => {
  const now = new Date(2026, 11, 20, 12, 0).getTime()
  const ago = (ms) => formatRelativeTime(now - ms, now)
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR

  it('says "just now" under a minute', () => {
    expect(ago(0)).toBe('just now')
    expect(ago(59999)).toBe('just now')
  })

  it('counts minutes, hours and days, rounding down', () => {
    expect(ago(MIN)).toBe('1m ago')
    expect(ago(59 * MIN + 59000)).toBe('59m ago')
    expect(ago(HOUR)).toBe('1h ago')
    expect(ago(23 * HOUR + 59 * MIN)).toBe('23h ago')
    expect(ago(DAY)).toBe('1d ago')
    expect(ago(29 * DAY + 23 * HOUR)).toBe('29d ago')
  })

  it('shows the date from 30 days on', () => {
    expect(ago(30 * DAY)).toBe(new Date(now - 30 * DAY).toLocaleDateString())
  })

  it('says "just now" for a time in the future', () => {
    expect(ago(-5 * MIN)).toBe('just now')
  })
})
