import { describe, it, expect } from 'vitest'
import { toSeat, cardRefsOf, mulliganHands, toCardList } from '../gamelogEntries'

describe('toSeat', () => {
  it('reads a seat as a number or a string', () => {
    expect([1, '1', 2, '2'].map(toSeat)).toEqual([1, 1, 2, 2])
  })

  it('is null for anything that is not seat 1 or 2', () => {
    expect([0, 3, '3', null, undefined, '', 'player1'].map(toSeat)).toEqual(Array(7).fill(null))
  })
})

describe('cardRefsOf', () => {
  it('reads a single-card event', () => {
    expect(cardRefsOf({ cardName: 'Be Prepared', cardId: '1-128' })).toEqual([{ name: 'Be Prepared', id: '1-128' }])
  })

  it('reads every card array, in a fixed order, after the single card', () => {
    const d = {
      cardName: 'A', cardId: 'a',
      returnedCards: [{ id: 'f', name: 'F' }],
      initialHandCards: [{ id: 'b', name: 'B' }],
      drawnCards: [{ id: 'd', name: 'D' }],
      mulliganedCards: [{ id: 'c', name: 'C' }],
      keptCards: [{ id: 'e2', name: 'E2' }],
      cards: [{ id: 'e', name: 'E' }],
    }
    expect(cardRefsOf(d).map(c => c.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'E2', 'F'])
  })

  it('skips unnamed cards, null entries and fields that are not arrays', () => {
    expect(cardRefsOf({ cards: [{ id: 'x' }, null, { id: 'y', name: 'Y' }], drawnCards: 3 })).toEqual([{ name: 'Y', id: 'y' }])
  })

  it('is empty for an event with no cards (the opponent in a filtered log)', () => {
    expect(cardRefsOf({})).toEqual([])
    expect(cardRefsOf({ cardId: '1-1' })).toEqual([])
  })
})

describe('mulliganHands', () => {
  const hand = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]

  it('splits the opening hand into sent and kept, and lists the replacements', () => {
    const d = { mulliganedCards: [{ id: 'b', name: 'B' }], drawnCards: [{ id: 'z', name: 'Z' }] }
    expect(mulliganHands(hand, d)).toEqual({
      mulliganSent: [{ id: 'b', name: 'B' }],
      mulliganKept: [{ id: 'a', name: 'A' }, { id: 'c', name: 'C' }],
      mulliganDrawn: [{ id: 'z', name: 'Z' }],
    })
  })

  it('sends back every copy of a card id in hand', () => {
    const twins = [{ id: 'a', name: 'A' }, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
    expect(mulliganHands(twins, { mulliganedCards: [{ id: 'a', name: 'A' }] }).mulliganKept).toEqual([{ id: 'b', name: 'B' }])
  })

  it('keeps the whole hand when the data is empty', () => {
    expect(mulliganHands(hand, {})).toEqual({ mulliganSent: [], mulliganKept: hand, mulliganDrawn: [] })
  })

  it('drops unnamed cards from sent and drawn', () => {
    const out = mulliganHands(hand, { mulliganedCards: [{ id: 'a' }], drawnCards: [null, { id: 'z', name: 'Z' }] })
    expect(out.mulliganSent).toEqual([])
    expect(out.mulliganKept).toEqual(hand)
    expect(out.mulliganDrawn).toEqual([{ id: 'z', name: 'Z' }])
  })
})

describe('toCardList', () => {
  const card = (name, drawn, played, inked) => ({ name, drawn, played, inked })

  it('sorts by drawn + played + inked, then by name', () => {
    const list = toCardList({
      Zed: card('Zed', 1, 1, 0),
      Abe: card('Abe', 0, 1, 1),
      Top: card('Top', 3, 0, 0),
      Low: card('Low', 0, 0, 0),
    })
    expect(list.map(c => c.name)).toEqual(['Top', 'Abe', 'Zed', 'Low'])
  })

  it('is empty for no cards', () => {
    expect(toCardList({})).toEqual([])
  })
})
