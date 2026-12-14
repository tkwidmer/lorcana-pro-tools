import { describe, it, expect } from 'vitest'
import {
  rowToState, startTimer, pauseTimer, resetTimer, timerRemainingMs, timerPatch, formatClock,
  timerFromRph, rphClockPatch, rphRoundPatch, featureMatchPatch, swapSidesPatch, winnerIndex, breakHeadline, themeTextColor, DEFAULT_THEME, nameSizeClass, hotkeyAction, deckInks, buildPlayerCard, shortEventName, clearTablePatch, buildStandingsSnapshot, buildBracketSnapshot, buildResultsSnapshot, latestResult, resultLine, parseMeta, metaSlices, metaInks, roundLabel, activeRoundLabel, currentRoundPairings, casterPoints, casterNotesPath, playerRounds, deckCardWidth,
  featuredPhase, FEATURED_SECONDS, FEATURED_FADE_MS, CLEAR_FEATURED_PATCH, deckText, buildMatchupsSnapshot, SLOT_OFF, uploadedDecklist,
} from '../streamOverlay'

const row = (overrides = {}) => ({
  id: 't1', name: 'Table 1', mode: 'live', theme_fill: '#17171a', theme_accent: '#b5832a', theme_banner: '', event_name: 'Open', event_logo_url: '', sponsor_logo_url: '', sponsor2_logo_url: 'https://x/s2.png', round: 'Top 16', note: 'Top 8 at 5pm', deck_shown: 0, player_card: null, card_shown: false, standings: null, standings_shown: false, bracket: null, break_panel: '', meta_text: '', meta_players: null, meta_shown: false, matchups: null, matchups_shown: false, lore_track: false, featured_cards: 'fade', hide_cams: true,
  timer_ends_at: null, timer_remaining_ms: 50 * 60 * 1000, rph_event_id: null,
  p1_name: 'Ryan', p1_record: '5-0-2', p1_inks: ['amethyst', 'emerald'], p1_lore: 12, p1_game_wins: 0, p1_decklist: '4 Elsa', p1_featured: 'Elsa', p1_featured_at: '2026-10-31T12:00:00+00:00',
  p2_name: 'Dylan', p2_record: '5-2-0', p2_inks: ['amber'], p2_lore: 7, p2_game_wins: 1, p2_decklist: '', p2_featured: '', p2_featured_at: null,
  ...overrides,
})

