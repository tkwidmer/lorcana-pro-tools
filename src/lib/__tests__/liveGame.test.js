import { describe, it, expect } from 'vitest'
import { buildCardLookup, mergeLogs, buildObservedDeck, parseLiveGame } from '../liveGame'

const card = (setCode, number, name, extra = {}) => ({
  setCode, number, name, fullName: `${name} - Version`, color: 'Ruby', allowedInFormats: { Core: { allowed: true } }, ...extra,
})

describe('buildCardLookup', () => {
  it('indexes by setCode-number and by name and full name, cut down to color and names', () => {
    const { byId, byName } = buildCardLookup([card('1', 5, 'Ariel')])
    const summary = { color: 'Ruby', name: 'Ariel', fullName: 'Ariel - Version' }
    expect(byId).toEqual({ '1-5': summary })
    expect(byName).toEqual({ Ariel: summary, 'Ariel - Version': summary })
  })

  it('leaves a card without a set or number out of byId but keeps its names', () => {
    const { byId, byName } = buildCardLookup([card(null, 5, 'Ariel'), card('1', undefined, 'Belle')])
    expect(byId).toEqual({})
    expect(Object.keys(byName).sort()).toEqual(['Ariel', 'Ariel - Version', 'Belle', 'Belle - Version'])
  })

  it('prefers the non-promo printing of a shared setCode-number', () => {
    const promo = card('1', 5, 'Promo', { promoGrouping: 'P1' })
    const regular = card('1', 5, 'Regular', { allowedInFormats: {} })
    expect(buildCardLookup([promo, regular]).byId['1-5'].name).toBe('Regular')
    expect(buildCardLookup([regular, promo]).byId['1-5'].name).toBe('Regular')
    expect(buildCardLookup([card('1', 5, 'Sourced', { promoSourceCategory: 'x' }), regular]).byId['1-5'].name).toBe('Regular')
  })

  it('then prefers Core over Infinity over neither', () => {
    const core = card('1', 5, 'Core')
    const infinity = card('1', 5, 'Infinity', { allowedInFormats: { Infinity: { allowed: true } } })
    const neither = card('1', 5, 'Neither', { allowedInFormats: {} })
    expect(buildCardLookup([neither, infinity, core]).byId['1-5'].name).toBe('Core')
    expect(buildCardLookup([neither, infinity]).byId['1-5'].name).toBe('Infinity')
  })

  it('keeps the first of two equal printings', () => {
    expect(buildCardLookup([card('1', 5, 'First'), card('1', 5, 'Second')]).byId['1-5'].name).toBe('First')
  })

  it('lets the last card of a name win byName', () => {
    const { byName } = buildCardLookup([card('1', 5, 'Ariel', { color: 'Ruby' }), card('2', 9, 'Ariel', { color: 'Amber' })])
    expect(byName.Ariel.color).toBe('Amber')
  })
})

describe('mergeLogs', () => {
  const l = (...ns) => ns.map(n => ({ type: 'E', n }))

  it('returns the other side when one is empty', () => {
    expect(mergeLogs([], l(1, 2))).toEqual(l(1, 2))
    expect(mergeLogs(l(1, 2), [])).toEqual(l(1, 2))
  })

  it('appends only what follows the overlap with the accumulated tail', () => {
    expect(mergeLogs(l(1, 2, 3, 4), l(3, 4, 5, 6))).toEqual(l(1, 2, 3, 4, 5, 6))
  })

  it('adds nothing when the new window is already the tail', () => {
    expect(mergeLogs(l(1, 2, 3), l(2, 3))).toEqual(l(1, 2, 3))
    expect(mergeLogs(l(1, 2, 3), l(1, 2, 3))).toEqual(l(1, 2, 3))
  })

  it('concatenates when nothing overlaps', () => {
    expect(mergeLogs(l(1, 2), l(5, 6))).toEqual(l(1, 2, 5, 6))
  })

  it('takes the longest overlap when entries repeat', () => {
    expect(mergeLogs(l(1, 7, 7), l(7, 7, 8))).toEqual(l(1, 7, 7, 8))
  })
})

const ref = (id, name, fullName) => ({ id, name, ...(fullName ? { fullName } : {}) })
const log = (type, player, ...cardRefs) => ({ type, player, cardRefs })
const lookup = {
  byId: { '1-1': { name: 'Ariel', fullName: 'Ariel - On Human Legs', color: 'Amber' } },
  byName: {
    Ariel: { color: 'Amber' }, 'Ariel - On Human Legs': { color: 'Amber' },
    Maui: { color: 'Ruby' },
  },
}

