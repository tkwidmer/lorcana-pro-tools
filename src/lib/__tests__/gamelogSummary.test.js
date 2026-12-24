import { describe, it, expect } from 'vitest'
import { summarizeGamelog } from '../gamelogSummary'
import { parseGamelog } from '../parseGamelog'
import realGame from '../../../fixtures/gamelogs/019e5363-fdf8-7089-9e2e-87aa4b543bd1.json'

const ev = (type, player, data = {}, turnNumber = 1) => ({ type, player, turnNumber, data })

describe('summarizeGamelog', () => {
  it('is an empty two-player summary for an empty log', () => {
    const empty = { initialHand: [], mulliganSent: [], mulliganKept: [], mulliganDrawn: [], cards: {}, cardList: [] }
    expect(summarizeGamelog([])).toEqual({ p1Name: 'Player 1', p2Name: 'Player 2', winner: null, turnCount: 0, p1: empty, p2: empty })
  })

  it('takes names from GAME_START playerNames, keyed by seat or by player1/player2', () => {
    expect(summarizeGamelog([ev('GAME_START', null, { playerNames: { 1: 'Ann', 2: 'Bo' } })])).toMatchObject({ p1Name: 'Ann', p2Name: 'Bo' })
    expect(summarizeGamelog([ev('GAME_START', null, { playerNames: { player1: 'Ann' } })])).toMatchObject({ p1Name: 'Ann', p2Name: 'Player 2' })
  })

  it('lets a GAME_START players array override playerNames', () => {
    const out = summarizeGamelog([ev('GAME_START', null, { playerNames: { 1: 'Ann', 2: 'Bo' }, players: [{ name: 'Cy' }, {}] })])
    expect(out).toMatchObject({ p1Name: 'Cy', p2Name: 'Bo' })
  })

  it('takes the winner from GAME_END only, not from GAME_CONCEDED', () => {
    expect(summarizeGamelog([ev('GAME_CONCEDED', null, { winner: 2 })]).winner).toBeNull()
    expect(summarizeGamelog([ev('GAME_CONCEDED', null, { winner: 2 }), ev('GAME_END', null, { winner: 2 })]).winner).toBe(2)
    expect(summarizeGamelog([ev('GAME_END', null, { winner: 1 }), ev('GAME_END', null, {})]).winner).toBeNull()
  })

  it('counts the highest turn number, entries without one ignored', () => {
    expect(summarizeGamelog([ev('TURN_START', 1, {}, 4), ev('TURN_START', 2, {}, 7), { type: 'X', player: 1 }]).turnCount).toBe(7)
  })

  it('counts each card by event type, for the seat on the entry', () => {
    const card = { cardName: 'Be Prepared', cardId: '1-128' }
    const out = summarizeGamelog([
      ev('CARD_DRAWN', 1, card), ev('CARD_DRAWN', '1', card), ev('CARD_PLAYED', 1, card), ev('CARD_INKED', 1, card),
      ev('CARD_DISCARDED', 1, card), ev('CARD_DESTROYED', 1, card), ev('CARD_QUEST', 1, card),
      ev('CARD_PLAYED', 2, card), ev('CARD_PLAYED', 3, card),
    ])
    expect(out.p1.cardList).toEqual([{ name: 'Be Prepared', id: '1-128', drawn: 2, played: 1, inked: 1, discarded: 1, destroyed: 1 }])
    expect(out.p2.cardList).toEqual([{ name: 'Be Prepared', id: '1-128', drawn: 0, played: 1, inked: 0, discarded: 0, destroyed: 0 }])
  })

  it('lists opening-hand and mulligan cards without counting them as drawn', () => {
    const hand = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
    const out = summarizeGamelog([
      ev('INITIAL_HAND', 1, { initialHandCards: hand }),
      ev('MULLIGAN', 1, { mulliganedCards: [{ id: 'b', name: 'B' }], drawnCards: [{ id: 'c', name: 'C' }] }),
    ])
    expect(out.p1.initialHand).toEqual(hand)
    expect(out.p1.mulliganSent).toEqual([{ id: 'b', name: 'B' }])
    expect(out.p1.mulliganKept).toEqual([{ id: 'a', name: 'A' }])
    expect(out.p1.mulliganDrawn).toEqual([{ id: 'c', name: 'C' }])
    expect(out.p1.cardList.map(c => [c.name, c.drawn])).toEqual([['A', 0], ['B', 0], ['C', 0]])
  })

  describe('on a real game', () => {
    const out = summarizeGamelog(realGame)
    const full = parseGamelog('x', realGame)

    it('reads the game as /gamelog shows it', () => {
      expect(out).toMatchObject({ p1Name: 'Player 1', p2Name: 'Player 2', winner: 2, turnCount: 19 })
      expect(out.p1.initialHand.map(c => c.name)).toEqual([
        'Elsa - The Fifth Spirit', 'Merlin - Goat', 'Madam Mim - Snake', 'Magic Broom - Illuminary Keeper',
        'Madam Mim - Fox', 'Hercules - Spectral Demigod', 'The Library - A Gift for Belle',
      ])
      expect(out.p1.mulliganSent.map(c => c.name)).toEqual(['Merlin - Goat', 'Elsa - The Fifth Spirit', 'Madam Mim - Fox'])
      expect(out.p1.mulliganDrawn.map(c => c.name)).toEqual([
        'Hercules - Spectral Demigod', "Chernabog's Followers - Creatures of Evil", 'Maui - Hero to All',
      ])
      expect(out.p1.cardList.slice(0, 3)).toEqual([
        { name: 'Friends on the Other Side', id: expect.any(String), drawn: 4, played: 4, inked: 0, discarded: 0, destroyed: 0 },
        { name: 'Madam Mim - Snake', id: expect.any(String), drawn: 3, played: 3, inked: 1, discarded: 0, destroyed: 3 },
        { name: 'Magic Broom - Illuminary Keeper', id: expect.any(String), drawn: 3, played: 4, inked: 0, discarded: 0, destroyed: 4 },
      ])
    })

    it('agrees with parseGamelog on the hands and on every count it keeps', () => {
      for (const seat of ['p1', 'p2']) {
        expect(out[seat].initialHand).toEqual(full[seat].initialHand)
        expect(out[seat].mulliganKept).toEqual(full[seat].mulliganKept)
        for (const card of out[seat].cardList) {
          expect(full[seat].cards[card.name]).toMatchObject(card)
        }
      }
    })
  })
})
