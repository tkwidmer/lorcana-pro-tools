import { describe, it, expect } from 'vitest'
import { inksWidth, pct, winRateColor, pairAbbr, pairName, shareFilename, eventLine, cellFill } from '../tournamentShareParts'
import * as lookup from '../tournamentLookupShareImage'
import { archetypeShortName, formatShareFilename } from '../worldsShareImage'
import { WIN, LOSS, PAPER, MUTED } from '../shareBrand'

describe('inksWidth', () => {
  it('makes room for two icons at least, 4 apart', () => {
    expect(inksWidth([], 30)).toBe(68)
    expect(inksWidth([{ inks: ['amber'] }], 30)).toBe(68)
  })
  it('widens to the row with the most inks', () => {
    expect(inksWidth([{ inks: ['amber', 'steel'] }, { inks: ['amber', 'ruby', 'steel'] }], 26)).toBe(90)
  })
})

describe('pct', () => {
  it('writes one decimal, or the digits asked for', () => {
    expect(pct(52.345)).toBe('52.3%')
    expect(pct(0)).toBe('0.0%')
    expect(pct(52.345, 0)).toBe('52%')
  })
  it('dashes a missing value', () => {
    expect(pct(null)).toBe('—')
    expect(pct(undefined)).toBe('—')
  })
})

describe('winRateColor', () => {
  it('is green from 52, red to 48, plain between and muted with no rate', () => {
    expect(winRateColor(52)).toBe(WIN)
    expect(winRateColor(51.9)).toBe(PAPER)
    expect(winRateColor(48.1)).toBe(PAPER)
    expect(winRateColor(48)).toBe(LOSS)
    expect(winRateColor(null)).toBe(MUTED)
  })
})

describe('tournamentLookupShareImage', () => {
  it('still exports the helpers its importers read', () => {
    expect(lookup.pairAbbr).toBe(pairAbbr)
    expect(lookup.pairName).toBe(pairName)
    expect(lookup.shareFilename).toBe(shareFilename)
    expect(lookup.eventLine).toBe(eventLine)
    expect(lookup.cellFill).toBe(cellFill)
    expect(lookup.archetypeShortName).toBe(archetypeShortName)
    for (const name of ['renderMetaShareImage', 'renderMatchupShareImage', 'renderTeamsShareImage', 'renderBestOfShareImage', 'renderConversionShareImage']) {
      expect(typeof lookup[name]).toBe('function')
    }
  })
})

describe('worldsShareImage helpers', () => {
  it('puts the format in the file name', () => {
    const structure = { eventName: 'Disney Lorcana World Championship', gameplayFormat: 'Super Sealed' }
    expect(formatShareFilename(structure, 'field')).toBe('disney-lorcana-world-championship-super-sealed-field.png')
    expect(formatShareFilename({ ...structure, gameplayFormat: 'Core' }, 'archetype-matchups')).toBe('disney-lorcana-world-championship-core-archetype-matchups.png')
  })
  it('drops the ink pair an archetype name leads with', () => {
    expect(archetypeShortName('Amber/Sapphire Detectives', ['amber', 'sapphire'])).toBe('Detectives')
    expect(archetypeShortName('Ruby/Steel Aggro', ['amber', 'sapphire'])).toBe('Ruby/Steel Aggro')
  })
})
