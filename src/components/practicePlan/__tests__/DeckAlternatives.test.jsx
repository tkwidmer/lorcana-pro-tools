import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { DeckAlternatives } from '../DeckAlternatives'

// The "Better deck for this meta?" card, rendered to markup: a deck is only
// suggested relative to the deck being planned for.

const decks = [
  { key: 'ruby+sapphire', colors: ['ruby', 'sapphire'], expectedWR: 56.4, sampleN: 40 },
  { key: 'amber+steel', colors: ['amber', 'steel'], expectedWR: 51.2, sampleN: 25 },
]
const html = (currentKey) => renderToStaticMarkup(<DeckAlternatives decks={decks} currentKey={currentKey} />)

describe('DeckAlternatives', () => {
  it('says how far the best deck projects above the current one', () => {
    const out = html('amber+steel')
    expect(out).toContain('(current)')
    expect(out).toContain('5.2 pp higher')
  })

  it('suggests nothing when the current deck is the best one', () => {
    expect(html('ruby+sapphire')).not.toContain('pp higher')
  })

  it('renders nothing when no deck is selected', () => {
    expect(html('')).toBe('')
  })

  it('ranks the decks without a suggestion when the current deck has too few games to be ranked', () => {
    const out = html('emerald+ruby')
    expect(out).toContain('ruby/sapphire')
    expect(out).not.toContain('pp higher')
  })
})
