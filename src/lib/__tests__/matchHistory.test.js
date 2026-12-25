import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  NO_FILTERS, applyFilters, buildDeckStats, canImportGamelog, countCards, dateBounds, deckInsightsText, deckKey,
  expandDecklist, formatGameDate, gamelogMeta, groupMatches, hasActiveFilter, isSealedGame, mergeDeckNames,
  retryRateLimited, selectionSummary, seriesSummary, sortedCardCounts, toggleSelection,
} from '../matchHistory'
import { deckFingerprint } from '../deckFingerprint'

const list = (pairs) => pairs.map(([cardId, count]) => ({ cardId, count }))
let n = 0
const game = (o = {}) => ({
  game_id: `g${++n}`, your_player: 1, your_deck_id: 'd1', your_deck_colors: 'amber/emerald',
  your_decklist: list([['1-1', 4], ['1-2', 4]]), opp_display_name: 'Rival', opp_deck_colors: 'ruby/sapphire',
  started_at: '2026-12-20T10:00:00', result: 'win', queue_id: 'core-bo1', queue_name: 'Core Constructed',
  gamelog_id: 'gl1', mmr_delta: 12, your_lore: 20, opp_lore: 14, ...o,
})

describe('canImportGamelog', () => {
  it('needs a gamelog id', () => {
    expect(canImportGamelog(game())).toBe(true)
    expect(canImportGamelog(game({ gamelog_id: null }))).toBe(false)
  })

  it('refuses the third and fourth seat of a pod game', () => {
    expect(canImportGamelog(game({ your_player: 2 }))).toBe(true)
    expect(canImportGamelog(game({ your_player: 3 }))).toBe(false)
    expect(canImportGamelog(game({ your_player: 4 }))).toBe(false)
  })

  it('allows a row with no seat number', () => {
    expect(canImportGamelog(game({ your_player: undefined }))).toBe(true)
  })
})

describe('isSealedGame', () => {
  it('reads either the queue id or the queue name, any case', () => {
    expect(isSealedGame({ queue_id: 'Sealed-S11', queue_name: 'Limited' })).toBe(true)
    expect(isSealedGame({ queue_id: 'q7', queue_name: 'SEALED Set 11' })).toBe(true)
    expect(isSealedGame({ queue_id: 'core-bo1', queue_name: 'Core Constructed' })).toBe(false)
    expect(isSealedGame({})).toBe(false)
  })
})

describe('deckKey', () => {
  it('is the deck id, else the list fingerprint, else null', () => {
    const decklist = list([['2-1', 4]])
    expect(deckKey({ your_deck_id: 'd9', your_decklist: decklist })).toBe('d9')
    expect(deckKey({ your_deck_id: null, your_decklist: decklist })).toBe(deckFingerprint(decklist))
    expect(deckKey({})).toBeNull()
  })
})

describe('formatGameDate', () => {
  it('formats a time with the date and year split by a dot', () => {
    expect(formatGameDate('2026-12-20T12:00:00')).toBe('Dec 20 · 2026, 12:00 PM')
    expect(formatGameDate('2026-01-05T09:07:00')).toBe('Jan 5 · 2026, 9:07 AM')
  })

  it('is a dash without a time', () => {
    expect(formatGameDate(null)).toBe('—')
    expect(formatGameDate('')).toBe('—')
  })
})

describe('hasActiveFilter', () => {
  it('is false for no filters and for typed custom dates with no preset', () => {
    expect(hasActiveFilter(NO_FILTERS)).toBe(false)
    expect(hasActiveFilter({ ...NO_FILTERS, dateFrom: '2026-12-01' })).toBe(false)
  })

  it('is true for any one filter', () => {
    for (const patch of [{ queue: 'Core' }, { myColors: 'amber/steel' }, { oppColors: 'ruby' }, { deck: 'd1' }, { datePreset: 'today' }]) {
      expect(hasActiveFilter({ ...NO_FILTERS, ...patch })).toBe(true)
    }
  })
})

