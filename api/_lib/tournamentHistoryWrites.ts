import { getSupabaseServiceClient } from './discordSupabase.js'

// Service-role writes to the tournament_history_* tables
// (supabase/migrations/008_tournament_history.sql): the admin import and the
// admin marks on an archived event. Those tables have zero RLS policies, so
// the service-role client is the only way in; tournamentHistorySupabase.ts
// holds the reads.

export interface EventUpsertInput {
  rphEventId: string
  eventName: string
  eventUrl: string
  storeName: string | null
  gameplayFormat: string | null
  topCutSize: number | null
  totalSwissRounds: number
  hasElimination: boolean
  startingPlayerCount: number | null
  eventDate: string | null
  rawEventDetails: unknown
  importedBy: string
  eventConfigurationTemplate: string | null
  eventTier: string | null
}

export async function upsertEvent(input: EventUpsertInput): Promise<string> {
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('tournament_history_events')
    .upsert(
      {
        rph_event_id: input.rphEventId,
        event_name: input.eventName,
        event_url: input.eventUrl,
        store_name: input.storeName,
        gameplay_format: input.gameplayFormat,
        top_cut_size: input.topCutSize,
        total_swiss_rounds: input.totalSwissRounds,
        has_elimination: input.hasElimination,
        starting_player_count: input.startingPlayerCount,
        event_date: input.eventDate,
        raw_event_details: input.rawEventDetails,
        imported_by: input.importedBy,
        event_configuration_template: input.eventConfigurationTemplate,
        event_tier: input.eventTier,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'rph_event_id' }
    )
    .select('id')
    .single()

  if (error) throw error
  return data.id
}

export interface StandingRow {
  rphPlayerId: string
  playerName: string
  rank: number | null
  matchPoints: number | null
  record: string | null
  madeTopCut: boolean
  madeDayTwo: boolean
}

export async function upsertStandings(eventId: string, rows: StandingRow[]): Promise<number> {
  if (rows.length === 0) return 0
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('tournament_history_standings').upsert(
    rows.map((r) => ({
      event_id: eventId,
      rph_player_id: r.rphPlayerId,
      player_name: r.playerName,
      rank: r.rank,
      match_points: r.matchPoints,
      record: r.record,
      made_top_cut: r.madeTopCut,
      made_day_two: r.madeDayTwo,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: 'event_id,rph_player_id' }
  )
  if (error) throw error
  return rows.length
}

// Sets the ink pair on the given standings of one event (the admin ink-pair
// upload). An upsert on the existing (event_id, rph_player_id) rows writes
// every pair in one request; player_name is sent only because it is NOT NULL.
export async function setStandingInks(
  eventId: string,
  rows: Array<{ playerId: string; playerName: string; inks: string[] }>
): Promise<void> {
  if (rows.length === 0) return
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('tournament_history_standings').upsert(
    rows.map((r) => ({
      event_id: eventId,
      rph_player_id: r.playerId,
      player_name: r.playerName,
      inks: r.inks,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: 'event_id,rph_player_id' }
  )
  if (error) throw error
}

// Stores an event's Best Of winners (rph player ids), replacing any earlier ones.
export async function setBestOfWinners(eventDbId: string, playerIds: string[]): Promise<void> {
  const supabase = getSupabaseServiceClient()
  const cleared = await supabase.from('tournament_history_standings').update({ won_best_of: false }).eq('event_id', eventDbId).eq('won_best_of', true)
  if (cleared.error) throw cleared.error
  if (playerIds.length === 0) return
  const { error } = await supabase.from('tournament_history_standings').update({ won_best_of: true }).eq('event_id', eventDbId).in('rph_player_id', playerIds)
  if (error) throw error
}

export async function setBestOfPrizing(eventDbId: string, on: boolean): Promise<void> {
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('tournament_history_events').update({ best_of_prizing: on }).eq('id', eventDbId)
  if (error) throw error
}

export interface MatchRow {
  rphMatchId: string
  roundNumber: number
  phaseName: string | null
  tableNumber: number | null
  player1Id: string
  player1Name: string | null
  player2Id: string | null
  player2Name: string | null
  winnerId: string | null
  isBye: boolean
  isDraw: boolean
  gamesWonByWinner: number | null
  gamesWonByLoser: number | null
}

export async function upsertMatches(eventId: string, rows: MatchRow[]): Promise<number> {
  if (rows.length === 0) return 0
  const supabase = getSupabaseServiceClient()
  const { error } = await supabase.from('tournament_history_matches').upsert(
    rows.map((r) => ({
      event_id: eventId,
      rph_match_id: r.rphMatchId,
      round_number: r.roundNumber,
      phase_name: r.phaseName,
      table_number: r.tableNumber,
      player1_id: r.player1Id,
      player1_name: r.player1Name,
      player2_id: r.player2Id,
      player2_name: r.player2Name,
      winner_id: r.winnerId,
      is_bye: r.isBye,
      is_draw: r.isDraw,
      games_won_by_winner: r.gamesWonByWinner,
      games_won_by_loser: r.gamesWonByLoser,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: 'event_id,rph_match_id' }
  )
  if (error) throw error
  return rows.length
}

// Marks (or unmarks) a player as disqualified from an event. False when the
// player has no standing there.
export async function setStandingDisqualified(eventDbId: string, playerId: string, on: boolean): Promise<boolean> {
  const supabase = getSupabaseServiceClient()
  const { data, error } = await supabase
    .from('tournament_history_standings')
    .update({ disqualified: on })
    .eq('event_id', eventDbId)
    .eq('rph_player_id', playerId)
    .select('id')
  if (error) throw error
  return data.length > 0
}
