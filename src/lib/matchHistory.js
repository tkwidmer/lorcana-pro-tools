// Match History's pure logic over duels.ink match history rows
// (docs/agents/duels-data.md has the row shape): the cascading filters, deck
// grouping, Bo3 series grouping, selection and the gamelog import's metadata.
import { deckFingerprint } from './deckFingerprint'

// Analytics models two seats. A Coconut Pod game has four (your_player 3 or 4),
// so its gamelog cannot be imported.
export const canImportGamelog = (game) => Boolean(game.gamelog_id) && !(game.your_player > 2)

export function isSealedGame(game) {
  return Boolean(game.queue_id?.toLowerCase().includes('sealed') || game.queue_name?.toLowerCase().includes('sealed'))
}

// A deck is its duels.ink id, else the fingerprint of the list it was played with.
export const deckKey = (game) => game.your_deck_id ?? deckFingerprint(game.your_decklist)

// "Dec 20 · 2026, 12:00 PM" in the browser's time zone.
export function formatGameDate(isoString) {
  if (!isoString) return '—'
  return new Date(isoString).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).replace(',', ' ·')
}

export const NO_FILTERS = { datePreset: null, dateFrom: '', dateTo: '', queue: null, myColors: null, oppColors: null, deck: null }

export const hasActiveFilter = (f) => Boolean(f.queue || f.myColors || f.oppColors || f.deck || f.datePreset)

// { from, to } Dates (either may be null) for a date preset, or null for none.
// 'custom' reads the two yyyy-mm-dd inputs as local days, inclusive.
export function dateBounds({ datePreset, dateFrom, dateTo }, now = new Date()) {
  if (datePreset === 'today') {
    const from = new Date(now)
    from.setHours(0, 0, 0, 0)
    return { from, to: null }
  }
  if (datePreset === '7d') return { from: new Date(now - 7 * 864e5), to: null }
  if (datePreset === '30d') return { from: new Date(now - 30 * 864e5), to: null }
  if (datePreset === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: null }
  if (datePreset === 'custom') {
    return {
      from: dateFrom ? new Date(dateFrom + 'T00:00:00') : null,
      to: dateTo ? new Date(dateTo + 'T23:59:59') : null,
    }
  }
  return null
}

function inBounds(game, bounds) {
  if (!bounds || !game.started_at) return true
  const t = new Date(game.started_at)
  if (bounds.from && t < bounds.from) return false
  if (bounds.to && t > bounds.to) return false
  return true
}

const uniqueSorted = (values) => [...new Set(values)].sort()

// Three or more inks is a sealed or draft deck, not a filter worth offering.
const inkCount = (colors) => colors.split('/').filter(Boolean).length
const colorOptions = (values) => uniqueSorted(values.filter(c => c && inkCount(c) <= 2))

// One entry per constructed deck, most played first. Games arrive newest
// first, so the first list seen for a deck is its latest.
export function buildDeckStats(games) {
  const byDeck = {}
  for (const g of games) {
    if (isSealedGame(g)) continue
    const key = deckKey(g)
    if (!key) continue
    byDeck[key] ??= {
      key,
      deckId: g.your_deck_id ?? null,
      colors: g.your_deck_colors,
      wins: 0, losses: 0, loreTotal: 0, loreGames: 0,
      latestDecklist: g.your_decklist ?? null,
    }
    if (g.result === 'win') byDeck[key].wins++
    else if (g.result === 'loss') byDeck[key].losses++
    if (g.your_lore != null) { byDeck[key].loreTotal += g.your_lore; byDeck[key].loreGames++ }
  }
  return Object.values(byDeck).sort((a, b) => (b.wins + b.losses) - (a.wins + a.losses))
}

// The cascade: games → date → queue → my colors → opp colors → deck. Each
// filter's options come from the games the filters above it left, so a choice
// higher up narrows what the ones below offer.
export function applyFilters(games, filters, now = new Date()) {
  const bounds = dateBounds(filters, now)
  const afterDate = games.filter(g => inBounds(g, bounds))
  const queues = uniqueSorted(afterDate.map(g => g.queue_name).filter(Boolean))
  const afterQueue = afterDate.filter(g => !filters.queue || g.queue_name === filters.queue)
  const myColorOptions = colorOptions(afterQueue.map(g => g.your_deck_colors))
  const afterMyColors = afterQueue.filter(g => !filters.myColors || g.your_deck_colors === filters.myColors)
  const oppColorOptions = colorOptions(afterMyColors.map(g => g.opp_deck_colors))
  const afterOppColors = afterMyColors.filter(g => !filters.oppColors || g.opp_deck_colors === filters.oppColors)
  const deckStats = buildDeckStats(afterOppColors)
  const filteredGames = afterOppColors.filter(g => !filters.deck || deckKey(g) === filters.deck)
  return { queues, myColorOptions, oppColorOptions, deckStats, filteredGames }
}

// Rows for the table: a Bo3's games collapse into one `match` item at the
// position of its first game; every other game is its own `game` item.
export function groupMatches(games) {
  const items = []
  const matches = {}
  for (const g of games) {
    if (!g.match_id) {
      items.push({ type: 'game', game: g })
      continue
    }
    if (!matches[g.match_id]) {
      matches[g.match_id] = { type: 'match', match_id: g.match_id, games: [] }
      items.push(matches[g.match_id])
    }
    matches[g.match_id].games.push(g)
  }
  return items
}

