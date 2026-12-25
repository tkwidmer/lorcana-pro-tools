import { describe, it, expect } from 'vitest'
import { COST_BUCKET_LABELS, inkableCounts, costCurve, shareImageInput } from '../decklistInspector'

const entry = (name, count, card) => ({ key: name, name, count, card: { fullName: name, ...card } })

const maui = entry('Maui - Hero to All', 4, { cost: 5, color: 'Ruby', type: 'Character', inkwell: true, images: { full: 'maui.jpg' } })
const bePrepared = entry('Be Prepared', 4, { cost: 7, color: 'Ruby', type: 'Action', inkwell: false })
const pawpsicle = entry('Pawpsicle', 3, { cost: 1, color: 'Sapphire', type: 'Item', inkwell: true })
const duo = entry('Belle & Beast - Certain as the Sun', 2, { cost: 8, color: 'Ruby-Sapphire', colors: ['Sapphire', 'Ruby'], type: 'Character', inkwell: true })

describe('inkableCounts', () => {
  it('counts copies of inkable and uninkable cards', () => {
    expect(inkableCounts([maui, bePrepared, pawpsicle])).toEqual({ inkable: 7, uninkable: 4 })
  })
  it('counts a card with no inkwell field as uninkable', () => {
    expect(inkableCounts([entry('Mystery', 2, { cost: 1 })])).toEqual({ inkable: 0, uninkable: 2 })
  })
  it('is zero for an empty list', () => {
    expect(inkableCounts([])).toEqual({ inkable: 0, uninkable: 0 })
  })
})

describe('costCurve', () => {
  it('has a bucket per label, each with a segment per ink in the deck', () => {
    const { buckets, inks } = costCurve([maui, bePrepared, pawpsicle])
    expect(inks).toEqual(['ruby', 'sapphire'])
    expect(buckets.map(b => b.label)).toEqual(COST_BUCKET_LABELS)
    expect(buckets.map(b => b.total)).toEqual([3, 0, 0, 0, 4, 0, 4, 0, 0])
    expect(buckets[0].segments).toEqual([{ ink: 'ruby', value: 0 }, { ink: 'sapphire', value: 3 }])
    expect(buckets[4].segments).toEqual([{ ink: 'ruby', value: 4 }, { ink: 'sapphire', value: 0 }])
  })
  it('puts cost 0 and a missing cost in the 1 bucket and 9 or more in 9+', () => {
    const { buckets } = costCurve([
      entry('Free', 1, { cost: 0, color: 'Amber' }),
      entry('Costless', 2, { color: 'Amber' }),
      entry('Nine', 1, { cost: 9, color: 'Amber' }),
      entry('Twelve', 1, { cost: 12, color: 'Amber' }),
    ])
    expect(buckets[0].total).toBe(3)
    expect(buckets[8].total).toBe(2)
  })
  it("counts a dual-ink card under its first ink in canonical order", () => {
    const { buckets, inks } = costCurve([duo])
    expect(inks).toEqual(['ruby'])
    expect(buckets[7].segments).toEqual([{ ink: 'ruby', value: 2 }])
  })
  it('counts a card with no recognised ink as steel', () => {
    const { inks, buckets } = costCurve([entry('Colorless', 1, { cost: 2, color: '' })])
    expect(inks).toEqual(['steel'])
    expect(buckets[1].segments).toEqual([{ ink: 'steel', value: 1 }])
  })
  it('orders inks canonically whatever the entry order', () => {
    expect(costCurve([entry('S', 1, { cost: 1, color: 'Steel' }), entry('A', 1, { cost: 1, color: 'Amber' })]).inks).toEqual(['amber', 'steel'])
  })
  it('gives empty buckets and no inks for an empty list', () => {
    const { buckets, inks } = costCurve([])
    expect(inks).toEqual([])
    expect(buckets).toHaveLength(9)
    expect(buckets.every(b => b.total === 0 && b.segments.length === 0)).toBe(true)
  })
})

describe('shareImageInput', () => {
  it('names the deck by its inks and maps each entry', () => {
    expect(shareImageInput([maui, duo], ['ruby', 'sapphire'])).toEqual({
      deckName: 'ruby / sapphire',
      entries: [
        { fullName: 'Maui - Hero to All', name: 'Maui - Hero to All', cost: 5, type: 'Character', color: 'ruby', qty: 4, imageUrl: 'maui.jpg', inkwell: true },
        { fullName: 'Belle & Beast - Certain as the Sun', name: 'Belle & Beast - Certain as the Sun', cost: 8, type: 'Character', color: 'ruby', qty: 2, imageUrl: undefined, inkwell: true },
      ],
    })
  })
  it('keeps the pasted name beside the card data full name', () => {
    const pasted = { key: 'maui hero to all', name: 'maui hero to all', count: 1, card: maui.card }
    const [e] = shareImageInput([pasted], ['ruby']).entries
    expect(e.name).toBe('maui hero to all')
    expect(e.fullName).toBe('Maui - Hero to All')
  })
  it('is an empty deck for no entries', () => {
    expect(shareImageInput([], [])).toEqual({ deckName: '', entries: [] })
  })
})
