import { supabase } from './supabaseClient'

// The signed-in user's coaching sessions in `coaching_sessions` (migration
// 042), their coach share link in `coaching_log_shares`, and a coach's read
// through get_shared_coaching_log(). Row-level security scopes every call to
// the owner. Every call throws on error.

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

const COLUMNS = 'id, session_at, title, coach, notes, takeaways, action_items, games'

export async function loadSessions() {
  return unwrap(await supabase.from('coaching_sessions').select(COLUMNS))
}

export async function createSession(userId, row) {
  return unwrap(await supabase.from('coaching_sessions').insert({ user_id: userId, ...row }).select(COLUMNS).single())
}

export async function updateSession(id, fields) {
  unwrap(await supabase.from('coaching_sessions').update(fields).eq('id', id))
}

export async function deleteSession(id) {
  unwrap(await supabase.from('coaching_sessions').delete().eq('id', id))
}

export async function loadShareToken() {
  return unwrap(await supabase.from('coaching_log_shares').select('token').maybeSingle())?.token ?? null
}

export async function createShareToken(userId) {
  return unwrap(await supabase.from('coaching_log_shares').insert({ user_id: userId }).select('token').single()).token
}

export async function deleteShareToken(userId) {
  unwrap(await supabase.from('coaching_log_shares').delete().eq('user_id', userId))
}

// A coach's view: the owner's sessions, or null when the link was stopped.
export async function loadSharedSessions(token) {
  return unwrap(await supabase.rpc('get_shared_coaching_log', { p_token: token }))
}
