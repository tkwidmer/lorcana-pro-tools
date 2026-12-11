import { describe, it, expect } from 'vitest'
import { normalizeSetChamp, setChampTemplateIds } from '../setChamps'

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
