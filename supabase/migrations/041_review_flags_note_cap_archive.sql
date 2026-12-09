-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Raise a review flag's note cap from 500 to 2000 characters, matching the
-- extension popup's textarea maxlength and NOTE_MAX in src/lib/reviewFlags.js.
ALTER TABLE public.review_flags
  DROP CONSTRAINT review_flags_note_length,
  ADD CONSTRAINT review_flags_note_length CHECK (char_length(note) <= 2000);

-- Archiving: /review hides an archived flag from the queue instead of deleting
-- it, and the coach's shared view lists it under Archived, so a reviewed game
-- stays reachable. Null means active.
ALTER TABLE public.review_flags
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE OR REPLACE FUNCTION public.get_shared_review(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'kind', f.kind, 'duels_id', f.duels_id, 'note', f.note, 'created_at', f.created_at,
           'replay_id', f.replay_id, 'result', f.result, 'opp_name', f.opp_name, 'opp_colors', f.opp_colors,
           'decklist', f.decklist, 'archived_at', f.archived_at
         )) FILTER (WHERE f.user_id IS NOT NULL), '[]'::jsonb)
  FROM public.review_shares s
  LEFT JOIN public.review_flags f ON f.user_id = s.user_id
  WHERE s.token = p_token
  GROUP BY s.user_id;
$$;
