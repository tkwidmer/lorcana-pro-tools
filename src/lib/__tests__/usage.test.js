import { describe, it, expect, vi, beforeEach } from 'vitest'
import { track } from '@vercel/analytics'
import { scrubEvent, tierLabel, setUsageTier, trackUsage } from '../usage'

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))

const ROUTES = [
  { path: '/' },
  { path: '/cards' },
  { path: '/players/:name' },
  { path: '/results/players/:playerId' },
  { path: '/gamelog' },
  { path: '/stream-overlay' },
  { path: '/stream-overlay/view' },
  { path: '/stream-overlay/control' },
  { path: '/stream-overlay/notes' },
  { path: '/decklist-inspector/overlay' },
]
const url = path => `https://www.inkbornforge.com${path}`
const scrub = path => scrubEvent({ type: 'pageview', url: url(path) }, ROUTES)

describe('scrubEvent', () => {
  it('keeps a static route', () => expect(scrub('/cards').url).toBe(url('/cards')))
  it('sends a dynamic route as its pattern', () => expect(scrub('/players/Some%20Name').url).toBe(url('/players/:name')))
  it('hides ids', () => expect(scrub('/results/players/8770').url).toBe(url('/results/players/:playerId')))
  it('drops the query string', () => expect(scrub('/gamelog?id=abc').url).toBe(url('/gamelog')))
  it('drops the hash', () => expect(scrub('/cards#top').url).toBe(url('/cards')))
  it('matches a trailing slash', () => expect(scrub('/cards/').url).toBe(url('/cards')))
  it('sends an unknown path as /404', () => expect(scrub('/nope/secret').url).toBe(url('/404')))
  it('keeps the other event fields', () => expect(scrub('/cards').type).toBe('pageview'))
  it('drops the OBS views', () => {
    expect(scrub('/stream-overlay/view')).toBeNull()
    expect(scrub('/stream-overlay/control')).toBeNull()
    expect(scrub('/stream-overlay/notes')).toBeNull()
    expect(scrub('/decklist-inspector/overlay')).toBeNull()
  })
  it('keeps the Stream Overlay panel itself', () => expect(scrub('/stream-overlay').url).toBe(url('/stream-overlay')))
})

describe('tierLabel', () => {
  it('is anon with no user', () => expect(tierLabel(null, null)).toBe('anon'))
  it('is signed-in with a user and no tier', () => expect(tierLabel({ id: 'u' }, null)).toBe('signed-in'))
  it('is supporter for supporter and admin', () => {
    expect(tierLabel({ id: 'u' }, 'supporter')).toBe('supporter')
    expect(tierLabel({ id: 'u' }, 'admin')).toBe('supporter')
  })
})

describe('trackUsage', () => {
  beforeEach(() => track.mockClear())
  it('adds the current tier', () => {
    setUsageTier('supporter')
    trackUsage('tool_used', { tool: '/proxy', action: 'print' })
    expect(track).toHaveBeenCalledWith('tool_used', { tool: '/proxy', action: 'print', tier: 'supporter' })
  })
  it('sends tier alone when there is no data', () => {
    setUsageTier('anon')
    trackUsage('sign_in')
    expect(track).toHaveBeenCalledWith('sign_in', { tier: 'anon' })
  })
})
