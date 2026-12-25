import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  RANK_BANDS,
  bandRanks,
  bandLabel,
  queueId,
  queueLabel,
  sortWeeks,
  latestWeekStart,
  previousWeek,
  periodFromWeeks,
  weeksLabel,
  parseMatrixFilters,
  parseSynthesisFilters,
  loadFilters,
} from '../metaFilters'

// duels.ink's own shape for a week (meta.availableWeeks).
const week = (startDate, endDate, label) => ({ startDate, endDate, label })
const WEEKS = [
  week('2026-09-06', '2026-09-12', 'Sep 6 - 12, 2026'),
  week('2026-08-23', '2026-08-29', 'Aug 23 - 29, 2026'),
  week('2026-08-30', '2026-09-05', 'Aug 30 - Sep 5, 2026'),
]

describe('rank bands', () => {
  it('offers every player, then each tier above Common, low to high', () => {
    expect(RANK_BANDS).toEqual(['ALL', 'Uncommon', 'Rare', 'Super Rare', 'Epic', 'Legendary', 'Enchanted', 'Iconic'])
  })

  it('filters a band to its tier and every tier above, and ALL to nothing', () => {
    expect(bandRanks('ALL')).toEqual([])
    expect(bandRanks('Enchanted')).toEqual(['Enchanted', 'Iconic'])
    expect(bandRanks('Nonsense')).toEqual([])
  })

  it('labels a band with a plus, and ALL with the page\'s own wording', () => {
    expect(bandLabel('Epic')).toBe('Epic+')
    expect(bandLabel('ALL')).toBe('All Players')
    expect(bandLabel('ALL', 'All Ranks')).toBe('All Ranks')
  })
})

describe('queues', () => {
  it('joins format and match format into the duels.ink queue id', () => {
    expect(queueId('infinity', 'bo3')).toBe('infinity-bo3')
  })

  it('names a queue from its two labels', () => {
    expect(queueLabel('core', 'bo1')).toBe('Core Best of 1')
    expect(queueLabel('sealed', 'bo3')).toBe('undefined Best of 3')
  })
})

describe('weeks', () => {
  it('sorts by start date without touching the input', () => {
    expect(sortWeeks(WEEKS).map(w => w.startDate)).toEqual(['2026-08-23', '2026-08-30', '2026-09-06'])
    expect(WEEKS[0].startDate).toBe('2026-09-06')
  })

  it('finds the latest week start, null with no weeks', () => {
    expect(latestWeekStart(WEEKS)).toBe('2026-09-06')
    expect(latestWeekStart([])).toBeNull()
    expect(latestWeekStart(undefined)).toBeNull()
  })

  it('finds the week before a date, null for the earliest or an unknown one', () => {
    expect(previousWeek(WEEKS, '2026-09-06').startDate).toBe('2026-08-30')
    expect(previousWeek(WEEKS, '2026-08-23')).toBeNull()
    expect(previousWeek(WEEKS, '2026-01-01')).toBeNull()
    expect(previousWeek([], '2026-08-23')).toBeNull()
  })
})

describe('periodFromWeeks', () => {
  it('is all_time, one week, or the sorted weeks', () => {
    expect(periodFromWeeks([])).toBe('all_time')
    expect(periodFromWeeks(['2026-09-06'])).toBe('week:2026-09-06')
    expect(periodFromWeeks(['2026-09-06', '2026-08-23'])).toBe('weeks:2026-08-23,2026-09-06')
  })

  it('leaves the selection in the order it was picked', () => {
    const picked = ['2026-09-06', '2026-08-23']
    periodFromWeeks(picked)
    expect(picked).toEqual(['2026-09-06', '2026-08-23'])
  })
})

