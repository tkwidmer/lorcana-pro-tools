import { describe, it, expect } from 'vitest'
import { flagKey, flagsFromLinks, detailsFromReplay, historyFrom, resolveFlags, detailsToSave, shareText } from '../reviewFlags'

// Real ids from one duels.ink game: /game/<game_id> and /replay/<replay_id>.
const row = {
  game_id: '01a251c7-2ff8-76fe-b2f1-f4b548c5b5c7',
  replay_id: '01a251c7-2ffb-76f9-a7f8-4bf47c8e8341',
  result: 'loss',
  opp_display_name: 'IvyGoesRawr',
  opp_deck_colors: 'Amber/Emerald',
  your_decklist: [{ cardId: '10-231', count: 4 }, { cardId: '12-P3-49', count: 2 }],
}
const replayLink = 'https://duels.ink/replay/01a251c7-2ffb-76f9-a7f8-4bf47c8e8341'

describe('reviewFlags', () => {
  it('resolves a game flag to its replay through match history', () => {
    const [f] = resolveFlags([{ kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T18:40:00Z' }], [row])
    expect(f.row).toBe(row)
    expect(f.replayLink).toBe(replayLink)
  })

  it('links a replay flag without history, and finds its row when there is one', () => {
    const flag = { kind: 'replay', duels_id: row.replay_id, note: '', created_at: '2026-12-07T18:40:00Z' }
    expect(resolveFlags([flag], [])[0]).toMatchObject({ row: null, replayLink })
    expect(resolveFlags([flag], [row])[0].row).toBe(row)
  })

  it('has no link for a game not in history yet, and sorts newest first', () => {
    const out = resolveFlags([
      { kind: 'game', duels_id: 'x', note: '', created_at: '2026-12-01T00:00:00Z' },
      { kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T00:00:00Z' },
    ], [row])
    expect(out.map(f => f.duels_id)).toEqual([row.game_id, 'x'])
    expect(out[1].replayLink).toBeNull()
  })

  it('starts history three hours before the oldest flag', () => {
    expect(historyFrom([])).toBeNull()
    expect(historyFrom([{ created_at: '2026-12-07T18:00:00Z' }, { created_at: '2026-12-07T12:00:00Z' }])).toBe('2026-12-07T09:00:00.000Z')
  })

  it('keys and shares flags', () => {
    expect(flagKey({ kind: 'replay', duels_id: 'a' })).toBe('replay:a')
    const resolved = resolveFlags([{ kind: 'game', duels_id: row.game_id, note: 'turn 4\nchallenge?', created_at: '2026-12-07T18:40:00Z' }], [row])
    expect(shareText(resolved)).toBe(`loss vs IvyGoesRawr (Amber/Emerald) — turn 4 challenge? — ${replayLink}`)
  })

  it('falls back to the details saved on a flag when there is no history (a coach)', () => {
    const saved = { kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T18:40:00Z',
      replay_id: row.replay_id, result: 'loss', opp_name: 'IvyGoesRawr', opp_colors: 'Amber/Emerald' }
    const [f] = resolveFlags([saved], [])
    expect(f).toMatchObject({ row: null, result: 'loss', oppName: 'IvyGoesRawr', oppColors: 'Amber/Emerald', replayLink })
    expect(detailsToSave([f])).toEqual([])
  })

  it('saves history details once, for flags that lack them', () => {
    const resolved = resolveFlags([{ kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T18:40:00Z' }], [row])
    expect(detailsToSave(resolved).map(d => d.details)).toEqual([
      { replay_id: row.replay_id, result: 'loss', opp_name: 'IvyGoesRawr', opp_colors: 'Amber/Emerald', decklist: row.your_decklist },
    ])
  })

  it('carries the decklist from history or the saved list', () => {
    const flag = { kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T18:40:00Z' }
    expect(resolveFlags([flag], [row])[0].deckCards).toBe(row.your_decklist)
    expect(resolveFlags([{ ...flag, decklist: row.your_decklist }], [])[0].deckCards).toBe(row.your_decklist)
    expect(resolveFlags([flag], [])[0].deckCards).toBeNull()
  })

  it('saves details again for a flag saved before decklists were kept', () => {
    const old = { kind: 'game', duels_id: row.game_id, note: '', created_at: '2026-12-07T18:40:00Z',
      replay_id: row.replay_id, result: 'loss', opp_name: 'IvyGoesRawr', opp_colors: 'Amber/Emerald', decklist: null }
    expect(detailsToSave(resolveFlags([old], [row]))).toHaveLength(1)
    expect(detailsToSave(resolveFlags([{ ...old, decklist: row.your_decklist }], [row]))).toHaveLength(0)
    expect(detailsToSave(resolveFlags([old], [{ ...row, your_decklist: undefined }]))).toHaveLength(0)
  })

  it('reads replay links out of pasted text, once each, and no game links', () => {
    const now = new Date('2026-12-11T10:00:00Z')
    const other = '01A251C7-2FFB-76F9-A7F8-000000000000'
    const text = `${replayLink}?t=3\nhttps://duels.ink/r/${other} and again ${replayLink}`
    expect(flagsFromLinks(text, now)).toEqual([
      { kind: 'replay', duels_id: row.replay_id, note: '', created_at: '2026-12-11T10:00:00.000Z' },
      { kind: 'replay', duels_id: other.toLowerCase(), note: '', created_at: '2026-12-11T10:00:00.000Z' },
    ])
    expect(flagsFromLinks('https://duels.ink/replay/nope')).toEqual([])
    expect(flagsFromLinks(`https://duels.ink/game/${row.game_id}`)).toEqual([])
  })

  it('reads the details of a replay flag from the replay file', () => {
    // The fields of the real replay file of the game above (/r/<replay_id>).
    const replay = {
      perspective: 1, winner: 2, playerNames: { 1: 'Teagan', 2: 'IvyGoesRawr' },
      decklist: ['10-231', '12-P3-49', '10-231'],
      baseSnapshot: { replayId: row.replay_id, coinTossInks: { myInks: ['amethyst', 'emerald'], opponentInks: ['amber', 'emerald'] } },
    }
    expect(detailsFromReplay(replay)).toEqual({
      replay_id: row.replay_id, result: 'loss', opp_name: 'IvyGoesRawr', opp_colors: 'Amber/Emerald',
      decklist: [{ cardId: '10-231', count: 2 }, { cardId: '12-P3-49', count: 1 }],
    })
    expect(detailsFromReplay({ ...replay, perspective: 2 })).toMatchObject({ result: 'win', opp_name: 'Teagan' })
  })
})
