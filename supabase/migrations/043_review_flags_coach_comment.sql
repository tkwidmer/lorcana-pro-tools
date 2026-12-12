-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- A coach's comment on a flagged game, left from the share link
-- (/review/shared/<token>) without an account. One comment per game, capped
-- like the owner's note (NOTE_MAX in src/lib/reviewFlags.js). The coach has no
-- session, so the write goes through set_shared_review_comment(), a SECURITY
-- DEFINER function that changes this one column on a flag of the token's
-- owner. The owner reads it on /review.
ALTER TABLE public.review_flags
  ADD COLUMN IF NOT EXISTS coach_comment text NOT NULL DEFAULT ''
    CONSTRAINT review_flags_coach_comment_length CHECK (char_length(coach_comment) <= 2000);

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
           'decklist', f.decklist, 'archived_at', f.archived_at, 'coach_comment', f.coach_comment
         )) FILTER (WHERE f.user_id IS NOT NULL), '[]'::jsonb)
  FROM public.review_shares s
  LEFT JOIN public.review_flags f ON f.user_id = s.user_id
  WHERE s.token = p_token
  GROUP BY s.user_id;
$$;

-- Raises when the token is stopped or the game is gone, so the coach's page
-- never reports a comment saved that wasn't.
CREATE OR REPLACE FUNCTION public.set_shared_review_comment(p_token text, p_kind text, p_duels_id text, p_comment text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.review_flags f
     SET coach_comment = p_comment
    FROM public.review_shares s
   WHERE s.token = p_token AND f.user_id = s.user_id AND f.kind = p_kind AND f.duels_id = p_duels_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This game is no longer shared';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_shared_review_comment(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_shared_review_comment(text, text, text, text) TO anon, authenticated;
