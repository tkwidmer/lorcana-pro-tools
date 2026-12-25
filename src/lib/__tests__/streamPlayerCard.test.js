import { describe, it, expect } from 'vitest'
import { shortEventName, buildPlayerCard, casterPoints, headToHeadLead, playerCardSummary } from '../streamPlayerCard'

describe('streamPlayerCard', () => {
  it('shortens RPH event names for the stream', () => {
    expect(shortEventName('Disney Lorcana Challenge: Milwaukee')).toBe('DLC Milwaukee')
    expect(shortEventName('Disney Lorcana Challenge - Bologna')).toBe('DLC Bologna')
    expect(shortEventName('The Cauldron Cup CCQ - $5,000 Challenge Championship Qualifier')).toBe('The Cauldron Cup CCQ $5,000 CCQ')
    expect(shortEventName('D23 - Sat - 10am - Challenge Championship Qualifier (CCQ)')).toBe('D23 Sat 10am CCQ')
    expect(shortEventName('Quest Coast III')).toBe('Quest Coast III')
  })

  it('builds the player card: cuts and Day 2s first, meetings newest first, head-to-head by side', () => {
    const ev = (eventName, eventDate, rank, o = {}) => ({ eventName, eventDate, rank, startingPlayerCount: 500, topCutSize: 32, madeTopCut: false, madeDayTwo: false, ...o })
    const histories = [
      { eventsPlayed: 4, majorsPlayed: 3, topCutCount: 1, dayTwoCount: 1, rating: { rating: 1712.4, rd: 60, matches: 30, rank: 14, established: true, history: [] }, events: [
        ev('Open A', '2026-01-01', 40), ev('Disney Lorcana Challenge: Milwaukee', '2026-03-01', 150, { madeDayTwo: true, eventTier: 'challenge' }),
        ev('CCQ B', '2026-05-01', 3, { madeTopCut: true, madeDayTwo: true }), ev('Open C', '2026-06-01', 9, { sideEvent: true }),
      ] },
      { eventsPlayed: 1, majorsPlayed: 1, topCutCount: 0, dayTwoCount: 0, rating: null, events: [ev('Open A', '2026-01-01', 77)] },
    ]
    const headToHead = { matches: [
      { eventName: 'Open A', eventDate: '2026-01-01', roundNumber: 4, phaseName: 'Phase 1', winnerId: 'b', isDraw: false, isBye: false, gamesWonByWinner: 2, gamesWonByLoser: 0 },
      { eventName: 'CCQ B', eventDate: '2026-05-01', roundNumber: 9, phaseName: 'Top 8', winnerId: 'a', isDraw: false, isBye: false, gamesWonByWinner: 2, gamesWonByLoser: 1 },
      { eventName: 'Open C', eventDate: '2026-06-01', roundNumber: 2, phaseName: 'Swiss', winnerId: null, isDraw: true, isBye: false, gamesWonByWinner: null, gamesWonByLoser: null },
    ] }
    const card = buildPlayerCard({ histories, headToHead, playerIds: ['a', 'b'] })
    expect(card.players[0].finishes.map(f => [f.event, f.rank, f.tier])).toEqual([
      ['CCQ B', 3, 'cut'], ['DLC Milwaukee', 150, 'day2'], ['Open C', 9, null], ['Open A', 40, null],
    ])
    expect(card.players[0].finishes[0].year).toBe(2026)
    expect(card.players[0].majorsPlayed).toBe(3)
    expect([card.players[0].dlcs, card.players[0].championships]).toEqual([1, 0])
    expect(card.players.map(p => p.playerId)).toEqual(['a', 'b'])
    expect([card.players[0].rating, card.players[0].rank]).toEqual([1712, 14])
    expect([card.players[1].rating, card.players[1].rank]).toEqual([null, null])
    expect(card.players[0].finishes.map(f => f.side)).toEqual([false, false, true, false])
    expect(card.players[1].finishes).toHaveLength(1)
    const tied = buildPlayerCard({ histories: [{ ...histories[1], events: [
      ev('DLC Ghent', '2026-03-06', 1, { madeTopCut: true, startingPlayerCount: 2024 }), ev('DLC São Paulo', '2026-04-25', 1, { madeTopCut: true, startingPlayerCount: 441 }),
    ] }], headToHead: { matches: [] }, playerIds: ['a'] })
    expect(tied.players[0].finishes.map(f => f.players)).toEqual([2024, 441])
    expect(card.headToHead.wins).toEqual([1, 1])
    expect(card.headToHead.draws).toBe(1)
    expect(card.headToHead.matches.map(m => [m.event, m.phase, m.winner, m.score])).toEqual([
      ['Open C', 'Round 2', null, null], ['CCQ B', 'Top 8', 0, '2-1'], ['Open A', 'Round 4', 1, '2-0'],
    ])
  })

  it('writes caster talking points from the card: record, best finish, head-to-head', () => {
    const card = {
      players: [
        { rating: 1712, rank: 14, majorsPlayed: 2, topCutCount: 0, dayTwoCount: 1, finishes: [{ event: 'DLC Indy Promo Quest', year: 2026, rank: 1, players: 707, topCutSize: 8, tier: 'cut', side: true }] },
        { rating: 1540, rank: null, majorsPlayed: 0, topCutCount: 0, dayTwoCount: 0, finishes: [] },
      ],
      headToHead: { wins: [1, 0], draws: 0, matches: [{ event: 'DLC Indianapolis', year: 2026, phase: 'Round 6', winner: 0, score: '2-1' }] },
    }
    expect(casterPoints(card, 0, ['Ibai', 'Kyle'])).toEqual([
      '2 majors played, 1 Day 2',
      'Rated 1,712, ranked 14th in the archive',
      'Best finish: 1st of 707 at DLC Indy Promo Quest 2026 (top 8), a side event',
      'Leads the head-to-head with Kyle 1-0; last met DLC Indianapolis 2026 Round 6, Ibai won 2-1',
    ])
    expect(casterPoints(card, 1, ['Ibai', 'Kyle'])).toEqual(['No majors in the archive', 'Trails the head-to-head with Ibai 0-1; last met DLC Indianapolis 2026 Round 6, Ibai won 2-1'])
    const fresh = { ...card, headToHead: { wins: [0, 0], draws: 0, matches: [] } }
    expect(casterPoints(fresh, 1, ['Ibai', 'Kyle'])[1]).toBe('First meeting with Ibai in the archive')
  })

  it('captions the head-to-head: who leads, a tied series, or a first meeting', () => {
    const names = ['Ibai', 'Kyle']
    expect(headToHeadLead({ wins: [2, 1], draws: 0 }, names)).toBe('Ibai leads')
    expect(headToHeadLead({ wins: [0, 3], draws: 2 }, names)).toBe('Kyle leads')
    expect(headToHeadLead({ wins: [1, 1], draws: 0 }, names)).toBe('Series tied')
    expect(headToHeadLead({ wins: [0, 0], draws: 1 }, names)).toBe('Series tied')
    expect(headToHeadLead({ wins: [0, 0], draws: 0 }, names)).toBe('First meeting')
  })

  it('sums the card up for the panel, naming a blank side by where it sits', () => {
    const card = {
      players: [{ majorsPlayed: 4, topCutCount: 1, dayTwoCount: 2 }, { majorsPlayed: 0, topCutCount: 0, dayTwoCount: 0 }],
      headToHead: { wins: [2, 1], draws: 1, matches: [] },
    }
    expect(playerCardSummary(card, ['Ibai', 'Kyle'])).toBe('Ibai: 4 majors, 1 top cuts, 2 Day 2s · Kyle: 0 majors, 0 top cuts, 0 Day 2s · head-to-head 2-1')
    expect(playerCardSummary(card, ['', ''])).toBe('Left: 4 majors, 1 top cuts, 2 Day 2s · Right: 0 majors, 0 top cuts, 0 Day 2s · head-to-head 2-1')
  })
})
