import { describe, it, expect } from 'vitest'
import {
  SIDE_WIDTH, CAM_HEIGHT, TRACK_WIDTH, TRACK_ROW_H, DECK_GRID, themeVars, FALLBACK_THEME, camPanelEdge, deckGridWidth,
  featuredCardOf, metaRowLayout, matchupCellStyle, matchupCellText, MATCHUP_MIN_MATCHES, standingsColumns, bracketLayout, BRACKET_MAX_MATCHES,
} from '../streamView'
import { buildCardIndex } from '../cardAnalysis'
import { FEATURED_SECONDS, FEATURED_FADE_MS } from '../streamOverlay'
import { STANDINGS_ROWS } from '../streamSnapshots'

describe('streamView frame', () => {
  it('measures the 1920×1080 frame: square cam cutout, a 22-row lore track', () => {
    expect([SIDE_WIDTH, CAM_HEIGHT, TRACK_WIDTH]).toEqual([320, 320, 72])
    expect(TRACK_ROW_H * 22).toBeCloseTo(1080)
  })

  it('starts the panels over the cam 40px inside the columns, and inside the lore tracks when on', () => {
    expect(camPanelEdge(false)).toBe(360)
    expect(camPanelEdge(undefined)).toBe(360)
    expect(camPanelEdge(true)).toBe(432)
  })

  it('narrows the deck grid by both lore tracks', () => {
    expect(deckGridWidth(camPanelEdge(false))).toBe(DECK_GRID.width)
    expect(deckGridWidth(camPanelEdge(true))).toBe(DECK_GRID.width - 2 * TRACK_WIDTH)
  })

  it('turns a theme into the frame variables, with the site look as the fallback', () => {
    expect(themeVars({ fill: '#111111', accent: '#222222', text: '#333333', banner: '#444444' })).toEqual({ '--fill': '#111111', '--accent': '#222222', '--on-fill': '#333333' })
    expect(themeVars(FALLBACK_THEME)).toEqual({ '--fill': '#17171a', '--accent': '#b5832a', '--on-fill': '#f2f1ee' })
  })
})

describe('streamView featured card', () => {
  const elsa = { fullName: 'Elsa - Spirit of Winter', name: 'Elsa', version: 'Spirit of Winter', simpleName: 'elsa spirit of winter', type: 'Character' }
  const cardIndex = buildCardIndex([elsa])
  const at = Date.parse('2026-10-31T12:00:00Z')
  const state = (mode, player) => ({ featuredCards: mode, players: [{ decklist: '4 Elsa - Spirit of Winter', featured: 'Elsa - Spirit of Winter', featuredAt: at, ...player }, { decklist: '', featured: '', featuredAt: null }] })

  it('resolves the featured name through that side\'s decklist, with its phase and a key per pick', () => {
    expect(featuredCardOf(state('stay'), 0, cardIndex, at + 60000)).toEqual({ card: elsa, phase: 'shown', key: `Elsa - Spirit of Winter@${at}` })
    expect(featuredCardOf(state('fade'), 0, cardIndex, at + 1000).phase).toBe('shown')
    expect(featuredCardOf(state('fade'), 0, cardIndex, at + FEATURED_SECONDS * 1000 - FEATURED_FADE_MS).phase).toBe('fading')
  })

  it('shows nothing once faded, when off, for the side without one, or for a card edited out of the list', () => {
    expect(featuredCardOf(state('fade'), 0, cardIndex, at + FEATURED_SECONDS * 1000)).toBeNull()
    expect(featuredCardOf(state('off'), 0, cardIndex, at)).toBeNull()
    expect(featuredCardOf(state('stay'), 1, cardIndex, at)).toBeNull()
    expect(featuredCardOf(state('stay', { decklist: '4 Let It Go' }), 0, cardIndex, at)).toBeNull()
    expect(featuredCardOf(state('stay', { featured: 'Anna - Heir to Arendelle' }), 0, cardIndex, at)).toBeNull()
  })
})