describe('buildObservedDeck', () => {
  it('is empty for no logs and no field', () => {
    expect(buildObservedDeck([], [], 1)).toEqual({ cards: [], colors: [] })
  })

  it('counts plays, inks and discards per card for one player, seat as number or string', () => {
    const logs = [
      log('CARD_PLAYED', 1, ref('2-2', 'Maui')), log('CARD_PLAYED', '1', ref('2-2', 'Maui')),
      log('CARD_INKED', 1, ref('2-2', 'Maui')), log('CARD_DISCARDED', 1, ref('2-2', 'Maui')),
      log('CARD_PLAYED', 2, ref('2-2', 'Maui')),
    ]
    expect(buildObservedDeck(logs, [], 1).cards).toEqual([{ definitionId: '2-2', name: 'Maui', plays: 2, inked: 1, discarded: 1 }])
    expect(buildObservedDeck(logs, [], 2).cards).toEqual([{ definitionId: '2-2', name: 'Maui', plays: 1, inked: 0, discarded: 0 }])
  })

  it('reports at least one play for any card seen, even one only inked or drawn', () => {
    const logs = [log('CARD_INKED', 1, ref('2-2', 'Maui')), log('CARD_DRAWN', 1, ref('3-3', 'Olaf'))]
    expect(buildObservedDeck(logs, [], 1).cards).toEqual([
      { definitionId: '2-2', name: 'Maui', plays: 1, inked: 1, discarded: 0 },
      { definitionId: '3-3', name: 'Olaf', plays: 1, inked: 0, discarded: 0 },
    ])
  })

  it('ignores other event types and refs without an id or a name', () => {
    const logs = [log('CARD_QUEST', 1, ref('2-2', 'Maui')), log('CARD_PLAYED', 1, { id: '4-4' }, { name: 'Nameless' }), { type: 'CARD_PLAYED', player: 1 }]
    expect(buildObservedDeck(logs, [], 1).cards).toEqual([])
  })

  it('names a card by the ref full name, then the lookup by id, then the ref name', () => {
    const logs = [log('CARD_PLAYED', 1, ref('1-1', 'Ariel')), log('CARD_PLAYED', 1, ref('2-2', 'Maui', 'Maui - Hero to All')), log('CARD_PLAYED', 1, ref('3-3', 'Olaf'))]
    expect(buildObservedDeck(logs, [], 1, lookup).cards.map(c => c.name)).toEqual(['Ariel - On Human Legs', 'Maui - Hero to All', 'Olaf'])
  })

  it('adds field cards the log never showed, and skips one without a definition id', () => {
    const field = [{ definitionId: '2-2', name: 'Maui', fullName: 'Maui - Hero to All' }, { definitionId: '9-9' }, { name: 'Ghost' }]
    expect(buildObservedDeck([], field, 1).cards).toEqual([
      { definitionId: '9-9', name: '9-9', plays: 1, inked: 0, discarded: 0 },
      { definitionId: '2-2', name: 'Maui - Hero to All', plays: 1, inked: 0, discarded: 0 },
    ])
  })

  it('does not double a field card the log already counted', () => {
    const out = buildObservedDeck([log('CARD_PLAYED', 1, ref('2-2', 'Maui')), log('CARD_PLAYED', 1, ref('2-2', 'Maui'))], [{ definitionId: '2-2', name: 'Maui' }], 1)
    expect(out.cards).toEqual([{ definitionId: '2-2', name: 'Maui', plays: 2, inked: 0, discarded: 0 }])
  })

  it('collects the inks of the cards seen, sorted, from the log and the field', () => {
    const logs = [log('CARD_PLAYED', 1, ref('2-2', 'Maui')), log('CARD_PLAYED', 2, ref('1-1', 'Ariel'))]
    expect(buildObservedDeck(logs, [], 1, lookup).colors).toEqual(['ruby'])
    expect(buildObservedDeck(logs, [{ definitionId: '1-1', name: 'Ariel' }], 1, lookup).colors).toEqual(['amber', 'ruby'])
    expect(buildObservedDeck(logs, [], 1).colors).toEqual([])
  })
})

