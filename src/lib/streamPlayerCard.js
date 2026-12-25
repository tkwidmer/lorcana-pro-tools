// The Stream Overlay's archive player card: both players' Tournament History
// and their head-to-head as it travels on the row's `player_card`, and the
// lines the view, the panel and the caster notes read off it.

import { ordinal, seriesCounts } from './resultsArchive'

// RPH event names as a stream caption: the long official forms become the
// names players use. Leaves anything else alone.
export function shortEventName(name) {
  return (name ?? '')
    .replace(/Disney Lorcana(?: TCG)? Challenge/i, 'DLC')
    .replace(/Challenge Championship Qualifier/i, 'CCQ')
    .replace(/\s*\((CCQ)\)/i, '')
    .replace(/\s*[-:–]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const PLAYER_CARD_FINISHES = 8
export const PLAYER_CARD_MEETINGS = 5

// The pair's archive history as the view renders it, from the two
// player-history responses and the head-to-head response that Tournament
// Lookup's pairing panel already holds. Finishes: every top cut and Day 2
// first (best rank first within each, a tie to the larger field), then the rest by rank, capped at
// what the card fits. Meetings: newest first, winner as a side index.
// Rating: the whole Glicko rating, and the archive rank (null while provisional).
export function buildPlayerCard({ histories, headToHead, playerIds }) {
  const tier = e => (e.madeTopCut ? 0 : e.madeDayTwo ? 1 : 2)
  const players = histories.map((h, i) => ({
    playerId: playerIds[i],
    rating: h.rating ? Math.round(h.rating.rating) : null,
    rank: h.rating?.rank ?? null,
    majorsPlayed: h.majorsPlayed,
    topCutCount: h.topCutCount,
    dayTwoCount: h.dayTwoCount ?? 0,
    ...seriesCounts(h.events),
    finishes: [...h.events]
      .filter(e => e.rank != null)
      .sort((a, b) => tier(a) - tier(b) || a.rank - b.rank || (b.startingPlayerCount ?? 0) - (a.startingPlayerCount ?? 0) || Date.parse(b.eventDate ?? 0) - Date.parse(a.eventDate ?? 0))
      .slice(0, PLAYER_CARD_FINISHES)
      .map(e => ({
        event: shortEventName(e.eventName), year: e.eventDate ? new Date(e.eventDate).getUTCFullYear() : null,
        rank: e.rank, players: e.startingPlayerCount, topCutSize: e.topCutSize,
        tier: ['cut', 'day2', null][tier(e)],
        side: Boolean(e.sideEvent),
      })),
  }))
  const matches = [...headToHead.matches]
    .filter(m => !m.isBye)
    .sort((a, b) => Date.parse(b.eventDate ?? 0) - Date.parse(a.eventDate ?? 0) || b.roundNumber - a.roundNumber)
    .slice(0, PLAYER_CARD_MEETINGS)
    .map(m => ({
      event: shortEventName(m.eventName), year: m.eventDate ? new Date(m.eventDate).getUTCFullYear() : null,
      phase: m.phaseName && !/swiss|phase 1/i.test(m.phaseName) ? m.phaseName : `Round ${m.roundNumber}`,
      winner: m.isDraw || !m.winnerId ? null : m.winnerId === playerIds[0] ? 0 : m.winnerId === playerIds[1] ? 1 : null,
      score: m.gamesWonByWinner != null ? `${m.gamesWonByWinner}-${m.gamesWonByLoser ?? 0}` : null,
    }))
  const wins = [0, 0]
  let draws = 0
  for (const m of headToHead.matches) {
    if (m.isBye) continue
    if (m.isDraw || !m.winnerId) draws += 1
    else if (m.winnerId === playerIds[0]) wins[0] += 1
    else if (m.winnerId === playerIds[1]) wins[1] += 1
  }
  return { players, headToHead: { wins, draws, matches } }
}

// Plain-English lines a caster can read off for one side of the player
// card: the majors record, the rating once ranked, the best finish, and the head-to-head. Built
// from the card's own data, so the notes page needs nothing the OBS view
// doesn't have.
export function casterPoints(card, side, names) {
  const p = card.players[side]
  const other = 1 - side
  const lines = []
  if (p.majorsPlayed === 0) lines.push('No majors in the archive')
  else {
    const parts = [`${p.majorsPlayed} major${p.majorsPlayed === 1 ? '' : 's'} played`]
    if (p.topCutCount) parts.push(`${p.topCutCount} top cut${p.topCutCount === 1 ? '' : 's'}`)
    if (p.dayTwoCount) parts.push(`${p.dayTwoCount} Day 2${p.dayTwoCount === 1 ? '' : 's'}`)
    lines.push(parts.join(', '))
  }
  if (p.rank) lines.push(`Rated ${p.rating.toLocaleString('en-US')}, ranked ${ordinal(p.rank)} in the archive`)
  const best = p.finishes[0]
  if (best) {
    const tag = best.tier === 'cut' ? ` (top ${best.topCutSize})` : best.tier === 'day2' ? ' (Day 2)' : ''
    lines.push(`Best finish: ${ordinal(best.rank)} of ${best.players} at ${best.event}${best.year ? ` ${best.year}` : ''}${tag}${best.side ? ', a side event' : ''}`)
  }
  const { wins, draws, matches } = card.headToHead
  if (wins[0] + wins[1] + draws === 0) lines.push(`First meeting with ${names[other]} in the archive`)
  else {
    const record = `${wins[side]}-${wins[other]}${draws ? `-${draws}` : ''}`
    const stance = wins[side] > wins[other] ? 'Leads' : wins[side] < wins[other] ? 'Trails' : 'Level in'
    const last = matches[0]
    const lastLine = last ? `; last met ${last.event}${last.year ? ` ${last.year}` : ''} ${last.phase}, ${last.winner === null ? 'a draw' : `${names[last.winner]} won${last.score ? ` ${last.score}` : ''}`}` : ''
    lines.push(`${stance} the head-to-head with ${names[other]} ${record}${lastLine}`)
  }
  return lines
}

// Who leads the archive head-to-head, as the player card and the caster notes
// caption the score.
export function headToHeadLead({ wins, draws }, names) {
  if (wins[0] === wins[1]) return wins[0] + draws === 0 ? 'First meeting' : 'Series tied'
  return `${names[wins[0] > wins[1] ? 0 : 1]} leads`
}

// The panel's one-line read of the card it holds for the pairing.
export function playerCardSummary(card, names) {
  const side = i => `${names[i] || ['Left', 'Right'][i]}: ${card.players[i].majorsPlayed} majors, ${card.players[i].topCutCount} top cuts, ${card.players[i].dayTwoCount} Day 2s`
  return `${side(0)} · ${side(1)} · head-to-head ${card.headToHead.wins[0]}-${card.headToHead.wins[1]}`
}