describe('streamView panels', () => {
  it('steps the metagame rows down at 7 and 11 pairs', () => {
    expect(metaRowLayout(1)).toEqual({ size: 'text-3xl', rowH: 64, barH: 28, icon: 32 })
    expect(metaRowLayout(6)).toEqual(metaRowLayout(1))
    expect(metaRowLayout(7)).toEqual({ size: 'text-2xl', rowH: 52, barH: 28, icon: 32 })
    expect(metaRowLayout(10)).toEqual(metaRowLayout(7))
    expect(metaRowLayout(11)).toEqual({ size: 'text-xl', rowH: 40, barH: 20, icon: 26 })
  })

  it('colors a matchup cell green from 50% up and red below, full strength 25 points from even', () => {
    expect(matchupCellStyle({ wins: 6, losses: 2, draws: 0 })).toEqual({ backgroundColor: 'rgba(16, 185, 129, 0.75)', opacity: 1 })
    expect(matchupCellStyle({ wins: 9, losses: 0, draws: 0 })).toEqual({ backgroundColor: 'rgba(16, 185, 129, 0.75)', opacity: 1 })
    expect(matchupCellStyle({ wins: 3, losses: 3, draws: 0 })).toEqual({ backgroundColor: 'rgba(16, 185, 129, 0)', opacity: 1 })
    expect(matchupCellStyle({ wins: 3, losses: 5, draws: 0 })).toEqual({ backgroundColor: 'rgba(239, 68, 68, 0.375)', opacity: 1 })
    // Draws count half: 2 wins, 2 draws and 4 losses is 37.5% too.
    expect(matchupCellStyle({ wins: 2, losses: 4, draws: 2 })).toEqual({ backgroundColor: 'rgba(239, 68, 68, 0.375)', opacity: 1 })
  })

  it('fades a cell under the minimum matches, and leaves one with no matches unstyled', () => {
    expect(matchupCellStyle({ wins: 3, losses: 1, draws: 0 }).opacity).toBe(0.45)
    expect(matchupCellStyle({ wins: 0, losses: MATCHUP_MIN_MATCHES, draws: 0 }).opacity).toBe(1)
    expect(matchupCellStyle({ wins: 0, losses: 0, draws: 0 })).toEqual({})
  })

  it('writes a cell as a whole percentage, a dash where the pairs never met or have no matches', () => {
    expect(matchupCellText({ wins: 2, losses: 1, draws: 0 })).toBe('67%')
    expect(matchupCellText({ wins: 0, losses: 3, draws: 0 })).toBe('0%')
    expect(matchupCellText({ wins: 0, losses: 0, draws: 0 })).toBe('–')
    expect(matchupCellText(null)).toBe('–')
  })

  it('splits the top of the standings into two columns, the first taking the odd row', () => {
    const rows = n => ({ rows: Array.from({ length: n }, (_, i) => ({ rank: i + 1 })) })
    const ranks = cols => cols.map(c => c.map(r => r.rank))
    expect(ranks(standingsColumns(rows(5)))).toEqual([[1, 2, 3], [4, 5]])
    expect(ranks(standingsColumns(rows(1)))).toEqual([[1]])
    expect(standingsColumns(rows(0))).toEqual([])
    const full = standingsColumns(rows(40))
    expect(full.map(c => c.length)).toEqual([STANDINGS_ROWS / 2, STANDINGS_ROWS / 2])
    expect(full[1].at(-1).rank).toBe(STANDINGS_ROWS)
  })

  it('opens a bracket at its first round of eight matches or fewer and sizes the boxes to it', () => {
    const round = (label, n) => ({ label, matches: Array.from({ length: n }, () => ({})) })
    const top32 = bracketLayout({ phase: 'Top 32', rounds: [round('Round of 32', 16), round('Round of 16', BRACKET_MAX_MATCHES), round('Quarterfinals', 4)] })
    expect(top32.rounds.map(r => r.label)).toEqual(['Round of 16', 'Quarterfinals'])
    expect([top32.boxH, top32.size]).toEqual([65, 'text-xl'])
    expect(bracketLayout({ rounds: [round('Quarterfinals', 4), round('Semifinals', 2)] })).toMatchObject({ boxH: 96, size: 'text-2xl' })
    expect(bracketLayout({ rounds: [round('Round of 16', 8)] }).boxH).toBe(65)
    expect(bracketLayout({ rounds: [round('Round of 12', 6)] })).toMatchObject({ boxH: 90, size: 'text-2xl' })
    expect(bracketLayout({ rounds: [] })).toEqual({ rounds: [], boxH: 96, size: 'text-2xl' })
  })
})

describe('matchupCellStyle on a pair that never met', () => {
  it('gives no tint instead of throwing', () => {
    expect(matchupCellStyle(null)).toEqual({})
  })
})