describe('streamOverlay row mapping', () => {
  it('turns a row into the render shape, parsing the clock target', () => {
    const s = rowToState(row({ timer_ends_at: '2026-05-24T23:38:39+00:00' }))
    expect(s.timerEndsAt).toBe(Date.parse('2026-05-24T23:38:39+00:00'))
    expect(s.players[0]).toEqual({ name: 'Ryan', record: '5-0-2', inks: ['amethyst', 'emerald'], lore: 12, gameWins: 0, decklist: '4 Elsa', featured: 'Elsa', featuredAt: Date.parse('2026-10-31T12:00:00+00:00') })
    expect(s.players[1].featuredAt).toBeNull()
    expect(s.featuredCards).toBe('fade')
    expect(s.hideCams).toBe(true)
    expect(s.deckShown).toBe(0)
    expect(s.playerCard).toBeNull()
    expect(s.cardShown).toBe(false)
    expect(s.breakPanel).toBe('')
    expect(s.players[1].gameWins).toBe(1)
    expect(s.note).toBe('Top 8 at 5pm')
    expect(rowToState(row()).timerEndsAt).toBeNull()
    expect(rowToState(row()).sponsor2LogoUrl).toBe('https://x/s2.png')
  })

  it('maps operator hotkeys, and ignores them while typing or with a modifier held', () => {
    const key = (k, extra = {}) => ({ key: k, target: { tagName: 'BODY' }, ...extra })
    expect(hotkeyAction(key('q'))).toEqual({ side: 1, field: 'lore', delta: 1 })
    expect(hotkeyAction(key('S'))).toEqual({ side: 1, field: 'game_wins', delta: -1 })
    expect(hotkeyAction(key('k'))).toEqual({ side: 2, field: 'lore', delta: -1 })
    expect(hotkeyAction(key('o'))).toEqual({ side: 2, field: 'game_wins', delta: 1 })
    expect(hotkeyAction(key('b'))).toEqual({ toggleMode: true })
    expect(hotkeyAction(key('2'))).toEqual({ toggleDeck: 2 })
    expect(hotkeyAction(key('3'))).toEqual({ toggleCard: true })
    expect(hotkeyAction(key('5'))).toEqual({ toggleMatchups: true })
    expect(hotkeyAction(key('6'))).toEqual({ toggleStandings: true })
    expect(hotkeyAction(key('N'))).toEqual({ nextGame: true })
    expect(hotkeyAction(key('X'))).toEqual({ clearFeatured: true })
    expect(hotkeyAction(key('z'))).toBeNull()
    expect(hotkeyAction(key('q', { ctrlKey: true }))).toBeNull()
    expect(hotkeyAction(key('q', { target: { tagName: 'INPUT' } }))).toBeNull()
    expect(hotkeyAction(key('q', { target: { tagName: 'DIV', isContentEditable: true } }))).toBeNull()
  })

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

  it('clears the pairing but keeps the event setup', () => {
    const p = clearTablePatch()
    expect(p).toMatchObject({ p1_name: '', p2_name: '', p1_inks: [], p2_lore: 0, p1_game_wins: 0, p2_decklist: '', p1_featured: '', p2_featured_at: null, ...SLOT_OFF, player_card: null, mode: 'live', standings: null, bracket: null, matchups: null, break_panel: '' })
    for (const kept of ['event_name', 'event_logo_url', 'sponsor_logo_url', 'sponsor2_logo_url', 'theme_fill', 'theme_accent', 'theme_banner', 'timer_ends_at', 'timer_remaining_ms', 'rph_event_id', 'round', 'note', 'lore_track', 'featured_cards', 'hide_cams']) expect(p).not.toHaveProperty(kept)
  })

  it('writes a published Play Hub deck into the pairing as decklist text', () => {
    expect(deckText([{ name: 'Elsa - Snow Queen', count: 4 }, { name: 'Be Prepared', count: 2 }])).toBe('4 Elsa - Snow Queen\n2 Be Prepared')
    const players = [{ name: 'A', record: '1-0', inks: [] }, { name: 'B', record: '0-1', inks: [] }]
    expect(featureMatchPatch({ eventName: 'E', round: 'Round 2', players, timer: null, rphEventId: '1', decklists: ['4 Elsa', ''] })).toMatchObject({ p1_decklist: '4 Elsa', p2_decklist: '' })
    expect(featureMatchPatch({ eventName: 'E', round: 'Round 2', players, timer: null, rphEventId: '1' })).toMatchObject({ p1_decklist: '', p2_decklist: '' })
  })

  it('snapshots ink pair vs ink pair records, most played pairs first, null where pairs never met', () => {
    const rel = (id, inks) => ({ player: { id }, user_event_status: { deck_descriptor_label: { parts: [{ value: inks }] } } })
    const m = (a, b, winner, draw = false) => ({ player_match_relationships: [a, b], winning_player: winner, match_is_intentional_draw: false, match_is_unintentional_draw: draw })
    const es1 = rel(1, 'emerald,steel'), es2 = rel(2, 'steel,emerald'), as = rel(3, 'amber,sapphire'), ra = rel(4, 'ruby,amethyst')
    const snap = buildMatchupsSnapshot([m(es1, as, 1), m(es2, as, null, true), m(es1, es2, 2), m(es1, ra, null)], { activePhaseType: 'SWISS', activeRoundNumber: 3 })
    expect(snap.round).toBe('Round 3')
    expect(snap.pairs.map(p => p.inks.join('/'))).toEqual(['emerald/steel', 'amber/sapphire', 'amethyst/ruby'])
    expect(snap.pairs[0]).toMatchObject({ players: 2, wins: 1, losses: 0, draws: 1 })
    expect(snap.cells[0][1]).toEqual({ wins: 1, losses: 0, draws: 1 })
    expect(snap.cells[1][0]).toEqual({ wins: 0, losses: 1, draws: 1 })
    expect(snap.cells[0][0]).toEqual({ wins: 0, losses: 1, draws: 0 }) // a mirror counts once
    expect(snap.cells[0][2]).toBeNull()
    expect(buildMatchupsSnapshot([], { activePhaseType: 'SWISS', activeRoundNumber: 1 })).toBeNull()
  })

  it('captions the round: the elimination phase in top cut, else Round N', () => {
    expect(roundLabel({ isElimination: false, currentRoundNumber: 4, eliminationPhaseNames: ['Top 8'] })).toBe('Round 4')
    expect(roundLabel({ isElimination: true, currentRoundNumber: 9, currentRoundPlayers: 16 })).toBe('Top 16')
    expect(activeRoundLabel({ activePhaseType: 'SWISS', activePhaseName: 'Swiss', activeRoundNumber: 7 })).toBe('Round 7')
    expect(activeRoundLabel({ activePhaseType: 'RANKED_SINGLE_ELIMINATION', activePhaseName: 'Phase 2', activeRoundNumber: 12, activeRoundPlayers: 2 })).toBe('Finals')
  })

  it('lists the current round\'s pairings in table order with records and inks, byes left out', () => {
    const rel = (order, id, inks) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id, deck_descriptor_label: inks ? { parts: [{ value: inks }] } : null } })
    const matches = [
      { id: 'm2', table_number: 2, player_match_relationships: [rel(2, 'Di'), rel(1, 'Cy')] },
      { id: 'm1', table_number: 1, player_match_relationships: [rel(1, 'Ann', 'steel,emerald'), rel(2, 'Bo')] },
      { id: 'bye', table_number: null, match_is_bye: true, player_match_relationships: [rel(1, 'Ed')] },
    ]
    const standings = [{ player: { id: 'Ann' }, record: '3-0-0' }, { player: { id: 'Bo' }, record: '2-1-0' }, { player: { id: 'Cy' }, record: '2-1-0' }]
    expect(currentRoundPairings(matches, standings)).toEqual([
      { id: 'm1', table: 1, players: [{ id: 'Ann', name: 'Ann', record: '3-0-0', inks: ['emerald', 'steel'] }, { id: 'Bo', name: 'Bo', record: '2-1-0', inks: [] }] },
      { id: 'm2', table: 2, players: [{ id: 'Cy', name: 'Cy', record: '2-1-0', inks: [] }, { id: 'Di', name: 'Di', record: '', inks: [] }] },
    ])
  })

  it('snapshots the top of the standings with the round', () => {
    const entry = (rank, name, record, pts) => ({ rank, record, match_points: pts, player: { id: name, best_identifier: name }, user_event_status: { best_identifier: name } })
    const standings = [entry(3, 'Cy', '2-1-0', 6), entry(1, 'Ann', '3-0-0', 9), entry(2, 'Bo', '2-0-1', 7), { rank: null, player: { id: 'x' }, user_event_status: { best_identifier: 'Dropped' } }]
    const snap = buildStandingsSnapshot(standings, { isElimination: false, currentRoundNumber: 3 })
    expect(snap.round).toBe('Round 3')
    expect(snap.players).toBe(4)
    expect(snap.rows.map(r => [r.rank, r.name, r.record, r.points])).toEqual([[1, 'Ann', '3-0-0', 9], [2, 'Bo', '2-0-1', 7], [3, 'Cy', '2-1-0', 6]])
    expect(buildStandingsSnapshot([], { isElimination: true, currentRoundPlayers: 8, currentRoundNumber: 9 }).round).toBe('Top 8')
  })

  it('snapshots the top-cut bracket in table order with winners and scores', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const m = (round, table, a, b, winner, extra = {}) => ({ phase_name: 'Top 4', round_number: round, table_number: table, player_match_relationships: [rel(2, b), rel(1, a)], winning_player: winner, games_won_by_winner: winner ? 2 : null, games_won_by_loser: winner ? 1 : null, ...extra })
    const matches = [
      m(10, 2, 'Cy', 'Di', 'Di'), m(10, 1, 'Ann', 'Bo', 'Ann'),
      m(11, 1, 'Ann', 'Di', null),
      { phase_name: 'Day 1 Swiss', round_number: 1, table_number: 1, player_match_relationships: [rel(1, 'Ann'), rel(2, 'Bo')], winning_player: 'Bo' },
    ]
    const snap = buildBracketSnapshot(matches, ['Top 4'])
    expect(snap.rounds.map(r => r.label)).toEqual(['Semifinals', 'Final'])
    expect(snap.rounds[0].matches.map(x => [x.p1, x.p2, x.winner, x.score])).toEqual([['Ann', 'Bo', 0, '2-1'], ['Cy', 'Di', 1, '2-1']])
    expect(snap.rounds[1].matches[0]).toEqual({ p1: 'Ann', p2: 'Di', winner: null, score: null, bye: false })
  })

  it('snapshots the active round\'s results in table order', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const matches = [
      { table_number: 2, status: 'IN_PROGRESS', player_match_relationships: [rel(1, 'Cy'), rel(2, 'Di')], winning_player: null },
      { table_number: 1, status: 'COMPLETE', player_match_relationships: [rel(2, 'Bo'), rel(1, 'Ann')], winning_player: 'Bo', games_won_by_winner: 2, games_won_by_loser: 0 },
      { table_number: 3, status: 'COMPLETE', match_is_bye: true, player_match_relationships: [rel(1, 'Ed')], winning_player: 'Ed' },
    ]
    const snap = buildResultsSnapshot(matches, { activePhaseType: 'SWISS', activeRoundNumber: 4 })
    expect(snap.round).toBe('Round 4')
    expect(snap.matches.map(m => [m.table, m.p1, m.p2, m.winner, m.score, m.done, m.bye])).toEqual([
      [1, 'Ann', 'Bo', 1, '2-0', true, false],
      [2, 'Cy', 'Di', null, null, false, false],
      [3, 'Ed', null, 0, null, true, true],
    ])
  })

  it('picks the most recently reported result for the ticker, skipping byes and open matches', () => {
    const rel = (order, id) => ({ player_order: order, player: { id, best_identifier: id }, user_event_status: { best_identifier: id } })
    const matches = [
      { table_number: 1, status: 'COMPLETE', updated_at: '2026-08-26T19:11:10+00:00', player_match_relationships: [rel(1, 'Ann'), rel(2, 'Bo')], winning_player: 'Bo', games_won_by_winner: 2, games_won_by_loser: 1 },
      { table_number: 2, status: 'COMPLETE', updated_at: '2026-08-26T19:29:47+00:00', player_match_relationships: [rel(1, 'Cy'), rel(2, 'Di')], winning_player: 'Cy', games_won_by_winner: 2, games_won_by_loser: 0 },
      { table_number: 3, status: 'IN_PROGRESS', updated_at: '2026-08-26T19:40:00+00:00', player_match_relationships: [rel(1, 'Ed'), rel(2, 'Fy')], winning_player: null },
      { table_number: 4, status: 'COMPLETE', updated_at: '2026-08-26T19:45:00+00:00', match_is_bye: true, player_match_relationships: [rel(1, 'Gu')], winning_player: 'Gu' },
    ]
    const snap = buildResultsSnapshot(matches, { activePhaseType: 'SWISS', activeRoundNumber: 2 })
    expect(snap.matches[0].reportedAt).toBe('2026-08-26T19:11:10+00:00')
    expect(snap.matches[2].reportedAt).toBeNull()
    const latest = latestResult(snap)
    expect(latest.table).toBe(2)
    expect(resultLine(latest)).toEqual({ first: 'Cy', verb: 'beat', second: 'Di', score: '2-0' })
    expect(resultLine(snap.matches[0])).toEqual({ first: 'Bo', verb: 'beat', second: 'Ann', score: '2-1' })
    expect(resultLine({ p1: 'Ed', p2: 'Fy', winner: null, score: null })).toEqual({ first: 'Ed', verb: 'drew with', second: 'Fy', score: null })
    expect(latestResult(null)).toBeNull()
    expect(latestResult({ round: 'Round 1', matches: [snap.matches[2]] })).toBeNull()
  })

  it('parses the metagame text as counts or percentages', () => {
    expect(parseMeta('Emerald/Steel Midrange 7\nAmber/Sapphire Detectives: 5\n\nno number here\nOther 2')).toEqual({
      entries: [{ name: 'Emerald/Steel Midrange', value: 7 }, { name: 'Amber/Sapphire Detectives', value: 5 }, { name: 'Other', value: 2 }], percent: false,
    })
    expect(parseMeta('Ruby/Sapphire Pawpsicle 28%\nAmber/Steel Songs 12.5 %').percent).toBe(true)
    expect(metaInks('Emerald/Steel Midrange')).toEqual(['emerald', 'steel'])
    expect(metaInks('Amber Steel Songs')).toEqual(['amber', 'steel'])
    expect(metaInks('Pawpsicle')).toEqual([])
  })

  it('groups the lines into ink pairs, folding small pairs into Other only in a big room', () => {
    const small = metaSlices('Amber/Sapphire Detectives 3\nEmerald/Steel Midrange 4\nEmerald/Steel Touch Paradise 3\nSteel/Emerald Songs 1\nRuby/Amethyst Tempo 1', null)
    expect(small.players).toBe(12)
    expect(small.slices.map(s => [s.name, s.count, Math.round(s.share * 100), s.inks])).toEqual([
      ['Emerald / Steel', 8, 67, ['emerald', 'steel']], ['Amber / Sapphire', 3, 25, ['amber', 'sapphire']], ['Ruby / Amethyst', 1, 8, ['ruby', 'amethyst']],
    ])
    const big = metaSlices('Emerald/Steel Midrange 40\nAmber/Sapphire Detectives 15\nRuby/Amethyst Tempo 2\nPawpsicle 3', null)
    expect(big.players).toBe(60)
    expect(big.slices.map(s => [s.name, s.count])).toEqual([['Emerald / Steel', 40], ['Amber / Sapphire', 15], ['Other', 5]])
    expect(big.slices[2].inks).toEqual([])
    const pct = metaSlices('Emerald/Steel Midrange 40%\nAmber/Sapphire Detectives 35%', 120)
    expect(pct.players).toBe(120)
    expect(pct.slices.map(s => [s.name, s.count, s.share])).toEqual([['Emerald / Steel', null, 0.4], ['Amber / Sapphire', null, 0.35], ['Other', null, 0.25]])
    expect(metaSlices('', null)).toBeNull()
  })

  it('swaps the player card with the sides', () => {
    const card = { players: [{ eventsPlayed: 1 }, { eventsPlayed: 2 }], headToHead: { wins: [2, 1], draws: 0, matches: [{ winner: 0 }, { winner: null }] } }
    const p = swapSidesPatch(row({ player_card: card }))
    expect(p.player_card.players.map(x => x.eventsPlayed)).toEqual([2, 1])
    expect(p.player_card.headToHead.wins).toEqual([1, 2])
    expect(p.player_card.headToHead.matches.map(m => m.winner)).toEqual([1, null])
    expect(swapSidesPatch(row()).player_card).toBeNull()
  })

  it('lists a deck\'s two inks from its matched cards, most copies first', () => {
    const entries = [
      { count: 4, card: { color: 'Steel' } },
      { count: 4, card: { colors: ['Amethyst', 'Steel'] } },
      { count: 2, card: { color: 'Amethyst' } },
      { count: 1, card: { color: 'Ruby' } },
    ]
    // A Lorcana deck has at most two inks; a third can only be a stray
    // line in the paste and must never reach the overlay.
    expect(deckInks(entries)).toEqual(['steel', 'amethyst'])
    expect(deckInks([])).toEqual([])
  })

  it('steps a name down a size class as it outgrows the slot', () => {
    const sizes = [['text-4xl', 13], ['text-3xl', 17], ['text-2xl', 22]]
    expect(nameSizeClass('Ryan', sizes)).toBe('text-4xl')
    expect(nameSizeClass('Jonathan Reyes', sizes)).toBe('text-3xl')
    expect(nameSizeClass('Christopher Lee', sizes)).toBe('text-3xl')
    expect(nameSizeClass('Christopher Montgomery', sizes)).toBe('text-2xl')
    expect(nameSizeClass('Maximilian Featherstonehaugh', sizes)).toBe('text-2xl')
  })

  it('names the winner only once a side reaches the match win count', () => {
    expect(winnerIndex(rowToState(row()).players)).toBeNull()
    expect(winnerIndex(rowToState(row({ p2_game_wins: 2 })).players)).toBe(1)
    expect(winnerIndex(rowToState(row({ p1_game_wins: 2, p2_game_wins: 1 })).players)).toBe(0)
    expect(rowToState(row({ mode: 'break' })).mode).toBe('break')
  })

  it('headlines the break screen from the score alone', () => {
    const fresh = rowToState(row({ p1_game_wins: 0, p2_game_wins: 0 })).players
    expect(breakHeadline(fresh)).toEqual({ label: 'Next match', score: null, winner: null })
    const decided = rowToState(row({ p1_game_wins: 1, p2_game_wins: 2 })).players
    expect(breakHeadline(decided)).toEqual({ label: 'Final', score: '1-2', winner: 1 })
    const midway = rowToState(row({ p1_game_wins: 1, p2_game_wins: 0 })).players
    expect(breakHeadline(midway)).toEqual({ label: 'Match in progress', score: '1-0', winner: null })
  })

  it('derives the text color from the fill, and carries the theme on the state', () => {
    expect(themeTextColor(DEFAULT_THEME.fill)).toBe('#f2f1ee')
    expect(themeTextColor('#b00020')).toBe('#f2f1ee')
    expect(themeTextColor('#ffffff')).toBe('#17171a')
    expect(themeTextColor('#f5e6b3')).toBe('#17171a')
    expect(rowToState(row({ theme_fill: '#17171a', theme_banner: '#f5e6b3', theme_accent: '#b00020' })).theme)
      .toEqual({ fill: '#17171a', banner: '#f5e6b3', accent: '#b00020', text: '#f2f1ee', bannerText: '#17171a' })
    expect(rowToState(row({ theme_fill: '#ffffff' })).theme).toMatchObject({ banner: '#ffffff', bannerText: '#17171a' })
  })

  it('swaps every per-side column, and a shown deck follows its player', () => {
    const p = swapSidesPatch(row({ deck_shown: 1 }))
    expect(p.deck_shown).toBe(2)
    expect(swapSidesPatch(row()).deck_shown).toBe(0)
    expect(p.p1_decklist).toBe('')
    expect(p.p2_decklist).toBe('4 Elsa')
    expect(p.p1_name).toBe('Dylan')
    expect(p.p2_name).toBe('Ryan')
    expect(p.p1_inks).toEqual(['amber'])
    expect(p.p2_lore).toBe(12)
    expect(p.p1_game_wins).toBe(1)
    expect(p.p2_featured).toBe('Elsa')
    expect(p.p2_featured_at).toBe('2026-10-31T12:00:00+00:00')
    expect(p.p1_featured_at).toBeNull()
  })
})

