import { describe, it, expect } from 'vitest'
import { pairAbbr, pairName, eventLine, cellFill, shareFilename, archetypeShortName } from '../tournamentLookupShareImage'

describe('tournamentLookupShareImage helpers', () => {
  it('names pairs for headers and rows', () => {
    expect(pairAbbr(['amber', 'emerald'])).toBe('AMB/EME')
    expect(pairName(['emerald', 'steel'])).toBe('EMERALD / STEEL')
  })

  it('names the file after the event', () => {
    expect(shareFilename({ eventName: 'DLC London: Main Event 1' }, 'teams')).toBe('dlc-london-main-event-1-teams.png')
  })

  it('builds the event line: format, players, how far the data runs', () => {
    expect(eventLine({ gameplayFormat: 'Core Constructed', startingPlayerCount: 1633, activePhaseType: 'SWISS', activeRoundNumber: 6 }))
      .toBe('Core Constructed · 1,633 players · Through Round 6')
    expect(eventLine({ gameplayFormat: null, startingPlayerCount: 64, activePhaseType: 'RANKED_SINGLE_ELIMINATION', activePhaseName: 'Phase 2', activeRoundPlayers: 8 }))
      .toBe('64 players · Through Top 8')
    expect(eventLine({ gameplayFormat: 'Core Constructed', startingPlayerCount: 1633, activePhaseType: 'SWISS', activeRoundNumber: 7 }, 'Standings after Round 6'))
      .toBe('Core Constructed · 1,633 players · Standings after Round 6')
  })

  it('colors cells red below even, green above, saturating at 25 points', () => {
    expect(cellFill(50)).toBe(cellFill(50.0))
    const [r30, g30] = cellFill(30).match(/\d+/g).map(Number)
    const [r70, g70] = cellFill(70).match(/\d+/g).map(Number)
    expect(r30).toBeGreaterThan(g30)
    expect(g70).toBeGreaterThan(r70)
    expect(cellFill(0)).toBe(cellFill(25))
    expect(cellFill(100)).toBe(cellFill(75))
  })
})

describe('archetypeShortName', () => {
  it('drops the leading ink pair the icons already show', () => {
    expect(archetypeShortName('Amber/Sapphire Detectives', ['amber', 'sapphire'])).toBe('Detectives')
    expect(archetypeShortName('Emerald/Ruby Ruby R.E.D.', ['emerald', 'ruby'])).toBe('Ruby R.E.D.')
  })
  it('keeps a name that does not start with the deck\'s inks', () => {
    expect(archetypeShortName('Steelsong', ['amber', 'steel'])).toBe('Steelsong')
  })
})
