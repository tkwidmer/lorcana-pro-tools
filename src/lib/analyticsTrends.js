// The numbers behind the Analytics page's charts over stored gamelogs: turn
// distribution, rolling win rate, MMR and inkwell series, and the SVG maths
// they share. Each series is in the order the games were played.

import { wonGame } from './analyticsAggregation'

// Height and plot margins of every trend chart, in SVG units (1 unit = 1px).
export const CHART_H = 180
export const CHART_PAD = { top: 16, right: 16, bottom: 32, left: 40 }

export const formatShortDate = ts => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const byPlayedAt = (a, b) => a.playedAt - b.playedAt
const sum = values => values.reduce((s, v) => s + v, 0)

// Wins and losses per game length, shortest first; maxGames is the tallest bar.
export function turnDistribution(games) {
  const byTurn = {}
  for (const g of games) {
    if (g.myPlayerNum == null || !(g.turnCount > 0)) continue
    byTurn[g.turnCount] ??= { turn: g.turnCount, wins: 0, losses: 0 }
    if (wonGame(g)) byTurn[g.turnCount].wins++
    else byTurn[g.turnCount].losses++
  }
  const turns = Object.values(byTurn).sort((a, b) => a.turn - b.turn)
  return { turns, maxGames: Math.max(...turns.map(t => t.wins + t.losses)) }
}

// rates[i] is the win rate over the last `window` games up to and including game i.
export function rollingWinRate(games, window = 10) {
  const sorted = games.filter(g => g.myPlayerNum != null && g.playedAt != null).sort(byPlayedAt)
  const won = sorted.map(g => wonGame(g))
  const rates = sorted.map((_, i) => {
    const slice = won.slice(Math.max(0, i - window + 1), i + 1)
    return slice.filter(Boolean).length / slice.length
  })
  return { sorted, won, rates }
}

// MMR after each game that carries a change, from the rating before the first.
// A game without mmr_after gets the start plus every change so far. Null with no such game.
export function mmrSeries(games) {
  const sorted = games.filter(g => g.mmr_delta != null && g.playedAt != null).sort(byPlayedAt)
  if (!sorted.length) return null
  const [first] = sorted
  const start = first.mmr_before ?? (first.mmr_after != null ? first.mmr_after - first.mmr_delta : 0)
  const points = sorted.map((g, i) => g.mmr_after ?? (start + sum(sorted.slice(0, i + 1).map(x => x.mmr_delta))))
  const all = [start, ...points]
  return { sorted, start, points, min: Math.min(...all), max: Math.max(...all) }
}

// Final inkwell size (my inks over every turn) and turn count of each game.
export function inkwellSeries(games) {
  const sorted = games.filter(g => g.myPlayerNum != null && g.playedAt != null && g.turnCount > 0).sort(byPlayedAt)
  const inkTotals = sorted.map(g => sum((g.turns ?? []).filter(t => t.owner === g.myPlayerNum).map(t => t.inked ?? 0)))
  const turnTotals = sorted.map(g => g.turnCount)
  return {
    sorted, inkTotals, turnTotals,
    avgInk: sum(inkTotals) / inkTotals.length,
    avgTurns: sum(turnTotals) / turnTotals.length,
  }
}

// Padded y range for a line chart: `share` of the data range on each side, or
// `flat` when every value is the same.
export function paddedRange(min, max, share, flat) {
  const pad = (max - min) * share || flat
  const padded = { min: min - pad, max: max + pad }
  return { ...padded, span: padded.max - padded.min }
}

// Round grid values (steps of 1, 2, 5 or 10 times a power of ten) across
// min..max, at most about five of them.
export function niceGridLines(min, max) {
  const span = max - min
  const magnitude = Math.pow(10, Math.floor(Math.log10(span / 4)))
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * magnitude).find(s => span / s <= 5) ?? magnitude * 10)
  const lines = []
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) lines.push(v)
  return lines
}

// Grid values from 0 up to max in whole steps, about four of them.
export function wholeGridLines(max) {
  const step = Math.max(1, Math.ceil(max / 4))
  const lines = []
  for (let v = 0; v <= max; v += step) lines.push(v)
  return lines
}

// Point indexes that get a date label: first, middle and last, without repeats.
export function labelIndexes(first, last) {
  return [...new Set([first, Math.max(first, Math.floor(last / 2)), last])]
}

// SVG path through values[i] at (x(i), y(values[i])), to one decimal.
export function linePath(values, x, y) {
  return values.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
}
