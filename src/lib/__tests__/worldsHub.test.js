import { describe, it, expect } from 'vitest'
import { deckSummary, withDeckInks, cardUsage, deckField } from '../worldsHub'
import { inkPairMeta } from '../tournamentInks'

const card = (display_name, quantity) => ({ quantity, card: { display_name } })

describe('deckSummary', () => {
  it('reads the inks from the descriptor and the main section cards', () => {
    const deck = {
      id: 'd1',
      name: 'Bling blang blow',
      descriptor: { kind: 'symbols', values: ['sapphire', 'amber'] },
      sections: [
        { section_type: 'main', cards: [card('Mowgli - Man Cub', 2), card('Judy Hopps - Lead Detective', 4)] },
        { section_type: 'other', cards: [card('Ignored', 1)] },
      ],
    }
    expect(deckSummary(deck)).toEqual({
      id: 'd1',
      inks: ['amber', 'sapphire'],
      cards: [{ name: 'Mowgli - Man Cub', count: 2 }, { name: 'Judy Hopps - Lead Detective', count: 4 }],
    })
  })
})

describe('withDeckInks', () => {
  const match = (a, b, winner) => ({
    status: 'COMPLETE',
    winning_player: winner,
    player_match_relationships: [{ player: { id: a }, user_event_status: {} }, { player: { id: b }, user_event_status: {} }],
  })

  it('stamps each player\'s inks so the ink-pair stats read them', () => {
    const inks = new Map([['1', ['amber', 'sapphire']], ['2', ['emerald', 'steel']]])
    const rows = inkPairMeta(withDeckInks([match(1, 2, 1)], inks))
    expect(rows.map((r) => [r.key, r.players, r.wins, r.losses])).toEqual([
      ['amber/sapphire', 1, 1, 0],
      ['emerald/steel', 1, 0, 1],
    ])
  })

  it('leaves a player without a deck unlabelled', () => {
    const [m] = withDeckInks([match(1, 3, 1)], new Map([['1', ['amber', 'ruby']]]))
    expect(m.player_match_relationships[1].user_event_status.deck_descriptor_label).toBeNull()
  })
})

describe('cardUsage and deckField', () => {
  const decks = [
    { inks: ['amber', 'sapphire'], cards: [{ name: 'A', count: 4 }, { name: 'B', count: 2 }] },
    { inks: ['amber', 'sapphire'], cards: [{ name: 'B', count: 3 }] },
    { inks: ['amethyst', 'ruby', 'steel'], cards: [{ name: 'C', count: 1 }] },
  ]

  it('counts decks and copies per card, most-played first', () => {
    expect(cardUsage(decks)).toEqual([
      { name: 'B', decks: 2, copies: 5 },
      { name: 'A', decks: 1, copies: 4 },
      { name: 'C', decks: 1, copies: 1 },
    ])
  })

  it('counts players per ink combination', () => {
    expect(deckField(decks)).toEqual([
      { key: 'amber/sapphire', inks: ['amber', 'sapphire'], players: 2 },
      { key: 'amethyst/ruby/steel', inks: ['amethyst', 'ruby', 'steel'], players: 1 },
    ])
  })
})