describe('dateBounds', () => {
  const now = new Date(2026, 11, 20, 15, 30)

  it('is null without a preset', () => {
    expect(dateBounds(NO_FILTERS, now)).toBeNull()
  })

  it('starts today at local midnight', () => {
    expect(dateBounds({ datePreset: 'today' }, now)).toEqual({ from: new Date(2026, 11, 20), to: null })
  })

  it('counts 7 and 30 days back from this moment, not from midnight', () => {
    expect(dateBounds({ datePreset: '7d' }, now)).toEqual({ from: new Date(2026, 11, 13, 15, 30), to: null })
    expect(dateBounds({ datePreset: '30d' }, now)).toEqual({ from: new Date(2026, 10, 20, 15, 30), to: null })
  })

  it('starts this month on the 1st', () => {
    expect(dateBounds({ datePreset: 'month' }, now)).toEqual({ from: new Date(2026, 11, 1), to: null })
  })

  it('reads custom dates as whole local days, either end open', () => {
    expect(dateBounds({ datePreset: 'custom', dateFrom: '2026-12-01', dateTo: '2026-12-05' }, now))
      .toEqual({ from: new Date(2026, 11, 1), to: new Date(2026, 11, 5, 23, 59, 59) })
    expect(dateBounds({ datePreset: 'custom', dateFrom: '', dateTo: '' }, now)).toEqual({ from: null, to: null })
  })

  it('does not move the date it was given', () => {
    const at = new Date(2026, 11, 20, 15, 30)
    dateBounds({ datePreset: 'today' }, at)
    expect(at).toEqual(new Date(2026, 11, 20, 15, 30))
  })
})

describe('buildDeckStats', () => {
  it('groups by deck and counts wins, losses and lore', () => {
    const stats = buildDeckStats([
      game({ result: 'win', your_lore: 20 }),
      game({ result: 'loss', your_lore: 10 }),
      game({ result: 'draw', your_lore: null }),
    ])
    expect(stats).toEqual([{
      key: 'd1', deckId: 'd1', colors: 'amber/emerald', wins: 1, losses: 1, loreTotal: 30, loreGames: 2,
      latestDecklist: list([['1-1', 4], ['1-2', 4]]),
    }])
  })

  it('keeps the first list seen as the latest (games come newest first)', () => {
    const newest = list([['9-9', 4]])
    const [stat] = buildDeckStats([game({ your_decklist: newest }), game()])
    expect(stat.latestDecklist).toBe(newest)
  })

  it('keys a deck without an id by its list and leaves deckId null', () => {
    const decklist = list([['2-1', 4]])
    const [stat] = buildDeckStats([game({ your_deck_id: null, your_decklist: decklist })])
    expect(stat).toMatchObject({ key: deckFingerprint(decklist), deckId: null })
  })

  it('skips sealed games and games with neither id nor list', () => {
    expect(buildDeckStats([
      game({ queue_name: 'Sealed' }),
      game({ your_deck_id: null, your_decklist: null }),
    ])).toEqual([])
  })

  it('sorts by decided games, most first', () => {
    const stats = buildDeckStats([
      game({ your_deck_id: 'few' }),
      game({ your_deck_id: 'many' }), game({ your_deck_id: 'many', result: 'loss' }),
      game({ your_deck_id: 'draws', result: 'draw' }), game({ your_deck_id: 'draws', result: 'draw' }), game({ your_deck_id: 'draws', result: 'draw' }),
    ])
    expect(stats.map(s => s.key)).toEqual(['many', 'few', 'draws'])
  })
})

