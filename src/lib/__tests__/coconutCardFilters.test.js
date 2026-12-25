import { describe, it, expect } from 'vitest'
import * as lib from '../coconutCardFilters'
import {
  getEffectiveType,
  getCardKeywords,
  compareSetCodes,
  sortByKnownOrder,
  makeStatBuckets,
  matchesStatBuckets,
  compareBySetNumber,
  compareBySetNumberDesc,
  compareByInk,
  compareCards,
  hasActiveFilters,
  cardMatchesFilters,
} from '../coconutCardFilters'

describe('getEffectiveType', () => {
  it('treats an Action with the Song subtype as type Song', () => {
    expect(getEffectiveType({ type: 'Action', subtypes: ['Song'] })).toBe('Song')
  })

  it('returns the raw type otherwise', () => {
    expect(getEffectiveType({ type: 'Character' })).toBe('Character')
  })
})

describe('getCardKeywords', () => {
  it('prefers the keywordAbilities field when present', () => {
    expect(getCardKeywords({ keywordAbilities: ['Rush'] })).toEqual(['Rush'])
  })

  it('falls back to scanning ability names for known keywords', () => {
    const card = { abilities: [{ name: 'Shift 4' }, { name: 'Some Other Ability' }] }
    expect(getCardKeywords(card)).toEqual(['Shift'])
  })

  it('returns an empty array when neither source has data', () => {
    expect(getCardKeywords({})).toEqual([])
  })
})

describe('compareSetCodes', () => {
  it('sorts numeric set codes numerically', () => {
    expect(['10', '2', '1'].sort(compareSetCodes)).toEqual(['1', '2', '10'])
  })

  it('sorts numeric codes before non-numeric codes', () => {
    expect(['Q1', '1'].sort(compareSetCodes)).toEqual(['1', 'Q1'])
  })
})

describe('sortByKnownOrder', () => {
  it('sorts by the given order, unknowns last alphabetically', () => {
    const order = ['Character', 'Action', 'Item']
    expect(sortByKnownOrder(['Item', 'Zzz', 'Action', 'Character'], order))
      .toEqual(['Character', 'Action', 'Item', 'Zzz'])
  })
})

describe('makeStatBuckets / matchesStatBuckets', () => {
  const buckets = makeStatBuckets(1, 3)

  it('builds a catch-all bucket at the cap', () => {
    expect(buckets).toEqual([
      { value: 1, label: '1', isMax: false },
      { value: 2, label: '2', isMax: false },
      { value: 3, label: '3+', isMax: true },
    ])
  })

  it('matches everything when nothing is selected', () => {
    expect(matchesStatBuckets(5, [], buckets)).toBe(true)
  })

  it('does not match a null value when buckets are selected', () => {
    expect(matchesStatBuckets(null, [1], buckets)).toBe(false)
  })

  it('matches an exact non-max bucket', () => {
    expect(matchesStatBuckets(2, [2], buckets)).toBe(true)
    expect(matchesStatBuckets(1, [2], buckets)).toBe(false)
  })

  it('matches anything at or above the max bucket value', () => {
    expect(matchesStatBuckets(3, [3], buckets)).toBe(true)
    expect(matchesStatBuckets(9, [3], buckets)).toBe(true)
    expect(matchesStatBuckets(2, [3], buckets)).toBe(false)
  })
})

describe('compareBySetNumber / compareBySetNumberDesc', () => {
  it('sorts ascending by numeric set code, then card number', () => {
    const cards = [{ setCode: '2', number: 1 }, { setCode: '1', number: 5 }, { setCode: '1', number: 1 }]
    const sorted = [...cards].sort(compareBySetNumber)
    expect(sorted).toEqual([{ setCode: '1', number: 1 }, { setCode: '1', number: 5 }, { setCode: '2', number: 1 }])
  })

  it('sorts descending by set code for the "desc" variant', () => {
    const cards = [{ setCode: '1', number: 1 }, { setCode: '2', number: 1 }]
    const sorted = [...cards].sort(compareBySetNumberDesc)
    expect(sorted[0].setCode).toBe('2')
  })
})

