import { describe, it, expect } from 'vitest'
import { normalizeSetChamp, milesBetween, filterSetChamps, setChampTemplateIds, postalLookupCode } from '../setChampionships'

const OAKLAND = { lat: 37.8044, lon: -122.2712 }
const event = (id, state, lat, lon, start, country = 'US') => ({ id, country, state, lat, lon, start })
const EVENTS = [
  event(1, 'CA', 37.3382, -121.8863, '2027-01-09T20:30:00+00:00'), // San Jose
  event(2, 'MI', 42.3549, -83.387, '2027-01-01T19:00:00+00:00'), // Livonia
  event(3, 'CA', 37.8716, -122.2727, '2027-01-23T19:00:00+00:00'), // Berkeley
]

describe('normalizeSetChamp', () => {
  it('keeps the fields the page shows', () => {
    const row = normalizeSetChamp({
      id: 1315633, name: 'FPG-Local Qualifier Championship', start_datetime: '2027-01-01T19:00:00+00:00',
      timezone: 'America/Detroit', cost_in_cents: 2000, currency: 'USD', registered_user_count: 44, capacity: 44,
      latitude: 42.354941, longitude: -83.3869792, settings: { event_lifecycle_status: 'REGISTRATION_CLOSED' },
      store: { name: 'Family Pro Gaming', city: 'Livonia', state: 'MI', country: 'US' },
    }, 'lq')
    expect(row).toMatchObject({ id: 1315633, kind: 'lq', country: 'US', store: 'Family Pro Gaming', city: 'Livonia', state: 'MI', costCents: 2000, registrationOpen: false, lat: 42.354941 })
  })
})

describe('milesBetween', () => {
  it('measures Oakland to San Jose as about 38 miles', () => {
    expect(milesBetween(OAKLAND, { lat: 37.3382, lon: -121.8863 })).toBeCloseTo(38.4, 0)
  })
})

describe('filterSetChamps', () => {
  it('lists everything soonest first with no filter', () => {
    expect(filterSetChamps(EVENTS).map((e) => e.id)).toEqual([2, 1, 3])
  })

  it('filters by country', () => {
    const events = [...EVENTS, event(4, 'IDF', 48.8566, 2.3522, '2027-01-02T13:00:00+00:00', 'FR')]
    expect(filterSetChamps(events, { country: 'FR' }).map((e) => e.id)).toEqual([4])
  })

  it('filters by state', () => {
    expect(filterSetChamps(EVENTS, { state: 'CA' }).map((e) => e.id)).toEqual([1, 3])
  })

  it('keeps events inside the radius, nearest first, with their distance', () => {
    const rows = filterSetChamps(EVENTS, { origin: OAKLAND, radius: 50 })
    expect(rows.map((e) => e.id)).toEqual([3, 1])
    expect(rows[0].miles).toBeLessThan(6)
  })

  it('sorts events inside the radius soonest first when asked', () => {
    const rows = filterSetChamps(EVENTS, { origin: OAKLAND, radius: 50, sort: 'date' })
    expect(rows.map((e) => e.id)).toEqual([1, 3])
    expect(rows[1].miles).toBeLessThan(6)
  })
})

describe('setChampTemplateIds', () => {
  it("reads the ids from Play Hub's Set Championships quick filter", () => {
    const filters = [
      { name: 'Locals this week', filter_config: { eventConfigurationTemplateId: null } },
      { name: 'Drivable Set Championships', filter_config: { eventConfigurationTemplateIds: ['a', 'b'] } },
    ]
    expect(setChampTemplateIds(filters)).toEqual(['a', 'b'])
  })

  it('throws when Play Hub lists none', () => {
    expect(() => setChampTemplateIds([{ name: 'Locals this week', filter_config: {} }])).toThrow()
  })
})

describe('postalLookupCode', () => {
  it('keeps the part of a code the lookup service knows', () => {
    expect(postalLookupCode('US', ' 94612 ')).toBe('94612')
    expect(postalLookupCode('CA', 'M5V 2T6')).toBe('M5V')
    expect(postalLookupCode('GB', 'SW1A 1AA')).toBe('SW1A')
    expect(postalLookupCode('GB', 'M1 1AE')).toBe('M1')
    expect(postalLookupCode('GB', 'SW1A')).toBe('SW1A')
  })
})
