import { describe, it, expect } from 'vitest'
import { resolveScouted, withScoutedInks, scoutedBy, scoutedPlayerCount } from '../scoutedInks'
import { playerInks } from '../tournamentInks'

const row = (user_id, player_id, inks, updated_at) => ({ user_id, player_id, inks, updated_at })
const rel = (id, value) => ({ player: { id }, user_event_status: { deck_descriptor_label: value ? { parts: [{ value }] } : null } })

describe('resolveScouted', () => {
  it('prefers your own pair, then the teammate who saved last', () => {
    const scouted = resolveScouted([
      row('bea', '1', ['ruby'], '2026-12-20T10:00:00Z'),
      row('me', '1', ['amber', 'steel'], '2026-12-20T09:00:00Z'),
      row('bea', '2', ['emerald'], '2026-12-20T09:00:00Z'),
      row('cal', '2', ['ruby', 'sapphire'], '2026-12-20T11:00:00Z'),
    ], 'me', { bea: 'Bea', cal: 'Cal' })
    expect(scouted.get('1')).toEqual({ inks: ['amber', 'steel'], by: 'you' })
    expect(scouted.get('2')).toEqual({ inks: ['ruby', 'sapphire'], by: 'Cal' })
  })
})

describe('withScoutedInks', () => {
  const matches = [{ id: 1, player_match_relationships: [rel(1, 'amethyst,ruby'), rel(2, null)] }, { id: 2, player_match_relationships: [rel(3, null)] }]
  const scouted = new Map([['1', { inks: ['steel'], by: 'you' }], ['2', { inks: ['amber', 'steel'], by: 'Bea' }]])
  const out = withScoutedInks(matches, scouted)

  it('fills a player Play Hub shows no inks for, and leaves Play Hub\'s alone', () => {
    const inks = playerInks(out)
    expect(inks.get('1')).toEqual(['amethyst', 'ruby'])
    expect(inks.get('2')).toEqual(['amber', 'steel'])
    expect(inks.has('3')).toBe(false)
  })

  it('marks who scouted, only on scouted inks', () => {
    const [p1, p2] = out[0].player_match_relationships
    expect(scoutedBy(p1)).toBe(null)
    expect(scoutedBy(p2)).toBe('Bea')
    expect(scoutedPlayerCount(out)).toBe(1)
  })

  it('returns the matches untouched when nothing is scouted', () => {
    expect(withScoutedInks(matches, new Map())).toBe(matches)
  })
})
