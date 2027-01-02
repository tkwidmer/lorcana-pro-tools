import { describe, it, expect, vi } from 'vitest'

// The qualifications read end to end over a mocked archive: classify the
// events, read each one's standings down to its line, add the tied players.
const events = [
  { rph_event_id: '10', event_name: 'DLC Test: Main Event 1', event_date: '2026-11-13', event_tier: 'challenge', starting_player_count: 900, timezone: 'Europe/London' },
  { rph_event_id: '20', event_name: 'Test Store CCQ', event_date: '2026-11-20', event_tier: null, starting_player_count: 100, timezone: 'America/New_York' },
  { rph_event_id: '30', event_name: 'Friday Weekly Play', event_date: '2026-11-21', event_tier: null, starting_player_count: 100, timezone: 'America/New_York' },
  { rph_event_id: '40', event_name: 'European Championship', event_date: '2026-09-12', event_tier: 'challenge_championship', starting_player_count: 200, timezone: 'Europe/Paris' },
  { rph_event_id: '1259658', event_name: 'Challenge Championship Qualifiers', event_date: '2026-12-19', event_tier: null, starting_player_count: 48, timezone: 'Asia/Taipei' },
]
const standing = (eventId: string, id: number, rank: number, match_points: number) => ({
  rph_player_id: String(id), player_name: `P${id}`, rank, match_points, disqualified: false, event: { rph_event_id: eventId },
})
const through = vi.fn(async (ids: string[], rank: number) => [
  ...Array.from({ length: 32 }, (_, i) => standing('10', 100 + i, i + 1, i === 31 ? 33 : 40)),
  standing('20', 1, 1, 21), standing('20', 2, 2, 20),
  standing('1259658', 7, 1, 18),
].filter((s) => ids.includes(s.event.rph_event_id) && s.rank <= rank))
const levelWith = vi.fn(async (eventId: string) => [standing(eventId, 500, 33, 33)])
const eventPlayers = vi.fn(async (ids: string[]) => ids.flatMap((id) => [{ rph_player_id: '1', event: { rph_event_id: id } }, { rph_player_id: '9', event: { rph_event_id: id } }]))

vi.mock('../tournamentHistorySupabase.js', async (original) => ({
  ...(await original<object>()),
  listEventsSince: async () => events,
  listStandingsThrough: through,
  listStandingsLevelWith: levelWith,
  listEventPlayers: eventPlayers,
}))

describe('qualifications endpoint', () => {
  it('derives the invites of every archived qualifier', async () => {
    const { default: handler } = await import('../../tournament-history')
    const out: any = {}
    const res: any = { status(c: number) { out.status = c; return res }, json(p: any) { out.json = p; return res }, setHeader() {} }
    await handler({ method: 'GET', query: { endpoint: 'qualifications' }, headers: {} } as any, res)

    expect(out.status).toBe(200)
    expect(through).toHaveBeenCalledWith(['10', '20', '1259658'], 32) // the weekly isn't a qualifier
    expect(levelWith.mock.calls).toEqual([['10', 32, 33]]) // only the event whose line takes ties
    const by = (eventId: string) => out.json.qualifications.filter((q: any) => q.eventId === eventId)
    expect(by('10')).toHaveLength(33)
    expect(by('10')[0]).toMatchObject({ playerId: '100', region: 'Europe', year: 2027, rank: 1, worlds: true })
    expect(by('10').at(-1)).toMatchObject({ playerId: '500', rank: 33, worlds: false })
    expect(by('20').map((q: any) => q.playerId)).toEqual(['1'])
    expect(by('1259658')).toMatchObject([{ playerId: '7', region: 'Asia' }])
    // The hand-entered Taipei winner gives way to the imported event; the others stay.
    const offArchive = out.json.qualifications.filter((q: any) => q.eventId === null).map((q: any) => q.event)
    expect(offArchive).toEqual(['DLC Kobe', 'DLC Nanjing', 'CCQ Reino de Magos México', 'CCQ Empire Games Seville', 'CCQ RNG Games Paisley'])
    expect(out.json.qualifications.every((q: any) => !('until' in q))).toBe(true)
    // Everyone in a championship the archive holds played it; it invites nobody.
    expect(eventPlayers.mock.calls).toEqual([[['40']]])
    expect(by('40')).toEqual([])
    expect(out.json.played).toEqual([
      { playerId: '1', eventId: '40', region: 'Europe', year: 2026 },
      { playerId: '9', eventId: '40', region: 'Europe', year: 2026 },
    ])
  })
})