describe('streamOverlay timer', () => {
  it('starts from the paused remainder and counts down against wall time', () => {
    const paused = rowToState(row())
    expect(timerRemainingMs(paused, 123)).toBe(50 * 60 * 1000)
    const patch = startTimer(paused, 1000)
    expect(patch.timer_ends_at).toBe(new Date(1000 + 50 * 60 * 1000).toISOString())
    const running = rowToState(row(patch))
    expect(timerRemainingMs(running, 1000 + 60 * 1000)).toBe(49 * 60 * 1000)
  })

  it('pauses by freezing the remainder, and never goes below zero', () => {
    const running = rowToState(row(startTimer(rowToState(row(resetTimer(1))), 0)))
    const paused = pauseTimer(running, 20 * 1000)
    expect(paused).toEqual({ timer_ends_at: null, timer_remaining_ms: 40 * 1000 })
    expect(timerRemainingMs(running, 5 * 60 * 1000)).toBe(0)
  })

  it('start and pause are no-ops when already in that state', () => {
    const paused = rowToState(row())
    expect(pauseTimer(paused)).toBeNull()
    const running = rowToState(row(startTimer(paused, 0)))
    expect(startTimer(running, 99)).toBeNull()
  })

  it('formats the clock like a tournament stream', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(59 * 1000 + 1)).toBe('1:00')
    expect(formatClock(37 * 60 * 1000 + 48 * 1000)).toBe('37:48')
    expect(formatClock(60 * 60 * 1000)).toBe('1:00:00')
  })
})

