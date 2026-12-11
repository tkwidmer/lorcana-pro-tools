import { describe, it, expect } from 'vitest'
import { postalOrigin } from '../postal'

describe('postalOrigin', () => {
  it('reads the first place', () => {
    const data = { postalCodes: [{ postalCode: '47122', placeName: 'Forlì', adminName1: 'Emilia-Romagna', adminCode1: '05', countryCode: 'IT', lat: 44.2218, lng: 12.0414 }] }
    expect(postalOrigin(data)).toEqual({ lat: 44.2218, lon: 12.0414, label: 'Forlì, Emilia-Romagna' })
  })

  it('is null for an unknown code', () => {
    expect(postalOrigin({ postalCodes: [] })).toBeNull()
  })

  it("throws GeoNames' own error", () => {
    expect(() => postalOrigin({ status: { message: 'user does not exist.', value: 10 } })).toThrow('user does not exist')
  })
})
