import { supabase } from './supabaseClient'

// Supabase I/O for ink scouting (migration 045): the scouted_inks rows and
// the scouting team's functions. Every call throws on error.

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

// The event's rows the signed-in user may see: their own and their teammates'.
export async function loadScouted(eventId) {
  return unwrap(await supabase.from('scouted_inks').select('user_id, player_id, inks, updated_at').eq('event_id', eventId))
}

// Saves a player's inks at an event; an empty selection clears them.
export async function saveScouted(userId, eventId, playerId, inks) {
  const key = { user_id: userId, event_id: String(eventId), player_id: String(playerId) }
  if (inks.length) unwrap(await supabase.from('scouted_inks').upsert({ ...key, inks, updated_at: new Date().toISOString() }))
  else unwrap(await supabase.from('scouted_inks').delete().match(key))
}

// null, or { token, members: [{ id, name }] }.
export const loadScoutingTeam = async () => unwrap(await supabase.rpc('my_scouting_team'))
export const createScoutingTeam = async () => unwrap(await supabase.rpc('create_scouting_team'))
export const leaveScoutingTeam = async () => unwrap(await supabase.rpc('leave_scouting_team'))
export const resetScoutingInvite = async () => unwrap(await supabase.rpc('reset_scouting_invite'))
// null for an unknown link, else { members: [{ id, name }] }.
export const loadScoutingInvite = async (token) => unwrap(await supabase.rpc('get_scouting_invite', { p_token: token }))
export const joinScoutingTeam = async (token) => unwrap(await supabase.rpc('join_scouting_team', { p_token: token }))