describe('streamOverlay RPH', () => {
  it('maps a running RPH clock to a wall-time target', () => {
    const t = timerFromRph({ timerEndDatetime: '2026-05-24T23:38:39+00:00', timerIsRunning: true, timerPausedAtDatetime: null })
    expect(t).toEqual({ timerEndsAt: Date.parse('2026-05-24T23:38:39+00:00'), timerRemainingMs: 0 })
    expect(timerPatch(t).timer_ends_at).toBe('2026-05-24T23:38:39.000Z')
  })

  it('maps a paused RPH clock to its remainder, and no clock to no patch', () => {
    expect(rphClockPatch({
      timerEndDatetime: '2026-05-24T23:38:39+00:00', timerIsRunning: false, timerPausedAtDatetime: '2026-05-24T22:28:39+00:00',
    })).toEqual({ timer_ends_at: null, timer_remaining_ms: 70 * 60 * 1000 })
    expect(rphClockPatch({ timerEndDatetime: null, timerIsRunning: false, timerPausedAtDatetime: null })).toBeNull()
  })

  it('follows the linked event\'s active round on each poll, and leaves the round alone before the event starts', () => {
    expect(rphRoundPatch({ activeRoundId: 'r2', activePhaseType: 'SWISS', activePhaseName: 'Phase 1', activeRoundNumber: 2 })).toEqual({ round: 'Round 2' })
    expect(rphRoundPatch({ activeRoundId: 'r9', activePhaseType: 'RANKED_SINGLE_ELIMINATION', activePhaseName: 'Phase 2', activeRoundNumber: 1, activeRoundPlayers: 4 })).toEqual({ round: 'Top 4' })
    expect(rphRoundPatch({ activeRoundId: null, activePhaseType: null, activePhaseName: null, activeRoundNumber: null })).toBeNull()
  })

  it('builds the feature-match patch: names, records, event, round, clock, link; scores reset; inks from RPH or cleared', () => {
    const p = featureMatchPatch({
      eventName: 'Open', round: 'Top 16', rphEventId: 528227,
      players: [{ name: 'Ryan', record: '5-2-0', inks: ['amber', 'steel'] }, { name: 'Dylan', record: '5-0-2' }],
      timer: { timerEndsAt: null, timerRemainingMs: 70 * 60 * 1000 },
    })
    expect(p).toEqual({
      timer_ends_at: null, timer_remaining_ms: 70 * 60 * 1000, rph_event_id: 528227, event_name: 'Open', round: 'Top 16',
      p1_name: 'Ryan', p1_record: '5-2-0', p1_inks: ['amber', 'steel'], p1_lore: 0, p1_game_wins: 0, p1_decklist: '', p1_featured: '', p1_featured_at: null,
      p2_name: 'Dylan', p2_record: '5-0-2', p2_inks: [], p2_lore: 0, p2_game_wins: 0, p2_decklist: '', p2_featured: '', p2_featured_at: null,
      deck_shown: 0, player_card: null, card_shown: false,
    })
    expect(featureMatchPatch({ eventName: '', round: '', rphEventId: 1, players: [{ name: 'A', record: '' }, { name: 'B', record: '' }], timer: null }))
      .not.toHaveProperty('timer_ends_at')
  })
})

