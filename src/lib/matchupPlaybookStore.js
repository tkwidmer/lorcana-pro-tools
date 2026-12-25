import { supabase } from './supabaseClient'
import { noteKey, notesByKey, NOTE_MAX } from './matchupPlaybook'

// The signed-in user's game-plan notes in `matchup_playbook_notes` (migration
// 049). Row-level security scopes every call to the owner. Every call throws
// on error.

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function loadNotes() {
  return notesByKey(unwrap(await supabase.from('matchup_playbook_notes').select('deck_key, opp_key, note')))
}

// An emptied note is deleted, so the table holds only notes with text.
export async function saveNote(userId, deckKey, oppKey, text) {
  const note = text.trim().slice(0, NOTE_MAX)
  const table = supabase.from('matchup_playbook_notes')
  if (!note) {
    unwrap(await table.delete().eq('user_id', userId).eq('deck_key', deckKey).eq('opp_key', oppKey))
  } else {
    unwrap(await table.upsert(
      { user_id: userId, deck_key: deckKey, opp_key: oppKey, note, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,deck_key,opp_key' },
    ))
  }
  return { key: noteKey(deckKey, oppKey), note }
}
