import { describe, it, expect } from 'vitest'
import { cardStatLists, effectRows, impactRows, impactTags, challengerRows, defenderRows } from '../cardStatTables'

const STATS = ['playedCount', 'inkedCount', 'loreGained', 'effectDraws', 'oppForcedDiscards', 'extraInks', 'effectRemovals', 'exerts',
  'cardsRecovered', 'sings', 'oppRestrictions', 'statModifiers', 'oppLoreLoss', 'damageHealed', 'infoGained']
const card = (fullName, over = {}) => ({ fullName, name: fullName, ...Object.fromEntries(STATS.map(s => [s, 0])), ...over })
const gameOf = (cards, challenges = []) => ({ myCards: Object.fromEntries(cards.map(c => [c.fullName, c])), challenges })
const hit = (over = {}) => ({ isMe: true, attackerName: 'A', defenderName: 'X', attackerBanished: false, defenderBanished: false, ...over })

describe('cardStatLists', () => {
  it('ranks cards by each stat, leaving out zeroes', () => {
    const lists = cardStatLists([gameOf([card('A', { playedCount: 3, inkedCount: 1 }), card('B', { playedCount: 5, loreGained: 4 }), card('C')])])
    expect(lists.topPlayed.map(c => c.fullName)).toEqual(['B', 'A'])
    expect(lists.topInked.map(c => c.fullName)).toEqual(['A'])
    expect(lists.topLore.map(c => c.fullName)).toEqual(['B'])
  })

  it('keeps eight per list', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`C${i}`, { playedCount: i + 1 }))
    const { topPlayed } = cardStatLists([gameOf(cards)])
    expect(topPlayed).toHaveLength(8)
    expect(topPlayed[0].fullName).toBe('C11')
  })

  it('ranks mulligan decisions and multi-copy openings', () => {
    const games = [
      { mulligan: { openingHand: [{ fullName: 'A' }, { fullName: 'A' }, { fullName: 'B' }], sentBack: [{ fullName: 'B' }] }, won: true },
      { mulligan: { openingHand: [{ fullName: 'B' }], sentBack: [{ fullName: 'B' }] }, won: false },
    ]
    const lists = cardStatLists(games)
    expect(lists.topSentBack).toEqual([{ fullName: 'B', sentBackCount: 2, keptCount: 0, openingHandCount: 2 }])
    expect(lists.topKept).toEqual([{ fullName: 'A', sentBackCount: 0, keptCount: 1, openingHandCount: 1 }])
    expect(lists.multiCopyMulligan).toMatchObject([{ fullName: 'A', games: 1, keptAll: 1, keptAllWins: 1 }])
  })

  it('is empty lists for no games', () => {
    expect(cardStatLists([])).toEqual({ topPlayed: [], topInked: [], topLore: [], topSentBack: [], topKept: [], multiCopyMulligan: [] })
  })
})

describe('effectRows', () => {
  it('keeps cards with an effect and ranks them by weighted value', () => {
    const rows = effectRows([gameOf([
      card('Draws', { effectDraws: 2 }),
      card('Inks', { extraInks: 3 }),
      card('Exerts', { exerts: 3 }),
      card('Quester', { loreGained: 9, sings: 4 }),
    ])])
    expect(rows.map(r => r.fullName)).toEqual(['Exerts', 'Draws', 'Inks'])
  })

  it('keeps ten', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`C${i}`, { statModifiers: i + 1 }))
    expect(effectRows([gameOf(cards)])).toHaveLength(10)
  })
})