describe('streamOverlay deck grid', () => {
  it('sizes cards as large as fits the whole deck', () => {
    // 20 cards in 1160×770: 7 columns of 3 rows, width-bound at 158px (6 columns need 4 rows of 134px).
    expect(deckCardWidth(20, 1160, 770, 8)).toBe(158)
    // A single card is bound by the box height, not the width.
    expect(deckCardWidth(1, 1160, 770, 8)).toBe(551)
  })
})

describe('streamOverlay featured cards', () => {
  const at = Date.parse('2026-10-31T12:00:00Z')
  const sec = n => at + n * 1000

  it('shows a fading card for FEATURED_SECONDS, fading over the last FEATURED_FADE_MS', () => {
    expect(FEATURED_SECONDS).toBe(15)
    expect(featuredPhase('fade', 'Elsa', at, sec(0))).toBe('shown')
    expect(featuredPhase('fade', 'Elsa', at, sec(15) - FEATURED_FADE_MS - 1)).toBe('shown')
    expect(featuredPhase('fade', 'Elsa', at, sec(14.75))).toBe('fading')
    expect(featuredPhase('fade', 'Elsa', at, sec(15))).toBe('hidden')
    expect(featuredPhase('fade', 'Elsa', at, sec(600))).toBe('hidden')
  })

  it('keeps a card up in stay mode, and shows nothing when off or with no card', () => {
    expect(featuredPhase('stay', 'Elsa', at, sec(600))).toBe('shown')
    expect(featuredPhase('stay', 'Elsa', null, sec(0))).toBe('shown')
    expect(featuredPhase('off', 'Elsa', at, sec(0))).toBe('hidden')
    expect(featuredPhase('fade', '', at, sec(0))).toBe('hidden')
    expect(featuredPhase('fade', 'Elsa', null, sec(0))).toBe('hidden')
  })

  it('X clears both sides', () => {
    expect(CLEAR_FEATURED_PATCH).toEqual({ p1_featured: '', p1_featured_at: null, p2_featured: '', p2_featured_at: null })
  })
})