describe('compareByInk', () => {
  it('orders by VALID_INKS rank, then cost', () => {
    const amber = { color: 'amber', cost: 1, setCode: '1', number: 1 }
    const ruby = { color: 'ruby', cost: 1, setCode: '1', number: 1 }
    // VALID_INKS = ['amber','amethyst','emerald','ruby','sapphire','steel']
    expect(compareByInk(amber, ruby)).toBeLessThan(0)
  })
})

describe('compareCards', () => {
  const a = { cost: 2, fullName: 'Alpha', color: 'amber', setCode: '1', number: 1 }
  const b = { cost: 5, fullName: 'Beta', color: 'ruby', setCode: '1', number: 2 }

  it('sorts by cost ascending/descending', () => {
    expect(compareCards(a, b, 'cost-asc')).toBeLessThan(0)
    expect(compareCards(a, b, 'cost-desc')).toBeGreaterThan(0)
  })

  it('sorts by name ascending/descending', () => {
    expect(compareCards(a, b, 'name-asc')).toBeLessThan(0)
    expect(compareCards(a, b, 'name-desc')).toBeGreaterThan(0)
  })

  it('falls back to set-number order for an unknown sortBy', () => {
    expect(compareCards(a, b, 'set-number')).toBe(compareBySetNumber(a, b))
  })
})

describe('hasActiveFilters', () => {
  const EMPTY_FILTERS = {
    query: '', inks: [], types: [], inkable: 'any',
    costBuckets: [], strengthBuckets: [], willpowerBuckets: [], loreBuckets: [],
    sets: [], rarities: [], keywords: [], classifications: [], franchises: [],
  }

  it('is false for the default filter state', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
  })

  it('is true when any array filter has a selection', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, inks: ['ruby'] })).toBe(true)
  })

  it('is true when inkable is set away from "any"', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, inkable: 'yes' })).toBe(true)
  })
})

describe('cardMatchesFilters', () => {
  const EMPTY_FILTERS = {
    query: '', inks: [], types: [], inkable: 'any',
    costBuckets: [], strengthBuckets: [], willpowerBuckets: [], loreBuckets: [],
    sets: [], rarities: [], keywords: [], classifications: [], franchises: [],
  }
  const card = {
    fullName: 'Elsa - Snow Queen', simpleName: 'elsa snow queen', color: 'sapphire',
    type: 'Character', cost: 3, strength: 2, willpower: 4, lore: 1,
    inkwell: true, setCode: '1', rarity: 'Legendary', subtypes: ['Hero', 'Queen'],
    story: 'Frozen', abilities: [], keywordAbilities: ['Evasive'],
  }

  it('matches everything against the empty filter set', () => {
    expect(cardMatchesFilters(card, EMPTY_FILTERS)).toBe(true)
  })

  it('filters out a card whose ink is not selected', () => {
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, inks: ['ruby'] })).toBe(false)
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, inks: ['sapphire'] })).toBe(true)
  })

  it('filters by inkable yes/no', () => {
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, inkable: 'no' })).toBe(false)
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, inkable: 'yes' })).toBe(true)
  })

  it('filters by keyword', () => {
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, keywords: ['Rush'] })).toBe(false)
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, keywords: ['Evasive'] })).toBe(true)
  })

  it('filters by free-text query against simpleName/fullName', () => {
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, query: 'elsa' })).toBe(true)
    expect(cardMatchesFilters(card, { ...EMPTY_FILTERS, query: 'moana' })).toBe(false)
  })
})