describe('applyFilters', () => {
  const now = new Date(2026, 11, 20, 15, 0)
  const games = [
    game({ game_id: 'a', started_at: '2026-12-20T10:00:00' }),
    game({ game_id: 'b', started_at: '2026-12-18T10:00:00', queue_name: 'Core Bo3', opp_deck_colors: 'amethyst/steel' }),
    game({ game_id: 'c', started_at: '2026-12-10T10:00:00', your_deck_id: 'd2', your_deck_colors: 'ruby/steel', opp_deck_colors: 'amber/amethyst' }),
    game({ game_id: 'd', started_at: '2026-11-01T10:00:00', queue_id: 'sealed', queue_name: 'Sealed', your_deck_id: null, your_deck_colors: 'amber/emerald/ruby', opp_deck_colors: 'steel/ruby/amber' }),
    game({ game_id: 'e', started_at: null, queue_name: null, your_deck_colors: null, opp_deck_colors: null }),
  ]
  const ids = (r) => r.filteredGames.map(g => g.game_id)
  const run = (patch) => applyFilters(games, { ...NO_FILTERS, ...patch }, now)

  it('returns everything and every option with no filters', () => {
    const r = run({})
    expect(ids(r)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(r.queues).toEqual(['Core Bo3', 'Core Constructed', 'Sealed'])
    expect(r.deckStats.map(d => d.key)).toEqual(['d1', 'd2'])
  })

  it('leaves three-ink decks out of the colour options', () => {
    const r = run({})
    expect(r.myColorOptions).toEqual(['amber/emerald', 'ruby/steel'])
    expect(r.oppColorOptions).toEqual(['amber/amethyst', 'amethyst/steel', 'ruby/sapphire'])
  })

  it('filters by date, keeping a game with no start time', () => {
    expect(ids(run({ datePreset: 'today' }))).toEqual(['a', 'e'])
    expect(ids(run({ datePreset: '7d' }))).toEqual(['a', 'b', 'e'])
    expect(ids(run({ datePreset: 'month' }))).toEqual(['a', 'b', 'c', 'e'])
    expect(ids(run({ datePreset: 'custom', dateFrom: '2026-12-10', dateTo: '2026-12-18' }))).toEqual(['b', 'c', 'e'])
    expect(ids(run({ datePreset: 'custom', dateFrom: '', dateTo: '2026-12-10' }))).toEqual(['c', 'd', 'e'])
  })

  it('narrows each filter\'s options by the filters above it', () => {
    const r = run({ datePreset: '7d' })
    expect(r.queues).toEqual(['Core Bo3', 'Core Constructed'])
    expect(r.myColorOptions).toEqual(['amber/emerald'])
    expect(run({ queue: 'Core Bo3' }).oppColorOptions).toEqual(['amethyst/steel'])
    expect(run({ myColors: 'ruby/steel' }).oppColorOptions).toEqual(['amber/amethyst'])
    expect(run({ oppColors: 'amber/amethyst' }).deckStats.map(d => d.key)).toEqual(['d2'])
  })

  it('does not narrow a filter\'s own options or the ones above it', () => {
    const r = run({ oppColors: 'amethyst/steel' })
    expect(r.oppColorOptions).toEqual(['amber/amethyst', 'amethyst/steel', 'ruby/sapphire'])
    expect(r.queues).toEqual(['Core Bo3', 'Core Constructed', 'Sealed'])
    expect(run({ deck: 'd2' }).deckStats.map(d => d.key)).toEqual(['d1', 'd2'])
  })

  it('filters by queue, colours and deck together', () => {
    expect(ids(run({ queue: 'Core Constructed' }))).toEqual(['a', 'c'])
    expect(ids(run({ myColors: 'amber/emerald' }))).toEqual(['a', 'b'])
    expect(ids(run({ myColors: 'amber/emerald', oppColors: 'amethyst/steel' }))).toEqual(['b'])
    expect(ids(run({ deck: 'd2' }))).toEqual(['c'])
    expect(ids(run({ deck: 'd1', queue: 'Core Bo3' }))).toEqual(['b'])
    expect(ids(run({ deck: 'nope' }))).toEqual([])
  })

  it('handles no games', () => {
    expect(applyFilters([], NO_FILTERS)).toEqual({ queues: [], myColorOptions: [], oppColorOptions: [], deckStats: [], filteredGames: [] })
  })
})

describe('groupMatches', () => {
  it('collapses a series into one item where its first game stood', () => {
    const [a, m1, b, m2, m3] = [game(), game({ match_id: 'm' }), game(), game({ match_id: 'm' }), game({ match_id: 'm' })]
    expect(groupMatches([a, m1, b, m2, m3])).toEqual([
      { type: 'game', game: a },
      { type: 'match', match_id: 'm', games: [m1, m2, m3] },
      { type: 'game', game: b },
    ])
  })

  it('keeps separate series apart', () => {
    const items = groupMatches([game({ match_id: 'x' }), game({ match_id: 'y' }), game({ match_id: 'x' })])
    expect(items.map(i => [i.match_id, i.games.length])).toEqual([['x', 2], ['y', 1]])
  })

  it('is empty for no games', () => {
    expect(groupMatches([])).toEqual([])
  })
})

describe('seriesSummary', () => {
  it('orders games by game number and scores the series', () => {
    const g = [
      game({ game_id: 'three', match_game_number: 3, result: 'win', mmr_delta: 18 }),
      game({ game_id: 'one', match_game_number: 1, result: 'win', mmr_delta: 0 }),
      game({ game_id: 'two', match_game_number: 2, result: 'loss', mmr_delta: 0 }),
    ]
    const s = seriesSummary(g)
    expect(s.gameIds).toEqual(['one', 'two', 'three'])
    expect(s.sorted.map(x => x.game_id)).toEqual(s.gameIds)
    expect(s).toMatchObject({ wins: 2, losses: 1, mmrDelta: 18 })
    expect(g[0].game_id).toBe('three')
  })

  it('takes the MMR change from the game that has one, else the last game', () => {
    expect(seriesSummary([
      game({ match_game_number: 1, mmr_delta: -15 }), game({ match_game_number: 2, mmr_delta: 0 }),
    ]).mmrDelta).toBe(-15)
    expect(seriesSummary([
      game({ match_game_number: 1, mmr_delta: null }), game({ match_game_number: 2, mmr_delta: 0 }),
    ]).mmrDelta).toBe(0)
    expect(seriesSummary([game({ mmr_delta: null })]).mmrDelta).toBeNull()
  })

  it('does not count a draw either way', () => {
    expect(seriesSummary([game({ result: 'draw' })])).toMatchObject({ wins: 0, losses: 0 })
  })

  it('is empty for no games', () => {
    expect(seriesSummary([])).toEqual({ sorted: [], wins: 0, losses: 0, mmrDelta: null, gameIds: [] })
  })
})

describe('toggleSelection', () => {
  it('adds an id that is not selected and removes one that is', () => {
    expect([...toggleSelection(new Set(['a']), ['b'])]).toEqual(['a', 'b'])
    expect([...toggleSelection(new Set(['a', 'b']), ['a'])]).toEqual(['b'])
  })

  it('selects the rest of a partly selected group, and clears a fully selected one', () => {
    expect([...toggleSelection(new Set(['a']), ['a', 'b', 'c'])]).toEqual(['a', 'b', 'c'])
    expect([...toggleSelection(new Set(['a', 'b', 'c', 'z']), ['a', 'b', 'c'])]).toEqual(['z'])
  })

  it('returns a new set', () => {
    const before = new Set(['a'])
    expect(toggleSelection(before, ['b'])).not.toBe(before)
    expect([...before]).toEqual(['a'])
  })
})

describe('selectionSummary', () => {
  const games = [game({ game_id: 'a' }), game({ game_id: 'b', gamelog_id: null }), game({ game_id: 'c', your_player: 3 })]

  it('reports nothing selected', () => {
    expect(selectionSummary(games, new Set())).toEqual({ count: 0, toImport: [], allSelected: false, someSelected: false })
  })

  it('lists only importable games among the selected', () => {
    expect(selectionSummary(games, new Set(['a', 'b']))).toEqual({ count: 2, toImport: [games[0]], allSelected: false, someSelected: true })
    expect(selectionSummary(games, new Set(['a', 'b', 'c']))).toEqual({ count: 3, toImport: [games[0]], allSelected: true, someSelected: false })
  })

  it('ignores selected games that are not in view', () => {
    expect(selectionSummary([games[1]], new Set(['a', 'c']))).toEqual({ count: 0, toImport: [], allSelected: false, someSelected: false })
  })

  it('counts and imports the same games once a filter hides part of the selection', () => {
    const all = [game({ game_id: 'a', queue_name: 'Core' }), game({ game_id: 'b', queue_name: 'Infinity' })]
    const selected = new Set(['a', 'b'])
    const { filteredGames } = applyFilters(all, { ...NO_FILTERS, queue: 'Core' })
    const { count, toImport } = selectionSummary(filteredGames, selected)
    expect(count).toBe(1)
    expect(toImport.map(g => g.game_id)).toEqual(['a'])
  })

  it('is not "all selected" with no games', () => {
    expect(selectionSummary([], new Set(['a'])).allSelected).toBe(false)
  })
})

describe('mergeDeckNames', () => {
  it('adds new names and renames changed ones', () => {
    expect(mergeDeckNames({ d1: 'Old', d3: 'Kept' }, [{ id: 'd1', name: 'New' }, { id: 'd2', name: 'Second' }]))
      .toEqual({ d1: 'New', d2: 'Second', d3: 'Kept' })
  })

  it('returns the same object when nothing changed', () => {
    const prev = { d1: 'Same' }
    expect(mergeDeckNames(prev, [{ id: 'd1', name: 'Same' }, { id: null, name: 'x' }, { id: 'd2', name: '' }])).toBe(prev)
    expect(mergeDeckNames(prev, [])).toBe(prev)
  })
})

describe('card lists', () => {
  it('countCards counts copies', () => {
    expect(countCards(['a', 'b', 'a'])).toEqual({ a: 2, b: 1 })
    expect(countCards([])).toEqual({})
  })

  it('sortedCardCounts sorts by copies, then by name, falling back to the id', () => {
    const names = { 'x': 'Zeus', 'y': 'Ariel' }
    expect(sortedCardCounts(['x', 'x', 'y', 'y', 'q', 'q', 'q', 'm'], names)).toEqual([['q', 3], ['y', 2], ['x', 2], ['m', 1]])
  })

  it('expandDecklist repeats each card by its count, one when missing', () => {
    expect(expandDecklist([{ cardId: 'a', count: 2 }, { cardId: 'b' }])).toEqual(['a', 'a', 'b'])
    expect(expandDecklist(null)).toEqual([])
  })
})

describe('deckInsightsText', () => {
  const names = { '1-1': 'Ariel - On Human Legs' }
  const stat = { latestDecklist: list([['1-1', 3], ['9-9', 1]]) }

  it('prefers the deck\'s current list', () => {
    expect(deckInsightsText(stat, ['1-1', '1-1', '7-7'], names)).toBe('2 Ariel - On Human Legs\n1 7-7')
  })

  it('falls back to the list last played', () => {
    expect(deckInsightsText(stat, null, names)).toBe('3 Ariel - On Human Legs\n1 9-9')
    expect(deckInsightsText(stat, undefined, names)).toBe('3 Ariel - On Human Legs\n1 9-9')
  })

  it('is null with nothing to load', () => {
    expect(deckInsightsText({ latestDecklist: null }, null, names)).toBeNull()
    expect(deckInsightsText({ latestDecklist: [] }, null, names)).toBeNull()
  })

  it('does not fall back when the current list is empty', () => {
    expect(deckInsightsText(stat, [], names)).toBeNull()
  })
})

describe('gamelogMeta', () => {
  const row = {
    result: 'win', your_player: 2, opp_display_name: 'Rival', your_display_name: 'Me', your_deck_colors: 'amber/steel',
    opp_deck_colors: 'ruby', went_first: false, end_reason: 'lore', your_decklist: list([['1-1', 4]]),
    started_at: '2026-12-20T10:00:00Z', mmr_delta: 5, mmr_before: 1500, mmr_after: 1505, duration_seconds: 600,
    match_id: 'm1', match_format: 'bo3', match_game_number: 2, your_deck_id: 'd1', queue_name: 'Core Bo3',
    replay_id: 'rp1', replay_url: 'https://duels.ink/replay/old',
  }

  it('maps a match history row to parseGamelog\'s meta', () => {
    expect(gamelogMeta(row, { myName: 'Stored', deckNames: { d1: 'Tempo' } })).toEqual({
      yourResult: 'win', yourPlayerNum: 2, opponentName: 'Rival', yourDisplayName: 'Me', yourColors: 'amber/steel',
      oppColors: 'ruby', wentFirst: false, endReason: 'lore', yourDecklist: row.your_decklist,
      startedAt: '2026-12-20T10:00:00Z', mmr_delta: 5, mmr_before: 1500, mmr_after: 1505, duration_seconds: 600,
      match_id: 'm1', match_format: 'bo3', match_game_number: 2, deckName: 'Tempo', deck_id: 'd1',
      queue_name: 'Core Bo3', replay_url: 'rp1', userId: null,
    })
  })

  it('uses the stored name when the row has none, else leaves it undefined', () => {
    expect(gamelogMeta({ ...row, your_display_name: '' }, { myName: 'Stored' }).yourDisplayName).toBe('Stored')
    expect(gamelogMeta({ ...row, your_display_name: null }).yourDisplayName).toBeUndefined()
  })

  it('has no deck name without a deck id or a stored name', () => {
    expect(gamelogMeta(row).deckName).toBeNull()
    expect(gamelogMeta({ ...row, your_deck_id: null }, { deckNames: { null: 'x' } })).toMatchObject({ deckName: null, deck_id: null })
  })

  it('falls back to replay_url', () => {
    expect(gamelogMeta({ ...row, replay_id: undefined }).replay_url).toBe('https://duels.ink/replay/old')
  })

  it('carries the player\'s duels.ink user id, which Analytics filters by', () => {
    expect(gamelogMeta({ ...row, your_user_id: 'u1' }).userId).toBe('u1')
    expect(gamelogMeta(row).userId).toBeNull()
  })
})

describe('retryRateLimited', () => {
  afterEach(() => vi.useRealTimers())
  const rateLimited = () => new Error('Failed to fetch gamelog: 429')

  it('returns the result without waiting when the call succeeds', async () => {
    const onWait = vi.fn()
    await expect(retryRateLimited(async () => 'ok', onWait)).resolves.toBe('ok')
    expect(onWait).not.toHaveBeenCalled()
  })

  it('rethrows any other error at once', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('Failed to fetch gamelog: 500'))
    await expect(retryRateLimited(fn)).rejects.toThrow('500')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('waits 65 seconds on a 429, counting down, then tries again', async () => {
    vi.useFakeTimers()
    const fn = vi.fn().mockRejectedValueOnce(rateLimited()).mockResolvedValue('ok')
    const onWait = vi.fn()
    const result = retryRateLimited(fn, onWait)
    await vi.advanceTimersByTimeAsync(0)
    expect(onWait.mock.calls).toEqual([[65]])
    await vi.advanceTimersByTimeAsync(2000)
    expect(onWait.mock.calls).toEqual([[65], [64], [63]])
    expect(fn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(63000)
    await expect(result).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
    expect(onWait.mock.calls.at(-2)).toEqual([1])
    expect(onWait.mock.calls.at(-1)).toEqual([0])
    expect(onWait).toHaveBeenCalledTimes(66)
  })

  it('gives up after three retries', async () => {
    vi.useFakeTimers()
    const fn = vi.fn().mockRejectedValue(rateLimited())
    const result = retryRateLimited(fn)
    const caught = result.catch(e => e)
    await vi.advanceTimersByTimeAsync(3 * 65000)
    expect((await caught).message).toContain('429')
    expect(fn).toHaveBeenCalledTimes(4)
  })
})
