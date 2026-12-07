import { supabase } from './supabaseClient'

// The signed-in user's review flags in `review_flags` (migration 036). Every
// call throws on error.

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function loadFlags() {
  return unwrap(await supabase.from('review_flags').select('kind, duels_id, note, created_at'))
}

// Flags queued by the extension; one flagged twice keeps its first note.
export async function addFlags(userId, flags) {
  const rows = flags.map(f => ({ user_id: userId, kind: f.kind, duels_id: f.duels_id, note: f.note, created_at: f.created_at }))
  unwrap(await supabase.from('review_flags').upsert(rows, { onConflict: 'user_id,kind,duels_id', ignoreDuplicates: true }))
}

export async function removeFlag(userId, flag) {
  unwrap(await supabase.from('review_flags').delete().eq('user_id', userId).eq('kind', flag.kind).eq('duels_id', flag.duels_id))
}
