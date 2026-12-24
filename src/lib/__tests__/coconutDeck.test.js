import { describe, it, expect } from 'vitest'
import {
  CURVE_BUCKETS, costBucket, byCostThenName, indexByFullName, cardImageUrl, deckEntry,
  countCards, addCard, setCardQty, groupByType, deckInsights, newDeck,
} from '../coconutDeck'
import { getCoconutCard } from '../coconutCards'

const nick = getCoconutCard('nick-wilde-wily-fox')
const ariel = getCoconutCard('ariel-spectacular-singer')

const nickCard = { fullName: 'Nick Wilde - Wily Fox', name: 'Nick Wilde', version: 'Wily Fox', cost: 4, color: 'Sapphire', type: 'Character' }
const pawpsicle = { fullName: 'Pawpsicle', name: 'Pawpsicle', cost: 1, color: 'Sapphire', type: 'Item' }
const letItGo = { fullName: 'Let It Go', name: 'Let It Go', cost: 5, color: 'Amethyst', type: 'Action', subtypes: ['Song'] }
const stitch = { fullName: 'Stitch - Rock Star', name: 'Stitch', version: 'Rock Star', cost: 6, color: 'Amber', type: 'Character' }

describe('costBucket', () => {
  it('keeps costs 1 to 6 and gathers 7 and up', () => {
    expect([1, 3, 6, 7, 8, 12].map(costBucket)).toEqual([1, 3, 6, 7, 7, 7])
    expect(CURVE_BUCKETS).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
  it('counts a zero or missing cost as 1', () => {
    expect(costBucket(0)).toBe(1)
    expect(costBucket(null)).toBe(1)
    expect(costBucket(undefined)).toBe(1)
  })
})

describe('byCostThenName', () => {
  it('sorts by cost, then by full name', () => {
    const sorted = [stitch, nickCard, { fullName: 'Ariel - On Human Legs', cost: 4 }, pawpsicle].sort(byCostThenName)
    expect(sorted.map(c => c.fullName)).toEqual(['Pawpsicle', 'Ariel - On Human Legs', 'Nick Wilde - Wily Fox', 'Stitch - Rock Star'])
  })
})

describe('indexByFullName', () => {
  it('keys by lowercase full name and keeps the first printing', () => {
    const reprint = { ...stitch, setCode: '9' }
    const index = indexByFullName([stitch, reprint, pawpsicle])
    expect(index.size).toBe(2)
    expect(index.get('stitch - rock star')).toBe(stitch)
    expect(index.get('Stitch - Rock Star')).toBeUndefined()
  })
  it('skips cards with no full name', () => {
    expect(indexByFullName([{ name: 'Nameless' }, { fullName: '' }]).size).toBe(0)
  })
})

describe('cardImageUrl', () => {
  it('prefers full, then large, thumbnail, small, then imageUrl', () => {
    expect(cardImageUrl({ images: { full: 'f', large: 'l', thumbnail: 't', small: 's' }, imageUrl: 'u' })).toBe('f')
    expect(cardImageUrl({ images: { large: 'l', thumbnail: 't' } })).toBe('l')
    expect(cardImageUrl({ images: { thumbnail: 't', small: 's' } })).toBe('t')
    expect(cardImageUrl({ images: { small: 's' }, imageUrl: 'u' })).toBe('s')
    expect(cardImageUrl({ imageUrl: 'u' })).toBe('u')
  })
  it('is null with no card or no image', () => {
    expect(cardImageUrl(undefined)).toBeNull()
    expect(cardImageUrl(null)).toBeNull()
    expect(cardImageUrl({ images: {} })).toBeNull()
  })
})

describe('deckEntry', () => {
  it('copies the fields a deck stores, with the effective type', () => {
    expect(deckEntry(letItGo, 1)).toEqual({
      fullName: 'Let It Go', name: 'Let It Go', version: undefined, cost: 5, color: 'Amethyst', type: 'Song', qty: 1,
    })
    expect(deckEntry({ ...nickCard, rarity: 'Rare', images: {} }, 4)).toEqual({ ...nickCard, qty: 4 })
  })
  it('takes another way to read the type', () => {
    expect(deckEntry(letItGo, 2, c => c.type).type).toBe('Action')
  })
})

describe('countCards', () => {
  it('sums copies', () => {
    expect(countCards([{ qty: 4 }, { qty: 1 }, { qty: 2 }])).toBe(7)
    expect(countCards([])).toBe(0)
  })
})

describe('addCard', () => {
  it('appends a new card at one copy', () => {
    const entries = addCard([], stitch, nick)
    expect(entries).toEqual([deckEntry(stitch, 1)])
  })
  it('refuses a second copy of an ordinary card and returns the same array', () => {
    const entries = [deckEntry(stitch, 1)]
    expect(addCard(entries, stitch, nick)).toBe(entries)
  })
  it('adds copies of the Coconut base card up to 4', () => {
    let entries = [deckEntry(nickCard, 3)]
    entries = addCard(entries, nickCard, nick)
    expect(entries[0].qty).toBe(4)
    expect(addCard(entries, nickCard, nick)).toBe(entries)
  })
  it("adds copies of the Coconut card's extra-copy card up to its limit", () => {
    let entries = []
    for (let i = 0; i < 6; i++) entries = addCard(entries, pawpsicle, nick)
    expect(entries).toEqual([deckEntry(pawpsicle, 4)])
    expect(addCard([deckEntry(pawpsicle, 1)], pawpsicle, ariel)[0].qty).toBe(1)
  })
  it('matches the existing entry whatever the case, and leaves the input alone', () => {
    const entries = [deckEntry(nickCard, 1), deckEntry(stitch, 1)]
    const next = addCard(entries, { ...nickCard, fullName: 'NICK WILDE - WILY FOX' }, nick)
    expect(next.map(e => e.qty)).toEqual([2, 1])
    expect(entries[0].qty).toBe(1)
  })
})

describe('setCardQty', () => {
  const entries = [deckEntry(nickCard, 4), deckEntry(stitch, 1), deckEntry(pawpsicle, 2)]

  it('removes the card at zero or less', () => {
    expect(setCardQty(entries, 'Stitch - Rock Star', 0, nick).map(e => e.fullName)).toEqual(['Nick Wilde - Wily Fox', 'Pawpsicle'])
    expect(setCardQty(entries, 'Pawpsicle', -1, nick)).toHaveLength(2)
  })
  it('sets the copies within the limit', () => {
    expect(setCardQty(entries, 'Nick Wilde - Wily Fox', 2, nick)[0].qty).toBe(2)
    expect(setCardQty(entries, 'Pawpsicle', 3, nick)[2].qty).toBe(3)
  })
  it('clamps to the limit', () => {
    expect(setCardQty(entries, 'Nick Wilde - Wily Fox', 9, nick)[0].qty).toBe(4)
    expect(setCardQty(entries, 'Stitch - Rock Star', 2, nick)[1].qty).toBe(1)
    expect(setCardQty(entries, 'Pawpsicle', 3, ariel)[2].qty).toBe(1)
  })
  it('matches the name exactly and changes nothing for a card not in the deck', () => {
    expect(setCardQty(entries, 'pawpsicle', 3, nick)).toEqual(entries)
    expect(setCardQty(entries, 'Let It Go', 1, nick)).toEqual(entries)
  })
})

describe('groupByType', () => {
  it('groups by stored type, each sorted by cost then name', () => {
    const grouped = groupByType([deckEntry(stitch, 1), deckEntry(letItGo, 1), deckEntry(nickCard, 4), deckEntry(pawpsicle, 2)])
    expect(Object.keys(grouped).sort()).toEqual(['Character', 'Item', 'Song'])
    expect(grouped.Character.map(e => e.fullName)).toEqual(['Nick Wilde - Wily Fox', 'Stitch - Rock Star'])
    expect(grouped.Song).toHaveLength(1)
  })
  it('is empty for an empty deck', () => {
    expect(groupByType([])).toEqual({})
  })
})

describe('deckInsights', () => {
  it('counts copies by ink, by type and by cost bucket', () => {
    const insights = deckInsights([
      deckEntry(nickCard, 4), deckEntry(pawpsicle, 3), deckEntry(letItGo, 1), deckEntry(stitch, 1),
      { fullName: 'Hades - King of Olympus', cost: 8, color: 'Amber', type: 'Character', qty: 1 },
    ])
    expect(insights.inkCounts).toEqual({ sapphire: 7, amethyst: 1, amber: 2 })
    expect(insights.typeCounts).toEqual({ Character: 6, Item: 3, Song: 1 })
    expect(insights.curveAll).toEqual({ 1: 3, 4: 4, 5: 1, 6: 1, 7: 1 })
    expect(insights.curveChar).toEqual({ 4: 4, 6: 1, 7: 1 })
  })
  it("counts a dual-ink card under its first ink in canonical order, and skips a card with no ink", () => {
    const insights = deckInsights([
      { fullName: 'Belle & Beast', cost: 8, color: 'Ruby-Sapphire', type: 'Character', qty: 4 },
      { fullName: 'Colorless', cost: 2, color: '', type: 'Item', qty: 1 },
    ])
    expect(insights.inkCounts).toEqual({ ruby: 4 })
    expect(insights.typeCounts).toEqual({ Character: 4, Item: 1 })
  })
  it('is all empty for an empty deck', () => {
    expect(deckInsights([])).toEqual({ inkCounts: {}, typeCounts: {}, curveAll: {}, curveChar: {} })
  })
})

describe('newDeck', () => {
  const cardsByFullName = indexByFullName([nickCard, pawpsicle])

  it("starts with four copies of the Coconut card's base card, named after it", () => {
    expect(newDeck({ id: 'd1', coconutCard: nick, inks: ['sapphire', 'amber'], cardsByFullName, now: 123 })).toEqual({
      id: 'd1',
      name: 'Nick Wilde – "Wily Fox"',
      coconutCardId: 'nick-wilde-wily-fox',
      inks: ['sapphire', 'amber'],
      cards: [deckEntry(nickCard, 4)],
      createdAt: 123,
    })
  })
  it('starts empty when the card data has no base card', () => {
    const deck = newDeck({ id: 'd2', coconutCard: ariel, inks: ['amber'], cardsByFullName, now: 1 })
    expect(deck.cards).toEqual([])
    expect(deck.coconutCardId).toBe('ariel-spectacular-singer')
  })
})
