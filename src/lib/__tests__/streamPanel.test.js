import { describe, it, expect } from 'vitest'
import { slotTogglePatch, hotkeyPatch, breakPanelOptions, linkedEventLine, tableLinks, decklistStatus } from '../streamPanel'
import { HOTKEYS, SLOT_OFF } from '../streamOverlay'
import { buildCardIndex } from '../cardAnalysis'

const row = (overrides = {}) => ({
  id: 't1', controller_key: 'k1', mode: 'live', deck_shown: 0, card_shown: false, meta_shown: false, matchups_shown: false, standings_shown: false,
  player_card: null, standings: null, bracket: null, matchups: null, meta_text: '', meta_players: null, break_panel: '',
  ...overrides,
})

describe('streamPanel slot toggles', () => {
  it('shows one thing over the cam and hides the rest', () => {
    expect(slotTogglePatch(row({ deck_shown: 2 }), 'card_shown')).toEqual({ ...SLOT_OFF, card_shown: true })
    expect(slotTogglePatch(row({ card_shown: true }), 'meta_shown')).toEqual({ ...SLOT_OFF, meta_shown: true })
  })

  it('hides what is showing', () => {
    expect(slotTogglePatch(row({ standings_shown: true }), 'standings_shown')).toEqual(SLOT_OFF)
    expect(slotTogglePatch(row({ matchups_shown: true }), 'matchups_shown')).toEqual(SLOT_OFF)
  })

  it('shows a side\'s deck, swaps to the other side\'s, and hides the one showing', () => {
    expect(slotTogglePatch(row(), 'deck_shown', 1).deck_shown).toBe(1)
    expect(slotTogglePatch(row({ deck_shown: 1 }), 'deck_shown', 2).deck_shown).toBe(2)
    expect(slotTogglePatch(row({ deck_shown: 2, meta_shown: true }), 'deck_shown', 2)).toEqual(SLOT_OFF)
  })
})

describe('streamPanel hotkeys', () => {
  it('B flips Live and Break without touching the slot', () => {
    expect(hotkeyPatch(HOTKEYS.b, row())).toEqual({ mode: 'break' })
    expect(hotkeyPatch(HOTKEYS.b, row({ mode: 'break', card_shown: true }))).toEqual({ mode: 'live' })
  })

  it('1 and 2 toggle that side\'s deck, with or without a decklist', () => {
    expect(hotkeyPatch(HOTKEYS[1], row())).toEqual({ ...SLOT_OFF, deck_shown: 1 })
    expect(hotkeyPatch(HOTKEYS[2], row({ deck_shown: 1 }))).toEqual({ ...SLOT_OFF, deck_shown: 2 })
    expect(hotkeyPatch(HOTKEYS[2], row({ deck_shown: 2 }))).toEqual(SLOT_OFF)
  })

  it('3 to 6 do nothing until the row holds a card, a metagame, matchups or standings', () => {
    for (const key of [3, 4, 5, 6]) expect(hotkeyPatch(HOTKEYS[key], row())).toBeNull()
    expect(hotkeyPatch(HOTKEYS[4], row({ meta_text: 'no number here' }))).toBeNull()
    const held = row({ player_card: {}, meta_text: 'Amber/Steel 4', matchups: {}, standings: {}, deck_shown: 1 })
    expect(hotkeyPatch(HOTKEYS[3], held)).toEqual({ ...SLOT_OFF, card_shown: true })
    expect(hotkeyPatch(HOTKEYS[4], held)).toEqual({ ...SLOT_OFF, meta_shown: true })
    expect(hotkeyPatch(HOTKEYS[5], held)).toEqual({ ...SLOT_OFF, matchups_shown: true })
    expect(hotkeyPatch(HOTKEYS[6], held)).toEqual({ ...SLOT_OFF, standings_shown: true })
    expect(hotkeyPatch(HOTKEYS[6], { ...held, standings_shown: true })).toEqual(SLOT_OFF)
  })

  it('leaves the score, next-game and featured keys to their own calls', () => {
    for (const key of ['q', 's', 'o', 'n', 'x']) expect(hotkeyPatch(HOTKEYS[key], row())).toBeNull()
  })
})

describe('streamPanel card lines', () => {
  it('lists the break screen\'s choices with what the row holds for each', () => {
    expect(breakPanelOptions(row()).map(o => [o.value, o.label, o.available, o.sub])).toEqual([
      ['', 'Pairing', true, ''], ['standings', 'Standings', false, 'none sent'], ['bracket', 'Bracket', false, 'none sent'],
      ['meta', 'Metagame', false, 'nothing typed'], ['matchups', 'Matchups', false, 'none sent'],
    ])
    const held = row({
      standings: { round: 'Round 5', players: 64, rows: [] }, bracket: { phase: 'Top 8', rounds: [{}, {}, {}] },
      meta_text: 'Amber/Steel 4\nSteel/Amber Songs 2\nRuby/Sapphire 3', matchups: { round: 'Round 4', pairs: [{}, {}] },
    })
    expect(breakPanelOptions(held).map(o => [o.available, o.sub])).toEqual([
      [true, ''], [true, 'after Round 5 · 64 players'], [true, 'Top 8 · 3 rounds'], [true, '2 ink pairs'], [true, 'through Round 4 · 2 ink pairs'],
    ])
  })

  it('names the linked event with its active round and field', () => {
    const swiss = { eventName: 'Winter Open', activeRoundId: 9, activePhaseType: 'SWISS', activeRoundNumber: 2, totalSwissRounds: 6, startingPlayerCount: 64 }
    expect(linkedEventLine(swiss)).toBe('Winter Open · Round 2 of 6 · 64 players')
    expect(linkedEventLine({ ...swiss, activeRoundId: null, activePhaseType: null, startingPlayerCount: null })).toBe('Winter Open · Not started · ? players')
    expect(linkedEventLine({ ...swiss, activePhaseType: 'RANKED_SINGLE_ELIMINATION', activeRoundPlayers: 8 })).toBe('Winter Open · Top 8 · 64 players')
  })

  it('builds the table\'s three links, the key only on the controller\'s', () => {
    expect(tableLinks('https://x.test', row())).toEqual({
      overlay: 'https://x.test/stream-overlay/view?table=t1',
      control: 'https://x.test/stream-overlay/control?table=t1&key=k1',
      notes: 'https://x.test/stream-overlay/notes?table=t1',
    })
  })

  it('reports how a pasted decklist matched', () => {
    const cardIndex = buildCardIndex([
      { fullName: 'Elsa - Spirit of Winter', name: 'Elsa', version: 'Spirit of Winter', simpleName: 'elsa spirit of winter' },
      { fullName: 'Let It Go', name: 'Let It Go', simpleName: 'let it go' },
    ])
    expect(decklistStatus('', cardIndex)).toEqual({ hasCards: false, line: 'No decklist' })
    expect(decklistStatus('  \n', cardIndex)).toEqual({ hasCards: false, line: 'No decklist' })
    expect(decklistStatus('4 Elsa - Spirit of Winter\n3 Let It Go', cardIndex)).toEqual({ hasCards: true, line: '7 cards matched' })
    expect(decklistStatus('4 Elsa - Spirit of Winter\n2 Bogus', cardIndex)).toEqual({ hasCards: true, line: '4 cards matched · 1 line not recognised' })
    expect(decklistStatus('2 Bogus\n1 Other Bogus', cardIndex)).toEqual({ hasCards: false, line: '0 cards matched · 2 lines not recognised' })
  })
})
