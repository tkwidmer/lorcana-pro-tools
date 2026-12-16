import { describe, it, expect } from 'vitest'
import { dlcStatus } from '../dlcHub'

describe('dlcStatus', () => {
  const dlc = { start: '2026-11-13', end: '2026-11-15' }
  it('is live from the first day through the last, local time', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 13, 0, 1))).toBe('live')
    expect(dlcStatus(dlc, new Date(2026, 10, 15, 23, 59))).toBe('live')
  })
  it('is upcoming before the first day', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 12, 23, 59))).toBe('upcoming')
  })
  it('is finished for a week after the last day, then over', () => {
    expect(dlcStatus(dlc, new Date(2026, 10, 16, 0, 1))).toBe('finished')
    expect(dlcStatus(dlc, new Date(2026, 10, 22, 23, 59))).toBe('finished')
    expect(dlcStatus(dlc, new Date(2026, 10, 23, 0, 1))).toBe('over')
  })
})
