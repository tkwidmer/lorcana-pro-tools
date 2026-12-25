import { describe, it, expect } from 'vitest'
import {
  rowToState, startTimer, pauseTimer, resetTimer, timerRemainingMs, timerPatch, formatClock,
  timerFromRph, rphClockPatch, rphRoundPatch, featureMatchPatch, swapSidesPatch, winnerIndex, breakHeadline, themeTextColor, DEFAULT_THEME, nameSizeClass, hotkeyAction, deckInks, clearTablePatch, roundLabel, activeRoundLabel, currentRoundPairings, casterNotesPath, playerRounds, deckCardWidth,
  featuredPhase, FEATURED_SECONDS, FEATURED_FADE_MS, CLEAR_FEATURED_PATCH, deckText, SLOT_OFF, uploadedDecklist,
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