describe('streamOverlay caster notes link', () => {
  const rel = (id, name, inks) => ({ player: { id }, user_event_status: { best_identifier: name, ...(inks && { deck_descriptor_label: { parts: [{ value: inks }] } }) } })
  it('carries ids, names, records, deck inks and the event; a side without a deck has no inks', () => {
    const records = { 11: '7-1-0', 22: '6-2-0' }
    const params = new URLSearchParams(casterNotesPath(rel(11, 'Ryan', 'ruby,amber'), rel(22, 'Dylan & Co'), id => records[id], 'Open', '1254364').split('?')[1])
    expect(Object.fromEntries(params)).toEqual({ p1: '11', n1: 'Ryan', r1: '7-1-0', i1: 'amber,ruby', p2: '22', n2: 'Dylan & Co', r2: '6-2-0', i2: '', event: 'Open', eid: '1254364' })
  })
  it('carries each side\'s Play Hub deck id when given, leaving out a side without one', () => {
    const params = new URLSearchParams(casterNotesPath(rel(11, 'Ryan'), rel(22, 'Dylan'), () => '', 'Worlds', '1294131', ['deck-a', undefined]).split('?')[1])
    expect(params.get('d1')).toBe('deck-a')
    expect(params.has('d2')).toBe(false)
  })
  it('lists one player\'s rounds with the opponent, their inks, result and score from the player\'s side', () => {
    const match = (round, a, b, o = {}) => ({ round_number: round, status: 'COMPLETE', player_match_relationships: [a, b].filter(Boolean), ...o })
    const matches = [
      match(1, rel(11, 'Ryan'), null, { match_is_bye: true }),
      match(2, rel(11, 'Ryan'), rel(22, 'Dylan', 'steel,ruby'), { winning_player: 22, games_won_by_winner: 2, games_won_by_loser: 1 }),
      match(2, rel(33, 'Cara'), rel(44, 'Eli')),
      match(3, rel(55, 'Finn', 'amber'), rel(11, 'Ryan'), { winning_player: 11, games_won_by_winner: 2, games_won_by_loser: 0 }),
      match(4, rel(11, 'Ryan'), rel(66, 'Gus'), { status: 'IN_PROGRESS' }),
    ]
    expect(playerRounds(matches, '11')).toEqual([
      { round: 1, result: 'BYE', score: '', opponent: 'BYE', inks: [] },
      { round: 2, result: 'LOSS', score: '1-2', opponent: 'Dylan', inks: ['ruby', 'steel'] },
      { round: 3, result: 'WIN', score: '2-0', opponent: 'Finn', inks: ['amber'] },
      { round: 4, result: 'IN PROGRESS', score: '—', opponent: 'Gus', inks: [] },
    ])
  })
})

