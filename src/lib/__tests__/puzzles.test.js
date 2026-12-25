import { describe, it, expect } from 'vitest'
import { extractPuzzles, judge, puzzlesFromGames } from '../puzzles'

const ev = (type, player, data = {}, turnNumber) => ({ type, player, data, turnNumber })
const char = (strength, willpower, cost = 2) => ({ type: 'Character', cost, strength, willpower, lore: 1 })
const cards = {
  BIG: char(3, 4, 3),     // banishes SMALL or MID and survives: a clean kill
  SMALL: char(1, 2, 1),
  MID: char(2, 3, 4),
  WALL: char(4, 5, 5),    // BIG neither banishes it nor survives it
}
const play = (p, cardId) => ev('CARD_PLAYED', p, { cardId })
const quest = (p, cardId, newLoreTotal = 1) => ev('CARD_QUEST', p, { cardId, loreGained: 1, newLoreTotal })
const attack = (p, cardId, targetCardId) => ev('CARD_ATTACK', p, { cardId, targetCardId })
const turn = (p, round, ...events) => [ev('TURN_START', p, {}, round), ...events, ev('TURN_END', p, {}, round)]

// Player 1 plays BIG; player 2 plays three characters and quests with them, so all are exerted on player 1's round 3.
const setup = [
  ...turn(1, 1, play(1, 'BIG')),
  ...turn(2, 1, play(2, 'SMALL'), play(2, 'MID'), play(2, 'WALL')),
  ...turn(1, 2),
  ...turn(2, 2, quest(2, 'SMALL', 1), quest(2, 'MID', 2), quest(2, 'WALL', 3)),
]

describe('extractPuzzles', () => {
  it('makes a puzzle of a turn that ended with a clean kill still open', () => {
    const [p, ...rest] = extractPuzzles([...setup, ...turn(1, 3)], 1, cards)
    // Round 2 is not a puzzle: nothing of player 2's was exerted yet.
    expect(rest).toEqual([])
    expect(p).toMatchObject({ round: 3, played: 'left', lore: { me: 0, opp: 3 } })
    expect(p.board.me.map((e) => e.cardId)).toEqual(['BIG'])
    expect(p.board.opp.map((e) => [e.cardId, e.exerted])).toEqual([['SMALL', true], ['MID', true], ['WALL', true]])
    expect(p.options.map((o) => [o.kind, o.target?.cardId ?? null, o.clean])).toEqual([
      ['quest', null, false], ['challenge', 'SMALL', true], ['challenge', 'MID', true], ['challenge', 'WALL', false], ['end', null, false],
    ])
    expect(p.options[p.firstPlayed].kind).toBe('end')
  })

  it('makes no puzzle of a turn where the kill went away some other way (the attacker quested)', () => {
    expect(extractPuzzles([...setup, ...turn(1, 3, quest(1, 'BIG'))], 1, cards)).toEqual([])
  })

  it('marks a turn that took a clean kill, and picks the most expensive target as best', () => {
    const [p] = extractPuzzles([...setup, ...turn(1, 3, attack(1, 'BIG', 'SMALL'))], 1, cards)
    expect(p.played).toBe('took')
    expect(p.options[p.best].target.cardId).toBe('MID')
    expect(judge(p, p.best)).toEqual({ correct: true, best: true })
    expect(judge(p, 1)).toEqual({ correct: true, best: false })   // SMALL: clean, but the cheaper one
    expect(judge(p, 0)).toEqual({ correct: false, best: false })  // quest
    expect(judge(p, 3)).toEqual({ correct: false, best: false })  // WALL: no kill, no survival
  })

  it('makes no puzzle of the opponent\'s turns or of a turn the board disagrees with', () => {
    expect(extractPuzzles([...setup, ...turn(1, 3)], 2, cards)).toEqual([])
    // BIG quests after challenging, while exerted: the rebuilt board is wrong somewhere, so the turn is untrusted.
    expect(extractPuzzles([...setup, ...turn(1, 3, attack(1, 'BIG', 'SMALL'), quest(1, 'BIG'))], 1, cards)).toEqual([])
  })
})

describe('puzzlesFromGames', () => {
  it('reads saved gamelogs, skips those without raw logs, and puts the kills left first', () => {
    const took = { id: 'a', myPlayerNum: 1, playedAt: 2, _rawLogs: [...setup, ...turn(1, 3, attack(1, 'BIG', 'MID'))] }
    const left = { id: 'b', myPlayerNum: 1, playedAt: 1, _rawLogs: [...setup, ...turn(1, 3)] }
    const out = puzzlesFromGames([took, left, { id: 'c', myPlayerNum: 1 }, { id: 'd', myPlayerNum: 3, _rawLogs: left._rawLogs }], cards)
    expect(out.puzzles.map((p) => [p.gameId, p.played])).toEqual([['b', 'left'], ['a', 'took']])
    expect(out.left).toBe(1)
  })
})
