import { describe, it, expect } from 'vitest'
import { resolveDisplayName, gameMetaBits, oppDecklistRows, eventsByTurn, inkwellCurve, chartFrame } from '../gamelogView'
import { parseGamelog } from '../parseGamelog'
import realGame from '../../../fixtures/gamelogs/019e5363-fdf8-7089-9e2e-87aa4b543bd1.json'

describe('resolveDisplayName', () => {
  it('keeps a real stored name', () => {
    expect(resolveDisplayName('Teagan', true, 'Someone')).toBe('Teagan')
    expect(resolveDisplayName('Teagan', false, '')).toBe('Teagan')
  })

  it('puts the user name on their own placeholder seat', () => {
    expect(resolveDisplayName('Player 1', true, 'Teagan')).toBe('Teagan')
    expect(resolveDisplayName('Player 2', true, 'Teagan')).toBe('Teagan')
  })

  it('leaves the placeholder on the other seat, or with no name set', () => {
    expect(resolveDisplayName('Player 2', false, 'Teagan')).toBe('Player 2')
    expect(resolveDisplayName('Player 1', true, '')).toBe('Player 1')
  })
})

describe('gameMetaBits', () => {
  const when = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })

  it('is empty for a game with nothing to say', () => {
    expect(gameMetaBits({}, 'A', 'B')).toEqual([])
  })

  it('lists deck, BO3 game, turns, first player, ending and time, in that order', () => {
    const gamelog = {
      deckName: 'Blurple', match_format: 'bo3', match_game_number: 2, turnCount: 12,
      wentFirst: 2, victoryReason: 'concession', playedAt: 1780000000000, savedAt: 1790000000000,
    }
    expect(gameMetaBits(gamelog, 'A', 'B')).toEqual([
      'Blurple', 'Game 2 of BO3', '12 turns', 'B went first', 'concession', when(1780000000000),
    ])
  })

  it('names seat 1 as first player, and falls back to the saved time', () => {
    expect(gameMetaBits({ wentFirst: 1, savedAt: 1790000000000 }, 'A', 'B')).toEqual(['A went first', when(1790000000000)])
  })

  it('leaves out a normal ending, a BO1 game number and a BO3 game without a number', () => {
    expect(gameMetaBits({ victoryReason: 'normal', match_format: 'bo1', match_game_number: 1 }, 'A', 'B')).toEqual([])
    expect(gameMetaBits({ match_format: 'bo3', match_game_number: null }, 'A', 'B')).toEqual([])
  })
})

describe('oppDecklistRows', () => {
  const cards = {
    'Be Prepared': { id: '1-128', name: 'Be Prepared' },
    'Let It Go': { id: '2-163', name: 'Let It Go' },
  }

  it('is empty with no decklist and no cards seen', () => {
    expect(oppDecklistRows(null, null)).toEqual([])
    expect(oppDecklistRows([], {})).toEqual([])
  })

  it('names a listed card from the cards seen and marks it seen', () => {
    expect(oppDecklistRows([{ cardId: '1-128', count: 4 }], { 'Be Prepared': cards['Be Prepared'] })).toEqual([
      { cardId: '1-128', name: 'Be Prepared', count: 4, seen: true },
    ])
  })

  it('shows a listed card that was not seen under its id', () => {
    expect(oppDecklistRows([{ cardId: '9-1', count: 2 }], {})).toEqual([{ cardId: '9-1', name: '9-1', count: 2, seen: false }])
  })

  it('adds seen cards the decklist does not name, with a null count, and sorts by name', () => {
    const rows = oppDecklistRows([{ cardId: '2-163', count: 3 }, { cardId: '5-5', count: 1 }], cards)
    expect(rows).toEqual([
      { cardId: '5-5', name: '5-5', count: 1, seen: false },
      { cardId: '1-128', name: 'Be Prepared', count: null, seen: true },
      { cardId: '2-163', name: 'Let It Go', count: 3, seen: true },
    ])
  })

  it('keeps the first of a repeated decklist entry', () => {
    expect(oppDecklistRows([{ cardId: '9-1', count: 2 }, { cardId: '9-1', count: 4 }], {})).toEqual([
      { cardId: '9-1', name: '9-1', count: 2, seen: false },
    ])
  })

  it('lists every seen card once when there is no decklist', () => {
    expect(oppDecklistRows(undefined, cards).map(r => [r.name, r.count, r.seen])).toEqual([
      ['Be Prepared', null, true], ['Let It Go', null, true],
    ])
  })
})