describe('parseLiveGame', () => {
  const game = {
    playerNames: { player1: 'Alice', player2: 'Bob' }, turnNumber: 3, currentPlayer: 1, status: 'active',
    player1: { lore: 4, handCount: 5, deckCount: 40, inkCount: 3, inkUsed: 1, field: [{ definitionId: '2-2', exerted: true }, { definitionId: '1-1' }] },
    player2: { lore: 7, handCount: 6, deckCount: 41, field: [{ definitionId: '8-8', name: 'Given' }, { definitionId: '9-9' }] },
    logs: [
      log('CARD_INKED', 1, ref('5-5', 'Elsa')),
      log('CARD_PLAYED', 1, ref('2-2', 'Maui', 'Maui - Hero to All')),
      log('CARD_INKED', '2', ref('6-6', 'Stitch')),
      log('CARD_INKED', 2, ref('7-7', 'Goofy')),
    ],
  }

  it('gives every field a default for an empty payload', () => {
    expect(parseLiveGame({})).toEqual({
      p1Name: 'Player 1', p2Name: 'Player 2', p1Lore: null, p2Lore: null, currentTurn: null, activePlayer: null,
      phase: null, status: null, winner: null, p1Field: [], p2Field: [], p1Hand: null, p2Hand: null,
      p1Deck: null, p2Deck: null, p1InkPool: null, p2InkPool: null, p1InkUsed: null, p2InkUsed: null,
      p1InkedCount: 0, p2InkedCount: 0, p1ObservedDeck: [], p2ObservedDeck: [], p1InkColors: [], p2InkColors: [],
      log: [], raw: {},
    })
  })

  it('reads the game from a { game } wrapper or bare, keeping the payload as raw', () => {
    const wrapped = { game, extra: 1 }
    expect(parseLiveGame(wrapped).p1Name).toBe('Alice')
    expect(parseLiveGame(wrapped).raw).toBe(wrapped)
    expect(parseLiveGame(game).raw).toBe(game)
    expect(parseLiveGame(game).log).toBe(game.logs)
  })

  it('reads the scalar state of both players', () => {
    expect(parseLiveGame(game)).toMatchObject({
      p1Name: 'Alice', p2Name: 'Bob', p1Lore: 4, p2Lore: 7, currentTurn: 3, activePlayer: 1, status: 'active', winner: null,
      p1Hand: 5, p2Hand: 6, p1Deck: 40, p2Deck: 41, p1InkUsed: 1, p2InkUsed: null, p1InkedCount: 1, p2InkedCount: 2,
    })
  })

  it('takes names keyed by seat, and the active player from the timer view', () => {
    const out = parseLiveGame({ playerNames: { 1: 'Cara', 2: 'Dan' }, timerView: { activePlayer: 2 }, winner: 2 })
    expect(out).toMatchObject({ p1Name: 'Cara', p2Name: 'Dan', activePlayer: 2, winner: 2 })
  })

  it('uses the reported ink pool, else the inks counted from the log, else null', () => {
    expect(parseLiveGame(game)).toMatchObject({ p1InkPool: 3, p2InkPool: 2 })
    expect(parseLiveGame({ player1: { inkAvailable: 0 }, player2: { ink: 4, inkSpent: 2 } })).toMatchObject({ p1InkPool: 0, p2InkPool: 4, p2InkUsed: 2 })
    expect(parseLiveGame({ player1: {} }).p1InkPool).toBeNull()
  })

  it('names field cards from the log refs, then the card lookup, then the card, then its id', () => {
    const out = parseLiveGame(game, lookup)
    expect(out.p1Field).toEqual([
      { definitionId: '2-2', exerted: true, name: 'Maui', fullName: 'Maui - Hero to All' },
      { definitionId: '1-1', name: 'Ariel', fullName: 'Ariel - On Human Legs' },
    ])
    expect(out.p2Field).toEqual([
      { definitionId: '8-8', name: 'Given', fullName: 'Given' },
      { definitionId: '9-9', name: '9-9', fullName: '9-9' },
    ])
  })

  it('builds each player\'s observed deck and inks from the log and the named field', () => {
    const out = parseLiveGame(game, lookup)
    expect(out.p1ObservedDeck.map(c => c.name)).toEqual(['Ariel - On Human Legs', 'Elsa', 'Maui - Hero to All'])
    expect(out.p2ObservedDeck.map(c => c.name)).toEqual(['9-9', 'Given', 'Goofy', 'Stitch'])
    expect(out.p1InkColors).toEqual(['amber', 'ruby'])
    expect(out.p2InkColors).toEqual([])
  })
})
