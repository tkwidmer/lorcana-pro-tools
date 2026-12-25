import { isMajor, isSideEvent, type ArchivedEventLike } from './sideEvents.js'

// Archive rows to the JSON api/tournament-history.ts answers with, and the
// parsing of what it is sent. Pure: no Supabase, no request.

// Play Hub event and player ids. Checked before an id reaches a PostgREST
// filter or an upstream URL.
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

// A Play Hub event id, bare or inside an event URL.
export function extractEventId(input: string): string | null {
  if (ID_RE.test(input)) return input
  const match = input.match(/\/events\/(\d+)/)
  return match ? match[1] : null
}

export function parseCsv(v: string | undefined): string[] {
  if (!v) return []
  return v
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
}

export function eventShape(r: any) {
  return {
    eventId: r.rph_event_id,
    eventName: r.event_name,
    eventUrl: r.event_url ?? null,
    eventDate: r.event_date ?? null,
    storeName: r.store_name ?? null,
    gameplayFormat: r.gameplay_format ?? null,
    startingPlayerCount: r.starting_player_count ?? null,
    topCutSize: r.top_cut_size ?? null,
    hasElimination: Boolean(r.has_elimination),
    totalSwissRounds: r.total_swiss_rounds ?? 0,
    eventTier: r.event_tier ?? null,
    bestOfPrizing: Boolean(r.best_of_prizing),
  }
}

export function matchShape(r: any, eventId: string | null) {
  return {
    eventId,
    roundNumber: r.round_number,
    phaseName: r.phase_name ?? null,
    tableNumber: r.table_number ?? null,
    player1: { id: r.player1_id, name: r.player1_name ?? null },
    player2: r.player2_id ? { id: r.player2_id, name: r.player2_name ?? null } : null,
    winnerId: r.winner_id ?? null,
    isBye: Boolean(r.is_bye),
    isDraw: Boolean(r.is_draw),
    gamesWonByWinner: r.games_won_by_winner ?? null,
    gamesWonByLoser: r.games_won_by_loser ?? null,
  }
}

// One row of an event page's standings.
export function standingShape(s: any) {
  return {
    playerId: s.rph_player_id,
    playerName: s.player_name,
    rank: s.rank,
    matchPoints: s.match_points,
    record: s.record,
    madeTopCut: Boolean(s.made_top_cut),
    madeDayTwo: Boolean(s.made_day_two),
    inks: s.inks,
    disqualified: Boolean(s.disqualified),
  }
}

// One finish on a player's results page. A Best Of only counts where the
// event has Best Of prizing switched on.
export function playerEventShape(r: any) {
  return {
    eventId: r.event?.rph_event_id ?? null,
    eventName: r.event?.event_name ?? null,
    eventDate: r.event?.event_date ?? null,
    storeName: r.event?.store_name ?? null,
    gameplayFormat: r.event?.gameplay_format ?? null,
    eventTier: r.event?.event_tier ?? null,
    rank: r.rank,
    matchPoints: r.match_points,
    record: r.record,
    madeTopCut: Boolean(r.made_top_cut),
    inks: r.inks ?? null,
    wonBestOf: Boolean(r.event?.best_of_prizing && r.won_best_of),
    disqualified: Boolean(r.disqualified),
    topCutSize: r.event?.top_cut_size ?? null,
    startingPlayerCount: r.event?.starting_player_count ?? null,
  }
}

// One finish on the pairing panel's player card. Shown as a finish either
// way; only majors are counted (sideEvents.ts).
export function playerHistoryEventShape(r: any, parents: ArchivedEventLike[]) {
  return {
    eventId: r.event?.rph_event_id ?? null,
    eventName: r.event?.event_name ?? null,
    eventDate: r.event?.event_date ?? null,
    storeName: r.event?.store_name ?? null,
    eventTier: r.event?.event_tier ?? null,
    rank: r.rank,
    matchPoints: r.match_points,
    record: r.record,
    madeTopCut: r.made_top_cut,
    madeDayTwo: r.made_day_two,
    topCutSize: r.event?.top_cut_size ?? null,
    startingPlayerCount: r.event?.starting_player_count ?? null,
    sideEvent: isSideEvent(r.event ?? {}, parents),
    major: isMajor(r.event ?? {}, parents),
  }
}

// What the player card counts, over its majors only.
export function playerHistoryTotals(events: Array<ReturnType<typeof playerHistoryEventShape>>) {
  const majors = events.filter((e) => e.major)
  return {
    topCutCount: majors.filter((e) => e.madeTopCut).length,
    dayTwoCount: majors.filter((e) => e.madeDayTwo).length,
    majorsPlayed: majors.length,
    eventsPlayed: events.length,
  }
}

export function headToHeadMatchShape(r: any) {
  return {
    eventId: r.event?.rph_event_id ?? null,
    eventName: r.event?.event_name ?? null,
    eventDate: r.event?.event_date ?? null,
    roundNumber: r.round_number,
    phaseName: r.phase_name,
    winnerId: r.winner_id,
    isDraw: r.is_draw,
    isBye: r.is_bye,
    gamesWonByWinner: r.games_won_by_winner,
    gamesWonByLoser: r.games_won_by_loser,
  }
}

// Two players' record against each other. A match with no winner counts as a
// draw; one won by neither (bad data) counts for nobody.
export function metRecordOf(matches: Array<{ isDraw: boolean; winnerId: string | null }>, playerA: string, playerB: string) {
  return matches.reduce(
    (acc, m) => {
      if (m.isDraw || !m.winnerId) acc.draws += 1
      else if (m.winnerId === playerA) acc.playerAWins += 1
      else if (m.winnerId === playerB) acc.playerBWins += 1
      return acc
    },
    { playerAWins: 0, playerBWins: 0, draws: 0 }
  )
}

// A rating row with the change from the player's previous rated event.
export function ratingRow(r: any) {
  const prev = r.history[r.history.length - 2]
  return {
    playerId: r.player_id,
    playerName: r.player_name,
    rating: Number(r.rating),
    rd: Number(r.rd),
    matches: r.matches,
    wins: r.wins,
    losses: r.losses,
    draws: r.draws,
    lastEventDate: r.last_event_date,
    delta: prev ? Number(r.rating) - prev.rating : null,
  }
}

// Each disqualified player's id to the events they were disqualified from.
export function disqualifiedEventsByPlayer(list: Array<{ playerId: string; eventId: string }>) {
  const players: Record<string, string[]> = {}
  for (const d of list) (players[d.playerId] ??= []).push(d.eventId)
  return players
}

// `id` is the uuid writes address; it carries no access by itself.
export function teamShape(t: any) {
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    url: t.url ?? null,
    logoUrl: t.logo_url ?? null,
    disbandedOn: t.disbanded_on ?? null,
  }
}

export function memberShape(m: any) {
  return { id: m.id, playerId: m.rph_player_id, playerName: m.player_name, joinedOn: m.joined_on, leftOn: m.left_on }
}
