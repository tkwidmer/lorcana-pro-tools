// The Analytics page's filter cascade, deck cards and headline numbers, over
// stored gamelogs (and, for summarizeRecord, enriched ones).

import { deckFingerprint } from './deckFingerprint'
import { wonGame } from './analyticsAggregation'

const DAY_MS = 86400000

export const DATE_PRESETS = [
  { key: '3d', label: 'Last 3 days', days: 3 },
  { key: '7d', label: 'Last 7 days', days: 7 },
  { key: '14d', label: 'Last 14 days', days: 14 },
  { key: '21d', label: 'Last 21 days', days: 21 },
  { key: 'month', label: 'Last month', days: 30 },
]

// "afk" is a direct disconnect claim; "timeout" is excluded outright too, since a clock
// running out (with or without an observed disconnect) isn't a guaranteed real loss.
export const isAfkGame = game => game.victoryReason === 'afk' || game.victoryReason === 'timeout'

export const colorKey = inks => (inks?.length ? inks.slice().sort().join('/') : null)

// deck_id is stable across deck versions; the decklist fingerprint is the fallback.
export const deckKey = game => game.deck_id ?? deckFingerprint(game.yourDecklist)

const twoInkOptions = (games, field) =>
  [...new Set(games.map(g => colorKey(g[field])).filter(k => k && k.split('/').length === 2))].sort()

// games → period → AFK → player → queue → my colors → opp colors. The queue
// and color options come from the games left after the player filter, and
// afkCount from the games in the period, so each offers what it can still narrow.
export function filterGames(games, { date, excludeAfk, player, queue, myColors, oppColors } = {}, now = Date.now()) {
  const cutoff = date ? now - (DATE_PRESETS.find(p => p.key === date)?.days ?? 0) * DAY_MS : null
  const inPeriod = cutoff ? games.filter(g => (g.playedAt ?? g.savedAt) >= cutoff) : games
  const kept = excludeAfk ? inPeriod.filter(g => !isAfkGame(g)) : inPeriod
  const byPlayer = player ? kept.filter(g => g.userId === player) : kept
  const byQueue = queue ? byPlayer.filter(g => g.queue_name === queue) : byPlayer
  return {
    afkCount: inPeriod.filter(isAfkGame).length,
    queues: [...new Set(byPlayer.map(g => g.queue_name).filter(Boolean))].sort(),
    myColorOptions: twoInkOptions(byPlayer, 'myInkCombo'),
    oppColorOptions: twoInkOptions(byPlayer, 'oppInkCombo'),
    games: byQueue
      .filter(g => !myColors || colorKey(g.myInkCombo) === myColors)
      .filter(g => !oppColors || colorKey(g.oppInkCombo) === oppColors),
  }
}

// One card per deck played, most games first. A game with no known side adds
// its deck but no result. deckNames: duels.ink deck id → name.
export function buildDeckStats(games, deckNames = {}) {
  const byDeck = new Map()
  for (const g of games) {
    const key = deckKey(g)
    if (!key) continue
    if (!byDeck.has(key)) {
      byDeck.set(key, {
        fp: key,
        colors: g.myInkCombo ?? [],
        name: g.deckName ?? deckNames[g.deck_id] ?? null,
        wins: 0, losses: 0, loreTotal: 0, loreGames: 0,
        latestDecklist: g.yourDecklist ?? null,
      })
    }
    const stat = byDeck.get(key)
    if (g.myPlayerNum != null) {
      if (wonGame(g)) stat.wins++
      else stat.losses++
    }
    const myLore = g.myPlayerNum === 1 ? g.p1FinalLore : g.myPlayerNum === 2 ? g.p2FinalLore : null
    if (myLore != null) { stat.loreTotal += myLore; stat.loreGames++ }
  }
  return [...byDeck.values()].sort((a, b) => (b.wins + b.losses) - (a.wins + a.losses))
}

const tally = games => ({ games: games.length, wins: games.filter(g => g.won).length })

// Record of enriched games: overall, on the play and on the draw, and Bo3
// matches (games sharing a match_id) once either side has two game wins.
export function summarizeRecord(games) {
  const byMatch = {}
  for (const g of games) if (g.match_id) (byMatch[g.match_id] ??= []).push(g)
  const decided = Object.values(byMatch)
    .map(match => ({ wins: match.filter(g => g.won).length, losses: match.filter(g => !g.won).length }))
    .filter(m => m.wins >= 2 || m.losses >= 2)
  return {
    ...tally(games),
    first: tally(games.filter(g => g.wentFirst)),
    second: tally(games.filter(g => !g.wentFirst)),
    matches: {
      played: decided.length,
      wins: decided.filter(m => m.wins >= 2).length,
      losses: decided.filter(m => m.losses >= 2).length,
    },
  }
}

// Lowest and highest MMR across the games that carry an MMR change, counting
// the rating before the first of them. low and peak are null with no such game.
export function mmrRange(games) {
  const tracked = games.filter(g => g.mmr_delta != null).sort((a, b) => a.playedAt - b.playedAt)
  if (!tracked.length) return { tracked: 0, low: null, peak: null }
  const start = tracked[0].mmr_before ?? tracked[0].mmr_after ?? 0
  const all = [start, ...tracked.map(g => g.mmr_after ?? start)]
  return { tracked: tracked.length, low: Math.min(...all), peak: Math.max(...all) }
}

// "12 Card Name" lines for Deck Insights from a decklist of { cardId, count }.
export function decklistText(decklist, cardIdToName) {
  return decklist.map(({ cardId, count }) => `${count} ${cardIdToName[cardId] ?? cardId}`).join('\n')
}
