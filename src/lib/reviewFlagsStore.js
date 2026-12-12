import { supabase } from './supabaseClient'

// The signed-in user's review flags in `review_flags` (migrations 036–043),
// their coach share link in `review_shares`, and a coach's read and comment through
// get_shared_review() and set_shared_review_comment(). Every call throws on error.

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

const byFlag = (query, userId, flag) => query.eq('user_id', userId).eq('kind', flag.kind).eq('duels_id', flag.duels_id)

export async function loadFlags() {
  return unwrap(await supabase.from('review_flags').select('kind, duels_id, note, created_at, replay_id, result, opp_name, opp_colors, decklist, archived_at, coach_comment'))
}

// Flags queued by the extension; one flagged twice keeps its first note.
export async function addFlags(userId, flags) {
  const rows = flags.map(f => ({ user_id: userId, kind: f.kind, duels_id: f.duels_id, note: f.note, created_at: f.created_at }))
  unwrap(await supabase.from('review_flags').upsert(rows, { onConflict: 'user_id,kind,duels_id', ignoreDuplicates: true }))
}

export async function updateFlag(userId, flag, fields) {
  unwrap(await byFlag(supabase.from('review_flags').update(fields), userId, flag))
}

export async function removeFlag(userId, flag) {
  unwrap(await byFlag(supabase.from('review_flags').delete(), userId, flag))
}

export async function loadShareToken() {
  return unwrap(await supabase.from('review_shares').select('token').maybeSingle())?.token ?? null
}

export async function createShareToken(userId) {
  return unwrap(await supabase.from('review_shares').insert({ user_id: userId }).select('token').single()).token
}

export async function deleteShareToken(userId) {
  unwrap(await supabase.from('review_shares').delete().eq('user_id', userId))
}

// A coach's view: the owner's flags, or null when the link was stopped.
export async function loadSharedFlags(token) {
  return unwrap(await supabase.rpc('get_shared_review', { p_token: token }))
}

// The coach's comment on one of those flags; throws once the link is stopped.
export async function saveSharedComment(token, flag, comment) {
  unwrap(await supabase.rpc('set_shared_review_comment', { p_token: token, p_kind: flag.kind, p_duels_id: flag.duels_id, p_comment: comment }))
}
