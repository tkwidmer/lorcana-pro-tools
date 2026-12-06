import { describe, it, expect } from 'vitest'
import { dlcActive } from '../dlcHub'

describe('dlcActive', () => {
  const dlc = { start: '2026-11-13', end: '2026-11-15' }
  it('is true from the first day through the last, local time', () => {
    expect(dlcActive(dlc, new Date(2026, 10, 13, 0, 1))).toBe(true)
    expect(dlcActive(dlc, new Date(2026, 10, 15, 23, 59))).toBe(true)
  })
  it('is false the day before and the day after', () => {
    expect(dlcActive(dlc, new Date(2026, 10, 12, 23, 59))).toBe(false)
    expect(dlcActive(dlc, new Date(2026, 10, 16, 0, 1))).toBe(false)
  })
})