describe('eventsByTurn', () => {
  const e = (type, turnNumber) => ({ type, turnNumber })

  it('is empty for no log', () => {
    expect(eventsByTurn(null, 5)).toEqual([])
    expect(eventsByTurn([], 5)).toEqual([])
  })

  it('groups entries by round in round order, whatever order they arrive in', () => {
    const logs = [e('B', 2), e('A', 1), e('C', 2), e('D', 10)]
    expect(eventsByTurn(logs, 10)).toEqual([
      ['1', [e('A', 1)]],
      ['2', [e('B', 2), e('C', 2)]],
      ['10', [e('D', 10)]],
    ])
  })

  it('drops entries with no round or round 0, and rounds with no entries', () => {
    expect(eventsByTurn([e('SETUP', 0), { type: 'X' }, e('A', 3)], 4)).toEqual([['3', [e('A', 3)]]])
  })

  it('keeps a round beyond the turn count', () => {
    expect(eventsByTurn([e('A', 30)], 2)).toEqual([['30', [e('A', 30)]]])
  })
})

describe('inkwellCurve', () => {
  it('is null with no segments or no rounds', () => {
    expect(inkwellCurve(null, 5)).toBeNull()
    expect(inkwellCurve([], 5)).toBeNull()
    expect(inkwellCurve([{ turn: 0, owner: 1, inked: 1 }], 0)).toBeNull()
  })

  it('carries each player\'s inkwell forward round to round', () => {
    const turns = [
      { turn: 1, owner: 1, inked: 1 },
      { turn: 2, owner: 2, inked: 1 },
      { turn: 2, owner: 1, inked: 0 },
      { turn: 3, owner: 2, inked: 2 },
      { turn: 3, owner: 1, inked: 1 },
    ]
    expect(inkwellCurve(turns, 3)).toEqual({ maxTurn: 3, p1Ink: [0, 1, 1, 2], p2Ink: [0, 0, 1, 3] })
  })

  it('runs to the turn count when it is past the last segment, and past it when a segment is', () => {
    expect(inkwellCurve([{ turn: 1, owner: 1, inked: 1 }], 3)).toEqual({ maxTurn: 3, p1Ink: [0, 1, 1, 1], p2Ink: [0, 0, 0, 0] })
    expect(inkwellCurve([{ turn: 2, owner: 2, inked: 1 }], 1).maxTurn).toBe(2)
  })

  it('ignores a segment with no owner and treats a missing ink count as 0', () => {
    expect(inkwellCurve([{ turn: 1, owner: null, inked: 5 }, { turn: 1, owner: 1 }], 1)).toEqual({ maxTurn: 1, p1Ink: [0, 0], p2Ink: [0, 0] })
  })

  it('ends on each player\'s inked total in a real game', () => {
    const game = parseGamelog('x', realGame)
    const { maxTurn, p1Ink, p2Ink } = inkwellCurve(game.turns, game.turnCount)
    const total = (owner) => game.turns.filter(t => t.owner === owner).reduce((n, t) => n + t.inked, 0)
    expect(maxTurn).toBe(19)
    expect(p1Ink.at(-1)).toBe(total(1))
    expect(p2Ink.at(-1)).toBe(total(2))
    expect(p1Ink.every((v, i) => i === 0 || v >= p1Ink[i - 1])).toBe(true)
  })
})

describe('chartFrame', () => {
  const frame = chartFrame(10, 20)

  it('maps the index and value ranges onto the plot area', () => {
    expect([frame.x(0), frame.x(10)]).toEqual([28, 472])
    expect([frame.y(0), frame.y(20)]).toEqual([100, 8])
    expect(frame.x(5)).toBe(250)
    expect(frame.y(10)).toBe(54)
  })

  it('reports the frame it drew in', () => {
    expect(frame).toMatchObject({ W: 480, H: 120, chartW: 444, chartH: 92, PAD: { top: 8, right: 8, bottom: 20, left: 28 } })
  })

  it('draws a series as one path, a point per index', () => {
    expect(frame.path([0, 10, 20])).toBe('M28.0,100.0 L72.4,54.0 L116.8,8.0')
    expect(frame.path([])).toBe('')
  })
})
