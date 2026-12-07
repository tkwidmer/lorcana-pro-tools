-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Review Queue sharing. A coach opens /review/shared/<token> without an
-- account and sees the owner's current flags through get_shared_review(),
-- a SECURITY DEFINER function that returns the flags of the token's owner and
-- nothing else. Deleting the review_shares row (Stop sharing) kills the link.
--
-- The coach can't read the owner's duels.ink match history, so the owner's
-- /review saves what it resolves there onto each flag: the replay id (a game
-- flag's link) and the result, opponent and inks.

ALTER TABLE public.review_flags
  ADD COLUMN IF NOT EXISTS replay_id  text,
  ADD COLUMN IF NOT EXISTS result     text,
  ADD COLUMN IF NOT EXISTS opp_name   text,
  ADD COLUMN IF NOT EXISTS opp_colors text;

CREATE TABLE IF NOT EXISTS public.review_shares (
  user_id    uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token      text        NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.review_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.review_shares
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- NULL for an unknown token, else the owner's flags (possibly an empty array).
CREATE OR REPLACE FUNCTION public.get_shared_review(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'kind', f.kind, 'duels_id', f.duels_id, 'note', f.note, 'created_at', f.created_at,
           'replay_id', f.replay_id, 'result', f.result, 'opp_name', f.opp_name, 'opp_colors', f.opp_colors
         )) FILTER (WHERE f.user_id IS NOT NULL), '[]'::jsonb)
  FROM public.review_shares s
  LEFT JOIN public.review_flags f ON f.user_id = s.user_id
  WHERE s.token = p_token
  GROUP BY s.user_id;
$$;

REVOKE ALL ON FUNCTION public.get_shared_review(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_review(text) TO anon, authenticated;