// A Bo3 series: its games in game order, the game score, and the series' MMR
// change, which sits on the decisive game (the one with a non-zero delta, else
// the last).
export function seriesSummary(games) {
  const sorted = [...games].sort((a, b) => (a.match_game_number ?? 0) - (b.match_game_number ?? 0))
  const mmrGame = sorted.find(g => g.mmr_delta != null && g.mmr_delta !== 0) ?? sorted[sorted.length - 1]
  return {
    sorted,
    wins: sorted.filter(g => g.result === 'win').length,
    losses: sorted.filter(g => g.result === 'loss').length,
    mmrDelta: mmrGame?.mmr_delta ?? null,
    gameIds: sorted.map(g => g.game_id),
  }
}

// A new Set with `ids` removed when all of them were selected, else all added.
export function toggleSelection(selected, ids) {
  const next = new Set(selected)
  if (ids.every(id => selected.has(id))) ids.forEach(id => next.delete(id))
  else ids.forEach(id => next.add(id))
  return next
}

// The selection as the page shows and acts on it: only the visible games.
// `count` is the bulk bar's "N selected" and `toImport` the games its import
// button takes, so a game a filter hides is neither counted nor imported.
export function selectionSummary(games, selected) {
  const selectedGames = games.filter(g => selected.has(g.game_id))
  const allSelected = games.length > 0 && selectedGames.length === games.length
  return {
    count: selectedGames.length,
    toImport: selectedGames.filter(canImportGamelog),
    allSelected,
    someSelected: selectedGames.length > 0 && !allSelected,
  }
}

// Adds duels.ink's current deck names to the stored id → name map. Returns
// `prev` itself when nothing changed, so callers can skip the write.
export function mergeDeckNames(prev, decks) {
  const merged = { ...prev }
  let changed = false
  for (const deck of decks) {
    if (deck.id && deck.name && merged[deck.id] !== deck.name) {
      merged[deck.id] = deck.name
      changed = true
    }
  }
  return changed ? merged : prev
}

export function countCards(cardIds) {
  const counts = {}
  for (const id of cardIds) counts[id] = (counts[id] ?? 0) + 1
  return counts
}

// [cardId, copies] pairs, most copies first, then by card name.
export function sortedCardCounts(cardIds, cardIdToName) {
  const name = (id) => cardIdToName[id] ?? id
  return Object.entries(countCards(cardIds)).sort((a, b) => b[1] - a[1] || name(a[0]).localeCompare(name(b[0])))
}

// A `{ cardId, count }` list as a flat array of card ids.
export function expandDecklist(decklist) {
  return decklist?.flatMap(({ cardId, count }) => Array(count ?? 1).fill(cardId)) ?? []
}

// The "4 Card Name" text Deck Insights reads: the deck's current list from
// duels.ink when it loaded (`currentCardIds`), else the list last played.
// Null when there is neither.
export function deckInsightsText(deckStat, currentCardIds, cardIdToName) {
  const entries = currentCardIds
    ? Object.entries(countCards(currentCardIds)).map(([cardId, count]) => ({ cardId, count }))
    : deckStat.latestDecklist ?? []
  if (!entries.length) return null
  return entries.map(({ cardId, count }) => `${count} ${cardIdToName[cardId] ?? cardId}`).join('\n')
}

// What parseGamelog() needs to know about a game that the log itself does not
// say, taken from its match history row.
export function gamelogMeta(game, { myName = '', deckNames = {} } = {}) {
  return {
    yourResult: game.result,
    yourPlayerNum: game.your_player,
    opponentName: game.opp_display_name,
    yourDisplayName: game.your_display_name || myName || undefined,
    yourColors: game.your_deck_colors,
    oppColors: game.opp_deck_colors,
    wentFirst: game.went_first,
    endReason: game.end_reason,
    yourDecklist: game.your_decklist,
    startedAt: game.started_at,
    mmr_delta: game.mmr_delta,
    mmr_before: game.mmr_before,
    mmr_after: game.mmr_after,
    duration_seconds: game.duration_seconds,
    match_id: game.match_id,
    match_format: game.match_format,
    match_game_number: game.match_game_number,
    deckName: game.your_deck_id ? (deckNames[game.your_deck_id] ?? null) : null,
    deck_id: game.your_deck_id ?? null,
    queue_name: game.queue_name,
    replay_url: game.replay_id ?? game.replay_url,
    userId: game.your_user_id ?? null,
  }
}

export const RATE_LIMIT_WAIT_SECONDS = 65
const RATE_LIMIT_RETRIES = 3

// Runs `fn`, and on a 429 (duels.ink allows 30 gamelogs a minute) waits out
// the window and tries again, up to three retries. `onWait(seconds)` is called
// with the seconds left once a second, and with 0 when the wait is over.
export async function retryRateLimited(fn, onWait = () => {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      if (!err.message?.includes('429') || attempt >= RATE_LIMIT_RETRIES) throw err
      await new Promise(resolve => {
        let remaining = RATE_LIMIT_WAIT_SECONDS
        onWait(remaining)
        const interval = setInterval(() => {
          remaining--
          if (remaining <= 0) {
            clearInterval(interval)
            resolve()
          } else {
            onWait(remaining)
          }
        }, 1000)
      })
      onWait(0)
    }
  }
}
