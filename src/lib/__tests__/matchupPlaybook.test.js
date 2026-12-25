import { describe, it, expect } from 'vitest'
import { personalRecords, fieldShares, opposingArchetypes, keyCards, buildPlaybook, MIN_FIELD_SHARE, noteKey, notesByKey } from '../matchupPlaybook'
import { colorPairField } from '../deckDoctor'
import { shrinkWR, wilsonInterval } from '../practiceSim'

const RS = 'ruby+sapphire'
const row = (over = {}) => ({ result: 'win', opp_deck_colors: 'ruby/sapphire', went_first: true, ...over })

const stats = {
  activity: { totalGames: 1000 },
  colorPairs: [
    { colors: ['ruby', 'sapphire'], games: 1200 },
    { colors: ['amber', 'steel'], games: 780 },
    { colors: ['emerald', 'steel'], games: 20 },
    { colors: ['amber', 'ruby', 'steel'], games: 500 },
  ],
  matchups: [{ colorsA: ['amber', 'emerald'], colorsB: ['ruby', 'sapphire'], games: 400, winRate: 60 }],
  profiles: [
    { id: 'p1', colors: ['ruby', 'sapphire'], archetypeName: 'Control', gamesPlayed: 300, wins: 165,
      cardLift: [{ cardId: 'a', lift: 2 }, { cardId: 'b', lift: 5 }, { cardId: 'c', lift: -3 }] },
    { id: 'p2', colors: ['ruby', 'sapphire'], archetypeName: 'Ramp', gamesPlayed: 500, wins: 250, cardLift: [] },
    { id: 'p3', colors: ['amber', 'steel'], archetypeName: 'Songs', gamesPlayed: 900, wins: 450, cardLift: [] },
  ],
}

// A stored gamelog as parseGamelog saves it: I am player 1.
const log = ({ won = true, seen = [], kept = [], sent = [], inDeck = [], opp = ['ruby', 'sapphire'] } = {}) => ({
  myPlayerNum: 1, winner: won ? 1 : 2, oppInkCombo: opp,
  yourDecklist: inDeck.map((name) => ({ cardId: `id-${name}`, count: 4 })),
  p1: {
    cardList: seen.map((name) => ({ name, id: `id-${name}`, drawn: 1 })),
    mulliganKept: kept.map((name) => ({ name })),
    mulliganSent: sent.map((name) => ({ name })),
  },
  p2: { cardList: [] },
})

describe('personalRecords', () => {
  it('splits the record by play and draw, skipping draws and three-ink opponents', () => {
    const r = personalRecords([
      row(), row({ result: 'loss' }), row({ went_first: false }), row({ went_first: null, result: 'loss' }),
      row({ result: 'draw' }), row({ opp_deck_colors: 'amber/ruby/steel' }),
    ])
    expect(r.size).toBe(1)
    expect(r.get(RS)).toEqual({ games: 4, wins: 2, play: { games: 2, wins: 1 }, draw: { games: 1, wins: 1 } })
  })
})

describe('fieldShares', () => {
  it('is each two-ink pair\'s share of two-ink decks', () => {
    const s = fieldShares(stats)
    expect(s.size).toBe(3)
    expect(s.get(RS)).toBeCloseTo(60)
    expect(s.get('amber+steel')).toBeCloseTo(39)
  })
})

describe('opposingArchetypes', () => {
  it('lists the pair\'s archetypes most played first, with their positive-lift cards', () => {
    const a = opposingArchetypes(stats, RS, { resolveName: (id) => id.toUpperCase() })
    expect(a.map((x) => x.name)).toEqual(['Ruby/Sapphire Ramp', 'Ruby/Sapphire Control'])
    expect(a[0].share).toBeCloseTo(25)
    expect(a[1].threats.map((t) => t.name)).toEqual(['B', 'A'])
  })
})

describe('keyCards', () => {
  it('ranks cards by WAR and joins each one\'s kept and sent records', () => {
    const inDeck = ['Good', 'Bad']
    const k = keyCards([
      log({ won: true, seen: ['Good'], kept: ['Good'], inDeck }),
      log({ won: true, seen: ['Good'], kept: ['Good'], sent: ['Bad'], inDeck }),
      log({ won: false, seen: ['Bad'], kept: ['Bad'], inDeck }),
      { ...log(), myPlayerNum: null },
    ])
    expect(k.games).toBe(3)
    expect(k.best.map((c) => c.name)).toEqual(['Good'])
    expect(k.best[0]).toMatchObject({ kept: { wins: 2, losses: 0 }, sent: { wins: 0, losses: 0 }, lowSample: true })
    expect(k.worst.map((c) => c.name)).toEqual(['Bad'])
    expect(k.worst[0]).toMatchObject({ kept: { wins: 0, losses: 1 }, sent: { wins: 1, losses: 0 } })
  })
})

describe('buildPlaybook', () => {
  const field = colorPairField(stats, ['amber', 'emerald'])
  const deckGames = [row(), row(), row({ result: 'loss', went_first: false }), row({ opp_deck_colors: 'emerald/steel' })]
  const sheets = buildPlaybook({ stats, field, deckGames, gamelogs: [log({ seen: ['Good'] }), log({ opp: ['amber', 'steel'] })] })
  const by = (k) => sheets.find((s) => s.oppKey === k)

  it('has one sheet per ink pair, most common first', () => {
    expect(sheets.map((s) => s.oppKey)).toEqual([RS, 'amber+steel', 'emerald+steel'])
  })

  it('shrinks a small record toward the field and reports its range', () => {
    const s = by(RS)
    expect(s.publicWinRate).toBe(60)
    expect(s.estimate).toBeCloseTo(shrinkWR(2, 3, 60) * 100)
    expect(s.range).toEqual(wilsonInterval(2, 3).map((x) => x * 100))
    expect(s.thin).toBe(true)
    expect(s.cards.games).toBe(1)
    expect(s.archetypes).toHaveLength(2)
  })

  it('gives no estimate without games of your own', () => {
    const s = by('amber+steel')
    expect(s.record).toBeNull()
    expect(s.estimate).toBeNull()
    expect(s.range).toBeNull()
  })

  it('marks rare pairs the player has barely faced as not common', () => {
    expect(by('emerald+steel').share).toBeLessThan(MIN_FIELD_SHARE)
    expect(by('emerald+steel').common).toBe(false)
    expect(by(RS).common).toBe(true)
  })
})

describe('notesByKey', () => {
  it('keys each stored note by deck and opposing pair', () => {
    const rows = [
      { deck_key: 'd1', opp_key: 'amber+steel', note: 'race' },
      { deck_key: 'd1', opp_key: 'ruby+sapphire', note: 'hold removal' },
      { deck_key: 'd2', opp_key: 'amber+steel', note: 'fight' },
    ]
    expect(notesByKey(rows)).toEqual({ 'd1|amber+steel': 'race', 'd1|ruby+sapphire': 'hold removal', 'd2|amber+steel': 'fight' })
    expect(notesByKey(rows)[noteKey('d2', 'amber+steel')]).toBe('fight')
    expect(notesByKey([])).toEqual({})
  })
})