describe('impactRows', () => {
  const games = [gameOf(
    [
      card('Fighter', { playedCount: 3 }),
      card('Quester', { playedCount: 4, loreGained: 5 }),
      card('Rare', { playedCount: 2, loreGained: 50 }),
      card('Blank', { playedCount: 6 }),
      card('Blank2', { playedCount: 3 }),
    ],
    [
      hit({ attackerName: 'Fighter', defenderBanished: true }),
      hit({ attackerName: 'Fighter', defenderBanished: true, attackerBanished: true }),
      hit({ attackerName: 'Fighter' }),
      hit({ isMe: false, attackerName: 'Fighter', defenderBanished: true }),
      hit({ attackerName: null, defenderBanished: true }),
    ],
  )]

  it('scores stats plus kills (2) and survived challenges (0.5), needing three plays, ties to the card played more', () => {
    const rows = impactRows(games, 'desc')
    expect(rows.map(r => [r.fullName, r.impactScore])).toEqual([['Quester', 5], ['Fighter', 5], ['Blank', 0], ['Blank2', 0]])
    expect(rows[0].ch).toEqual({ kills: 0, survived: 0 })
    expect(rows[1].ch).toEqual({ kills: 2, survived: 2 })
  })

  it('reverses the score order for asc, still breaking ties by plays', () => {
    expect(impactRows(games, 'asc').map(r => r.fullName)).toEqual(['Blank', 'Blank2', 'Quester', 'Fighter'])
  })

  it('weighs every tracked stat', () => {
    const all = card('All', {
      playedCount: 3, loreGained: 1, effectDraws: 1, oppForcedDiscards: 1, extraInks: 1, effectRemovals: 1, exerts: 1,
      cardsRecovered: 1, statModifiers: 1, sings: 1, oppRestrictions: 1, oppLoreLoss: 1, damageHealed: 1, infoGained: 1,
    })
    expect(impactRows([gameOf([all])], 'desc')[0].impactScore).toBe(1 + 2 + 1.5 + 1 + 2 + 1.5 + 1.5 + 1 + 1.5 + 2 + 2 + 0.5 + 0.5)
  })

  it('keeps eight', () => {
    const cards = Array.from({ length: 10 }, (_, i) => card(`C${i}`, { playedCount: 3, loreGained: i }))
    expect(impactRows([gameOf(cards)], 'desc')).toHaveLength(8)
  })
})

describe('impactTags', () => {
  it('lists the non-zero stats in a fixed order, kills after stat mods', () => {
    const row = { ...card('A', { loreGained: 3, effectDraws: 2, sings: 1, infoGained: 4, statModifiers: 1 }), ch: { kills: 2, survived: 9 } }
    expect(impactTags(row)).toEqual(['3 lore', '2 draw', '1 stat mod', '2 kills', '1 sings', '4 info gained'])
  })

  it('is empty for a card that did nothing', () => {
    expect(impactTags({ ...card('A'), ch: { kills: 0, survived: 0 } })).toEqual([])
  })
})

describe('challengerRows', () => {
  it('splits my challenges into survived, traded and banished without a kill', () => {
    const rows = challengerRows([
      { challenges: [hit(), hit({ attackerBanished: true, defenderBanished: true }), hit({ attackerBanished: true })] },
      { challenges: [hit({ defenderBanished: true }), hit({ attackerName: 'B' }), hit({ isMe: false }), hit({ attackerName: '' })] },
    ])
    expect(rows).toEqual([{ name: 'A', challenged: 4, survived: 2, traded: 1, banishedNoKill: 1 }])
  })

  it('orders by challenges made and is empty without any', () => {
    const rows = challengerRows([{ challenges: [hit({ attackerName: 'B' }), hit({ attackerName: 'B' }), hit(), hit(), hit()] }])
    expect(rows.map(r => r.name)).toEqual(['A', 'B'])
    expect(challengerRows([{}, { challenges: [] }])).toEqual([])
  })
})

describe('defenderRows', () => {
  const opp = (over = {}) => hit({ isMe: false, ...over })

  it('counts tanked hits and whether a banish took one challenge or several', () => {
    const rows = defenderRows([{
      challenges: [
        opp(), opp({ defenderBanished: true }),
        opp({ defenderBanished: true }),
        opp(),
        opp({ defenderName: 'Y' }),
        hit(),
      ],
    }])
    expect(rows).toEqual([{ name: 'X', timesTargeted: 4, tanked: 2, killedInOne: 1, killedMultiple: 1 }])
  })

  it('carries an unfinished hit count into the next game', () => {
    const rows = defenderRows([{ challenges: [opp()] }, { challenges: [opp({ defenderBanished: true })] }])
    expect(rows[0]).toMatchObject({ tanked: 1, killedInOne: 0, killedMultiple: 1 })
  })

  it('skips unnamed defenders and orders by times targeted', () => {
    const rows = defenderRows([{ challenges: [opp({ defenderName: 'Y' }), opp({ defenderName: 'Y' }), opp(), opp(), opp(), opp({ defenderName: null })] }])
    expect(rows.map(r => r.name)).toEqual(['X', 'Y'])
  })
})
