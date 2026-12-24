import { describe, it, expect } from 'vitest'
import {
  isTrivialChange, excerpts, buildCards, shuffle, cardOptions,
  emptyProgress, isDue, dueCards, answer, nextRound, progressCounts, MAX_BOX,
} from '../rules/trainer'
import { getVersions, loadVersionDiff } from '../rules'

const LONG = 'Players may look at the cards in their own hand at any time during the game'

describe('isTrivialChange', () => {
  it('drops changes of case, punctuation, quote style and whitespace', () => {
    expect(isTrivialChange({ oldText: `${LONG}, and "say" so.`, newText: `${LONG} and “Say”  so` })).toBe(true)
    expect(isTrivialChange({ oldText: `${LONG} in the Guide’s text`, newText: `${LONG} in the Guides text` })).toBe(true)
  })

  it('drops headings and other short entries', () => {
    expect(isTrivialChange({ oldText: 'Card States', newText: 'Card Orientation' })).toBe(true)
  })

  it('keeps a change of wording, even one word or number', () => {
    expect(isTrivialChange({ oldText: `${LONG} from their hand`, newText: `${LONG} from its current zone` })).toBe(false)
    expect(isTrivialChange({ oldText: `${LONG} and draw 7`, newText: `${LONG} and draw 8` })).toBe(false)
  })
})

describe('excerpts', () => {
  it('keeps short rules whole', () => {
    expect(excerpts('a b c', 'a x c')).toEqual({ old: 'a b c', current: 'a x c' })
  })

  it('cuts a long rule down to the change and its context', () => {
    const pad = n => Array.from({ length: n }, (_, i) => `w${i}`).join(' ')
    const { old, current } = excerpts(`${pad(50)} OLD ${pad(50)}`, `${pad(50)} NEW WORDS ${pad(50)}`)
    expect(old).toBe(`… ${pad(50).split(' ').slice(30).join(' ')} OLD ${pad(20)} …`)
    expect(current).toContain('w49 NEW WORDS w0')
    expect(current.split(' ')).toHaveLength(20 + 2 + 20 + 2)
  })

  it('handles text added at the end', () => {
    expect(excerpts('a b', 'a b c')).toEqual({ old: 'a b', current: 'a b c' })
  })
})

describe('buildCards', () => {
  it('makes one card per non-trivial changed rule', () => {
    const cards = buildCards({
      changed: [
        { id: '1.1', oldText: `${LONG} from their hand`, newText: `${LONG} from its current zone` },
        { id: '1.2', oldText: `${LONG}.`, newText: LONG },
      ],
      added: [{ id: '1.3', text: LONG }],
    })
    expect(cards.map(c => c.id)).toEqual(['1.1'])
    expect(cards[0].current).toContain('its current zone')
    expect(buildCards(null)).toEqual([])
  })

  it('builds cards from the real Comprehensive Rules, newest update', async () => {
    const [latest] = getVersions('comprehensive-rules')
    const diff = await loadVersionDiff('comprehensive-rules', latest.version)
    const cards = buildCards(diff)
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.length).toBeLessThan(diff.changed.length)
    for (const card of cards) expect(card.old).not.toBe(card.current)
  })
})

describe('shuffle and cardOptions', () => {
  const items = Array.from({ length: 20 }, (_, i) => i)

  it('is the same for the same seed and keeps every item', () => {
    expect(shuffle(items, 'a')).toEqual(shuffle(items, 'a'))
    expect(shuffle(items, 'a')).not.toEqual(shuffle(items, 'b'))
    expect([...shuffle(items, 'a')].sort((x, y) => x - y)).toEqual(items)
    expect(items[0]).toBe(0) // input untouched
  })

  it('puts the current wording first for some cards and second for others', () => {
    const firsts = items.map(i => cardOptions({ id: String(i), old: 'o', current: 'c' }, 'seed')[0].isCurrent)
    expect(firsts).toContain(true)
    expect(firsts).toContain(false)
    expect(cardOptions({ id: '1', old: 'o', current: 'c' }, 's')).toEqual(cardOptions({ id: '1', old: 'o', current: 'c' }, 's'))
  })
})

describe('spaced repetition', () => {
  const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const ids = p => dueCards(cards, p).map(c => c.id)

  it('asks every new card, and none twice in a round', () => {
    let p = emptyProgress()
    expect(ids(p)).toEqual(['a', 'b', 'c'])
    p = answer(p, 'a', true)
    p = answer(p, 'b', false)
    expect(ids(p)).toEqual(['c'])
  })

  it('brings a missed card back the next round and a known one later', () => {
    let p = emptyProgress()
    p = answer(p, 'a', true)
    p = answer(p, 'b', false)
    p = answer(p, 'c', true)
    p = nextRound(cards, p)
    expect(p.round).toBe(1)
    expect(ids(p)).toEqual(['b']) // a and c are in box 2: every second round
    p = answer(p, 'b', true)
    p = nextRound(cards, p)
    expect(p.round).toBe(2)
    expect(ids(p)).toEqual(['a', 'b', 'c'])
  })

  it('sends a missed card back to box 1 and caps at MAX_BOX', () => {
    let p = emptyProgress()
    for (let i = 0; i < 5; i++) p = answer(p, 'a', true)
    expect(p.cards.a.box).toBe(MAX_BOX)
    expect(answer(p, 'a', false).cards.a.box).toBe(1)
  })

  it('skips rounds with nothing due', () => {
    let p = { round: 4, cards: Object.fromEntries(cards.map(c => [c.id, { box: MAX_BOX, round: 4 }])) }
    p = nextRound(cards, p)
    expect(p.round).toBe(8)
    expect(ids(p)).toEqual(['a', 'b', 'c'])
    expect(nextRound([], emptyProgress()).round).toBe(0)
  })

  it('isDue follows the box interval', () => {
    expect(isDue(undefined, 3)).toBe(true)
    expect(isDue({ box: 1, round: 2 }, 3)).toBe(true)
    expect(isDue({ box: 2, round: 2 }, 3)).toBe(false)
    expect(isDue({ box: 3, round: 2 }, 6)).toBe(false)
    expect(isDue({ box: 3, round: 4 }, 8)).toBe(true)
  })

  it('counts the round', () => {
    let p = emptyProgress()
    p = answer(p, 'a', true)
    p = answer(p, 'b', false)
    expect(progressCounts(cards, p)).toEqual({ answered: 2, missed: 1, learned: 0 })
  })
})
