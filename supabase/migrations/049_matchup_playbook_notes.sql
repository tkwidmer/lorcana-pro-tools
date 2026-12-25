-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- The Matchup Playbook's game-plan notes: one per deck and opposing ink pair.
-- deck_key is the duels.ink deck id or the list's fingerprint, opp_key the ink
-- pair as matchupKey() gives it (src/lib/matchupPlaybookStore.js). Owner-only
-- under RLS.
CREATE TABLE IF NOT EXISTS public.matchup_playbook_notes (
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deck_key   text        NOT NULL,
  opp_key    text        NOT NULL,
  note       text        NOT NULL CHECK (char_length(note) BETWEEN 1 AND 4000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, deck_key, opp_key)
);

ALTER TABLE public.matchup_playbook_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.matchup_playbook_notes
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
