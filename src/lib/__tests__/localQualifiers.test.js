import { describe, it, expect } from 'vitest'
import { normalizeLocalQualifier, milesBetween, filterLocalQualifiers } from '../localQualifiers'

const OAKLAND = { lat: 37.8044, lon: -122.2712 }
const event = (id, state, lat, lon, start) => ({ id, state, lat, lon, start })
const EVENTS = [
  event(1, 'CA', 37.3382, -121.8863, '2027-01-09T20:30:00+00:00'), // San Jose
  event(2, 'MI', 42.3549, -83.387, '2027-01-01T19:00:00+00:00'), // Livonia
  event(3, 'CA', 37.8716, -122.2727, '2027-01-23T19:00:00+00:00'), // Berkeley
]

describe('normalizeLocalQualifier', () => {
  it('keeps the fields the page shows', () => {
    const row = normalizeLocalQualifier({
      id: 1315633, name: 'FPG-Local Qualifier Championship', start_datetime: '2027-01-01T19:00:00+00:00',
      timezone: 'America/Detroit', cost_in_cents: 2000, currency: 'USD', registered_user_count: 44, capacity: 44,
      latitude: 42.354941, longitude: -83.3869792, settings: { event_lifecycle_status: 'REGISTRATION_CLOSED' },
      store: { name: 'Family Pro Gaming', city: 'Livonia', state: 'MI' },
    })
    expect(row).toMatchObject({ id: 1315633, store: 'Family Pro Gaming', city: 'Livonia', state: 'MI', costCents: 2000, registrationOpen: false, lat: 42.354941 })
  })
})

describe('milesBetween', () => {
  it('measures Oakland to San Jose as about 38 miles', () => {
    expect(milesBetween(OAKLAND, { lat: 37.3382, lon: -121.8863 })).toBeCloseTo(38.4, 0)
  })
})

describe('filterLocalQualifiers', () => {
  it('lists everything soonest first with no filter', () => {
    expect(filterLocalQualifiers(EVENTS).map((e) => e.id)).toEqual([2, 1, 3])
  })

  it('filters by state', () => {
    expect(filterLocalQualifiers(EVENTS, { state: 'CA' }).map((e) => e.id)).toEqual([1, 3])
  })

  it('keeps events inside the radius, nearest first, with their distance', () => {
    const rows = filterLocalQualifiers(EVENTS, { origin: OAKLAND, radius: 50 })
    expect(rows.map((e) => e.id)).toEqual([3, 1])
    expect(rows[0].miles).toBeLessThan(6)
  })
})
