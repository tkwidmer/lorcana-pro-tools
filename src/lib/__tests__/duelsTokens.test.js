import { describe, it, expect } from 'vitest'
import { activeToken, maskToken } from '../duelsTokens'

describe('activeToken', () => {
  const tokens = [{ id: 'a', token: 'one' }, { id: 'b', token: 'two' }]

  it('is the token with the active id', () => {
    expect(activeToken(tokens, 'b')).toBe(tokens[1])
  })

  it('falls back to the first token when none is active or the id is unknown', () => {
    expect(activeToken(tokens, null)).toBe(tokens[0])
    expect(activeToken(tokens, 'gone')).toBe(tokens[0])
  })

  it('is null with no tokens', () => {
    expect(activeToken([], 'a')).toBeNull()
  })
})

describe('maskToken', () => {
  it('shows one dot per character', () => {
    expect(maskToken('abcd')).toBe('••••')
    expect(maskToken('')).toBe('')
  })

  it('stops at 40 dots', () => {
    expect(maskToken('x'.repeat(41))).toBe('•'.repeat(40))
    expect(maskToken('x'.repeat(40))).toBe('•'.repeat(40))
  })
})