describe('weeksLabel', () => {
  it('uses one week\'s own label', () => {
    expect(weeksLabel(['2026-08-30'], WEEKS)).toBe('Aug 30 - Sep 5, 2026')
  })

  it('spans several weeks from the first start to the last end', () => {
    expect(weeksLabel(['2026-09-06', '2026-08-23'], WEEKS)).toBe('2 weeks (Aug 23 – Sep 12, 2026)')
    expect(weeksLabel(['2026-08-30', '2026-08-23', '2026-09-06'], WEEKS)).toBe('3 weeks (Aug 23 – Sep 12, 2026)')
  })

  // The four weeks "Last Month" picked on 2026-12-25, as duels.ink served them.
  it('names the end month when the last week sits inside one month', () => {
    const weeks = [
      week('2026-11-29', '2026-12-05', 'Nov 29 - Dec 5, 2026'),
      week('2026-12-06', '2026-12-12', 'Dec 6 - 12, 2026'),
      week('2026-12-13', '2026-12-19', 'Dec 13 - 19, 2026'),
      week('2026-12-20', '2026-12-26', 'Dec 20 - 26, 2026'),
    ]
    expect(weeksLabel(weeks.map(w => w.startDate), weeks)).toBe('4 weeks (Nov 29 – Dec 26, 2026)')
  })

  it('ends on the last week\'s end when that week crosses a month', () => {
    const weeks = [
      week('2026-11-22', '2026-11-28', 'Nov 22 - 28, 2026'),
      week('2026-11-29', '2026-12-05', 'Nov 29 - Dec 5, 2026'),
    ]
    expect(weeksLabel(weeks.map(w => w.startDate), weeks)).toBe('2 weeks (Nov 22 – Dec 5, 2026)')
  })

  it('gives both years when the range crosses a year', () => {
    const weeks = [
      week('2026-12-20', '2026-12-26', 'Dec 20 - 26, 2026'),
      week('2026-12-27', '2027-01-02', 'Dec 27, 2026 - Jan 2, 2027'),
      week('2027-01-03', '2027-01-09', 'Jan 3 - 9, 2027'),
    ]
    expect(weeksLabel(['2026-12-20', '2027-01-03'], weeks)).toBe('2 weeks (Dec 20, 2026 – Jan 9, 2027)')
    expect(weeksLabel(['2026-12-27', '2027-01-03'], weeks)).toBe('2 weeks (Dec 27, 2026 – Jan 9, 2027)')
  })

  it('ignores weeks duels.ink no longer lists', () => {
    expect(weeksLabel(['2020-01-01'], WEEKS)).toBe('the selected week')
    expect(weeksLabel(['2020-01-01', '2026-08-23'], WEEKS)).toBe('Aug 23 - 29, 2026')
    expect(weeksLabel([], WEEKS)).toBe('the selected week')
  })
})

describe('parseMatrixFilters', () => {
  it('is null when nothing is stored', () => {
    expect(parseMatrixFilters(null)).toBeNull()
    expect(parseMatrixFilters('')).toBeNull()
  })

  it('reads the stored queue, period and band', () => {
    expect(parseMatrixFilters('{"queue":"core-bo3","period":"week:2026-09-06","band":"Epic"}'))
      .toEqual({ queue: 'core-bo3', period: 'week:2026-09-06', band: 'Epic' })
  })

  it('defaults each field that is missing or the wrong type, and a band that is not offered', () => {
    expect(parseMatrixFilters('{"queue":3,"band":"Common"}')).toEqual({ queue: 'core-bo1', period: 'all_time', band: 'ALL' })
    expect(parseMatrixFilters('{}')).toEqual({ queue: 'core-bo1', period: 'all_time', band: 'ALL' })
  })

  it('throws on text that is not JSON', () => {
    expect(() => parseMatrixFilters('{nope')).toThrow()
  })
})

describe('parseSynthesisFilters', () => {
  it('is null when nothing is stored', () => {
    expect(parseSynthesisFilters(null)).toBeNull()
  })

  it('reads every stored field', () => {
    const stored = { format: 'infinity', mode: 'bo3', periodMode: 'all_time', selectedWeeks: ['2026-09-06'], band: 'Rare', focusArchetypeKey: 'amber/steel|Princesses' }
    expect(parseSynthesisFilters(JSON.stringify(stored))).toEqual(stored)
  })

  it('defaults missing fields, keeps only string weeks, and reads any period mode but all_time as weeks', () => {
    expect(parseSynthesisFilters('{"periodMode":"month","selectedWeeks":["2026-09-06",7,null],"band":4}')).toEqual({
      format: 'core', mode: 'bo1', periodMode: 'weeks', selectedWeeks: ['2026-09-06'], band: 'ALL', focusArchetypeKey: '',
    })
    expect(parseSynthesisFilters('{"selectedWeeks":"2026-09-06"}').selectedWeeks).toEqual([])
  })

  it('keeps a stored band as typed, offered or not', () => {
    expect(parseSynthesisFilters('{"band":"Common"}').band).toBe('Common')
  })
})

describe('loadFilters', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('parses the value stored under the key', () => {
    vi.stubGlobal('localStorage', { getItem: key => (key === 'k' ? '{"queue":"core-bo3"}' : null) })
    expect(loadFilters('k', parseMatrixFilters)).toEqual({ queue: 'core-bo3', period: 'all_time', band: 'ALL' })
    expect(loadFilters('other', parseMatrixFilters)).toBeNull()
  })

  it('is null when the stored value does not parse or is not an object', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{nope' })
    expect(loadFilters('k', parseMatrixFilters)).toBeNull()
    vi.stubGlobal('localStorage', { getItem: () => 'null' })
    expect(loadFilters('k', parseSynthesisFilters)).toBeNull()
  })

  it('is null when storage cannot be read', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied') } })
    expect(loadFilters('k', parseMatrixFilters)).toBeNull()
  })
})