describe('deck builder browsing', () => {
  const card = (fullName, over = {}) => ({ fullName, simpleName: fullName.toLowerCase(), color: 'Amber', type: 'Character', cost: 2, setCode: '1', number: 1, inkwell: true, ...over })

  describe('EMPTY_FILTERS / SORT_OPTIONS', () => {
    it('EMPTY_FILTERS is inactive and matches any card', () => {
      expect(lib.hasActiveFilters(lib.EMPTY_FILTERS)).toBe(false)
      expect(lib.cardMatchesFilters(card('Any'), lib.EMPTY_FILTERS)).toBe(true)
      expect(lib.countModalFilters(lib.EMPTY_FILTERS)).toBe(0)
    })
    it('every sort option is one compareCards handles, set-number first', () => {
      expect(lib.SORT_OPTIONS.map(o => o.value)).toEqual(['set-number', 'cost-asc', 'cost-desc', 'ink', 'name-asc', 'name-desc'])
    })
  })

  describe('countModalFilters', () => {
    it('counts one per modal group that is set, however many values it holds', () => {
      const filters = { ...lib.EMPTY_FILTERS, inkable: 'no', costBuckets: [1, 2, 3], rarities: ['Rare'], keywords: ['Ward', 'Rush'] }
      expect(lib.countModalFilters(filters)).toBe(4)
    })
    it('ignores the search box and the ink and type chips', () => {
      expect(lib.countModalFilters({ ...lib.EMPTY_FILTERS, query: 'elsa', inks: ['amber'], types: ['Song'] })).toBe(0)
    })
    it('counts all ten groups', () => {
      const all = { ...lib.EMPTY_FILTERS, inkable: 'yes', costBuckets: [1], strengthBuckets: [1], willpowerBuckets: [1], loreBuckets: [1], sets: ['1'], rarities: ['Rare'], keywords: ['Ward'], classifications: ['Hero'], franchises: ['Frozen'] }
      expect(lib.countModalFilters(all)).toBe(10)
    })
  })

  describe('toggleValue', () => {
    it('adds a missing value at the end and removes a present one', () => {
      expect(lib.toggleValue(['a'], 'b')).toEqual(['a', 'b'])
      expect(lib.toggleValue(['a', 'b'], 'a')).toEqual(['b'])
      expect(lib.toggleValue([], 3)).toEqual([3])
    })
    it('returns a new array', () => {
      const list = ['a']
      expect(lib.toggleValue(list, 'b')).not.toBe(list)
      expect(list).toEqual(['a'])
    })
  })

  describe('distinctSorted', () => {
    it('collects distinct truthy values, sorted as strings by default', () => {
      const cards = [{ r: 'Rare' }, { r: 'Common' }, { r: 'Rare' }, { r: '' }, {}]
      expect(lib.distinctSorted(cards, c => c.r)).toEqual(['Common', 'Rare'])
    })
    it('flattens array values and drops empty members', () => {
      const cards = [{ s: ['Hero', 'Princess'] }, { s: ['Hero', ''] }, { s: [] }]
      expect(lib.distinctSorted(cards, c => c.s)).toEqual(['Hero', 'Princess'])
    })
    it('uses the comparator when given', () => {
      const cards = [{ setCode: '10' }, { setCode: 'Q1' }, { setCode: '2' }]
      expect(lib.distinctSorted(cards, c => c.setCode)).toEqual(['10', '2', 'Q1'])
      expect(lib.distinctSorted(cards, c => c.setCode, lib.compareSetCodes)).toEqual(['2', '10', 'Q1'])
    })
  })

  describe('browsableCards', () => {
    const pool = [
      card('Amber One'),
      card('Steel One', { color: 'Steel' }),
      card('Duo In', { color: 'Amber-Steel' }),
      card('Duo Out', { color: 'Amber-Ruby' }),
      card('Quest Promo', { color: '' }),
      { ...card('x'), fullName: undefined },
    ]
    it('keeps cards whose every ink is locked', () => {
      expect(lib.browsableCards(pool, ['amber', 'steel']).map(c => c.fullName)).toEqual(['Amber One', 'Steel One', 'Duo In'])
      expect(lib.browsableCards(pool, ['amber']).map(c => c.fullName)).toEqual(['Amber One'])
    })
    it('drops colorless cards and cards with no full name whatever the inks', () => {
      const names = lib.browsableCards(pool, ['amber', 'steel', 'ruby']).map(c => c.fullName)
      expect(names).not.toContain('Quest Promo')
      expect(names).not.toContain(undefined)
      expect(names).toContain('Duo Out')
    })
  })

  describe('filterOptions', () => {
    it('lists each filter\'s choices in its own order', () => {
      const options = lib.filterOptions([
        card('A', { type: 'Item', setCode: '10', rarity: 'Legendary', story: 'Frozen', subtypes: ['Storyborn', 'Hero'], keywordAbilities: ['Ward'] }),
        card('B', { type: 'Action', subtypes: ['Song'], setCode: '2', rarity: 'Common', story: 'Aladdin' }),
        card('C', { type: 'Character', setCode: 'Q1', rarity: 'Promo', subtypes: ['Hero'], abilities: [{ name: 'Shift 3' }] }),
      ])
      expect(options).toEqual({
        types: ['Character', 'Song', 'Item'],
        sets: ['2', '10', 'Q1'],
        rarities: ['Common', 'Legendary', 'Promo'],
        keywords: ['Shift', 'Ward'],
        classifications: ['Hero', 'Storyborn'],
        franchises: ['Aladdin', 'Frozen'],
      })
    })
    it('is all empty for no cards', () => {
      expect(lib.filterOptions([])).toEqual({ types: [], sets: [], rarities: [], keywords: [], classifications: [], franchises: [] })
    })
  })

  describe('browseResults', () => {
    const pool = [
      card('Zed', { setCode: '1', number: 5, cost: 3 }),
      card('Alpha', { setCode: '2', number: 1, cost: 1, inkwell: false }),
      card('Zed', { setCode: '3', number: 9, cost: 3, rarity: 'Enchanted' }),
      card('Mid', { setCode: '1', number: 2, cost: 5 }),
    ]
    it('lists each full name once, sorted by the chosen order', () => {
      expect(lib.browseResults(pool, lib.EMPTY_FILTERS, 'set-number').map(c => c.fullName)).toEqual(['Mid', 'Zed', 'Alpha'])
      expect(lib.browseResults(pool, lib.EMPTY_FILTERS, 'name-asc').map(c => c.fullName)).toEqual(['Alpha', 'Mid', 'Zed'])
      expect(lib.browseResults(pool, lib.EMPTY_FILTERS, 'cost-desc').map(c => c.fullName)).toEqual(['Mid', 'Zed', 'Alpha'])
    })
    it('keeps the first printing in the pool when both match', () => {
      const zed = lib.browseResults(pool, lib.EMPTY_FILTERS, 'name-asc').find(c => c.fullName === 'Zed')
      expect(zed.setCode).toBe('1')
    })
    it('falls to a later printing when only that one matches the filters', () => {
      const results = lib.browseResults(pool, { ...lib.EMPTY_FILTERS, rarities: ['Enchanted'] }, 'name-asc')
      expect(results).toHaveLength(1)
      expect(results[0].setCode).toBe('3')
    })
    it('applies the filters and treats names case-insensitively', () => {
      expect(lib.browseResults(pool, { ...lib.EMPTY_FILTERS, inkable: 'no' }, 'name-asc').map(c => c.fullName)).toEqual(['Alpha'])
      expect(lib.browseResults([card('Zed'), card('ZED')], lib.EMPTY_FILTERS, 'name-asc')).toHaveLength(1)
      expect(lib.browseResults(pool, { ...lib.EMPTY_FILTERS, query: 'nothing' }, 'name-asc')).toEqual([])
    })
  })
})
