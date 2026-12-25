import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { LegalityPanel } from '../LegalityPanel'
import { legalityResults } from '../../../lib/deckInsights'
import { buildCardIndex } from '../../../lib/cardAnalysis'

// Format Legality's copy comes from LorcanaJSON's `sets` and each card's own
// allowedInFormats, never from a set number or date written into the panel.

const set = (number, core) => ({ type: 'expansion', number, name: `Chapter ${number}`, allowedInFormats: { Core: core, Infinity: { allowed: true } } })
const SETS = {
  8: set(8, { allowed: false, allowedUntilDate: '2026-07-17' }),
  9: set(9, { allowed: true }),
  10: set(10, { allowed: true }),
  14: set(14, { allowed: true }),
  15: set(15, { allowed: false }),
  Q1: { type: 'quest', number: 1, allowedInFormats: { Core: { allowed: false }, Infinity: { allowed: false } } },
}
const card = (fullName, setCode) => ({
  fullName, setCode, number: 1,
  allowedInFormats: { Core: { allowed: SETS[setCode].allowedInFormats.Core.allowed }, Infinity: { allowed: true } },
})
const CARDS = [card('Old Hero - Gone', '8'), card('New Hero - Legal', '9'), card('Late Hero - Legal', '14')]
const LIST = [{ name: 'Old Hero - Gone', count: 4 }, { name: 'New Hero - Legal', count: 4 }, { name: 'Late Hero - Legal', count: 4 }]

const html = (sets) => renderToStaticMarkup(
  <MemoryRouter><LegalityPanel results={legalityResults(LIST, buildCardIndex(CARDS), sets)} sets={sets} /></MemoryRouter>,
)

describe('LegalityPanel', () => {
  it('names the sets Core allows today, from the set data', () => {
    const out = html(SETS)
    expect(out).toContain('Sets 9–14 currently legal')
    expect(out).toContain('1 of 3 card names not legal')
    expect(out).toContain('Chapter 14 (Set 14)')
  })

  it('says nothing about a rotation when the set data announces none', () => {
    const out = html(SETS)
    expect(out).not.toMatch(/[Rr]otat/)
    expect(out).not.toContain('⚠')
  })

  it('leaves the Core footnote out until the set data has loaded', () => {
    const out = renderToStaticMarkup(<LegalityPanel results={legalityResults(LIST, new Map(), {})} sets={{}} />)
    expect(out).not.toContain('currently legal')
    expect(out).toContain('3 card names not recognized')
  })

  it('warns about a legal card whose set has a rotation date, with that date', () => {
    const out = html({ ...SETS, 9: set(9, { allowed: true, allowedUntilDate: '2027-08-06' }) })
    expect(out).toContain('1 name rotates out of Core on August 6, 2027')
    expect(out).toContain('title="Rotates out of Core on August 6, 2027"')
  })
})