describe('uploadedDecklist', () => {
  const room = { event: 'Collector Store CCQ', decks: [
    { player: 'Patriofelis', list: '4 Tod - All Alone' },
    { player: 'TSD_\uFFFD\uFFFDBigDaddy\uFFFD\uFFFD', list: '4 Rafiki - Mystical Fighter' },
    { player: 'Twin', list: '1 A' }, { player: 'Twin', list: '1 B' },
  ] }

  it("gives the picked player's list, an emoji name matched through the PDF's placeholders", () => {
    expect(uploadedDecklist(room, 'Collector Store CCQ', 'Patriofelis')).toBe('4 Tod - All Alone')
    expect(uploadedDecklist(room, 'Collector Store CCQ', 'TSD_✨️BigDaddy✨️')).toBe('4 Rafiki - Mystical Fighter')
  })

  it('gives nothing for a player without a deck, a name two decks share, another event or no upload', () => {
    expect(uploadedDecklist(room, 'Collector Store CCQ', 'Nobody')).toBe('')
    expect(uploadedDecklist(room, 'Collector Store CCQ', 'Twin')).toBe('')
    expect(uploadedDecklist(room, 'Another Store CCQ', 'Patriofelis')).toBe('')
    expect(uploadedDecklist(null, 'Collector Store CCQ', 'Patriofelis')).toBe('')
  })

  it('matches an event name the PDF cut short', () => {
    expect(uploadedDecklist({ ...room, event: 'Collector Sto…' }, 'Collector Store CCQ', 'Patriofelis')).toBe('4 Tod - All Alone')
  })
})
