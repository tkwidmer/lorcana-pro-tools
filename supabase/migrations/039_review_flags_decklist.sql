-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- The owner's decklist for each flagged game, as match history gives it
-- ([{cardId, count}]), saved by /review alongside the other history details
-- so the coach's shared view can link to it (a duels.ink deck import link).
ALTER TABLE public.review_flags
  ADD COLUMN IF NOT EXISTS decklist jsonb;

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
           'decklist', f.decklist
         )) FILTER (WHERE f.user_id IS NOT NULL), '[]'::jsonb)
  FROM public.review_shares s
  LEFT JOIN public.review_flags f ON f.user_id = s.user_id
  WHERE s.token = p_token
  GROUP BY s.user_id;
$$;
