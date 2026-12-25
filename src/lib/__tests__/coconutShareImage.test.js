import { describe, it, expect } from 'vitest'
import { gridFit, deckStats, shareImageInput, shareImageFilename } from '../coconutShareImage'
import { getCoconutCard } from '../coconutCards'

describe('gridFit', () => {
  it('picks the column count that gives the biggest cells and fits them', () => {
    const f = gridFit(60, 1300, 590, 8, 1.4)
    expect(f.cols * f.rows).toBeGreaterThanOrEqual(60)
    expect(f.cols * f.cellW + (f.cols - 1) * 8).toBeLessThanOrEqual(1300 + 1e-9)
    expect(f.rows * f.cellH + (f.rows - 1) * 8).toBeLessThanOrEqual(590 + 1e-9)
    for (let cols = 1; cols <= 60; cols++) {
      const rows = Math.ceil(60 / cols)
      expect(Math.min((1300 - 8 * (cols - 1)) / cols, (590 - 8 * (rows - 1)) / rows / 1.4)).toBeLessThanOrEqual(f.cellW + 1e-9)
    }
  })
  it('handles an empty deck', () => {
    expect(gridFit(0, 100, 100, 8, 1.4).cols).toBe(1)
  })
})

describe('deckStats', () => {
  it('totals the deck, pluralises each type present in type order, and adds uninkable copies', () => {
    const { stats, curve } = deckStats([
      { type: 'Item', cost: 1, qty: 3, inkwell: true },
      { type: 'Character', cost: 4, qty: 4, inkwell: true },
      { type: 'Song', cost: 9, qty: 1, inkwell: false },
      { type: 'Character', cost: 0, qty: 1, inkwell: null },
    ])
    expect(stats).toEqual([['Cards', 9], ['Characters', 5], ['Song', 1], ['Items', 3], ['Uninkable', 1]])
    expect(curve).toEqual({ 1: 4, 2: 0, 3: 0, 4: 4, 5: 0, 6: 0, 7: 1 })
  })
  it('is just a zero card count for an empty deck', () => {
    expect(deckStats([]).stats).toEqual([['Cards', 0]])
  })
})

describe('shareImageInput', () => {
  const nick = getCoconutCard('nick-wilde-wily-fox')
  const deck = {
    name: 'Wily Items',
    cards: [
      { fullName: 'Nick Wilde - Wily Fox', name: 'Nick Wilde', cost: 4, color: 'Sapphire', type: 'Character', qty: 4 },
      { fullName: 'Belle & Beast - Certain as the Sun', name: 'Belle & Beast', cost: 8, color: 'Ruby-Sapphire', type: 'Character', qty: 1 },
      { fullName: 'Gone From Data', name: 'Gone', cost: 2, color: '', type: 'Item', qty: 1 },
    ],
  }
  const cardsByFullName = new Map([
    ['nick wilde - wily fox', { images: { full: 'nick.jpg' }, inkwell: true }],
    ['belle & beast - certain as the sun', { images: { thumbnail: 'belle-thumb.jpg' }, inkwell: false }],
  ])

  it('carries the deck name, the Coconut card and one entry per card', () => {
    expect(shareImageInput(deck, nick, cardsByFullName)).toEqual({
      deckName: 'Wily Items',
      coconutName: 'Nick Wilde – "Wily Fox"',
      coconutImageUrl: '/coconut-cards/nick-wilde-wily-fox.jpg',
      entries: [
        { fullName: 'Nick Wilde - Wily Fox', name: 'Nick Wilde', cost: 4, type: 'Character', color: 'sapphire', qty: 4, imageUrl: 'nick.jpg', inkwell: true },
        { fullName: 'Belle & Beast - Certain as the Sun', name: 'Belle & Beast', cost: 8, type: 'Character', color: 'ruby', qty: 1, imageUrl: 'belle-thumb.jpg', inkwell: false },
        { fullName: 'Gone From Data', name: 'Gone', cost: 2, type: 'Item', color: null, qty: 1, imageUrl: null, inkwell: null },
      ],
    })
  })
})

describe('shareImageFilename', () => {
  it('lowercases the deck name and hyphenates runs of whitespace', () => {
    expect(shareImageFilename('Wily  Items Deck')).toBe('wily-items-deck-coconut-deck.jpg')
    expect(shareImageFilename('Nick Wilde – "Wily Fox"')).toBe('nick-wilde-–-"wily-fox"-coconut-deck.jpg')
  })
})
