import { describe, it, expect } from 'vitest'
import { inferDecklist } from '../inferredDecklist'

const noHands = { mulliganSent: [], mulliganKept: [], mulliganDrawn: [] }
const signals = ({ revealed = [], seen = [], drawn = [] } = {}) => ({
  revealed: new Set(revealed), seen: new Map(seen), drawn: new Map(drawn),
})
const counts = (list) => Object.fromEntries(list.map(c => [c.cardId, c.count]))

describe('inferDecklist', () => {
  it('is empty when nothing was shown', () => {
    expect(inferDecklist(noHands, signals())).toEqual([])
  })

  it('counts one copy of any revealed card', () => {
    expect(inferDecklist(noHands, signals({ revealed: ['1-1', '2-2'] }))).toEqual([
      { cardId: '1-1', count: 1 }, { cardId: '2-2', count: 1 },
    ])
  })

  it('counts distinct instance ids as copies', () => {
    const out = inferDecklist(noHands, signals({ revealed: ['1-1'], seen: [['i1', '1-1'], ['i2', '1-1'], ['i3', '1-1']] }))
    expect(out).toEqual([{ cardId: '1-1', count: 3 }])
  })

  it('adds post-mulligan hand copies to drawn instances', () => {
    const hands = { mulliganSent: [], mulliganKept: [{ id: '1-1' }], mulliganDrawn: [{ id: '1-1' }, { id: '3-3' }] }
    const out = inferDecklist(hands, signals({ drawn: [['i1', '1-1']] }))
    expect(counts(out)).toEqual({ '1-1': 3, '3-3': 1 })
  })

  it('takes the larger of the seen and drawn-plus-hand counts, not their sum', () => {
    const hands = { mulliganSent: [], mulliganKept: [{ id: '1-1' }], mulliganDrawn: [] }
    const out = inferDecklist(hands, signals({ seen: [['i1', '1-1'], ['i2', '1-1'], ['i3', '1-1']], drawn: [['i1', '1-1']] }))
    expect(out).toEqual([{ cardId: '1-1', count: 3 }])
  })

  it('counts a mulliganed card once, however many went back', () => {
    const hands = { mulliganSent: [{ id: '4-4' }, { id: '4-4' }], mulliganKept: [], mulliganDrawn: [] }
    expect(inferDecklist(hands, signals())).toEqual([{ cardId: '4-4', count: 1 }])
  })

  it('sorts by count, then card id', () => {
    const out = inferDecklist(noHands, signals({ revealed: ['9-9', '1-1', '5-5'], seen: [['a', '5-5'], ['b', '5-5']] }))
    expect(out.map(c => c.cardId)).toEqual(['5-5', '1-1', '9-9'])
  })
})
