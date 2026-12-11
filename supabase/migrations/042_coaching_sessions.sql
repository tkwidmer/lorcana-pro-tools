-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Coaching Log (/coaching-log): one row per coaching session, with its notes
-- (plain text with light markup, src/lib/noteMarkup.js), key takeaways, a
-- checklist of action items and copies of the Review Queue games gone through
-- in it. Owner-only under RLS (src/lib/coachingLogStore.js).
CREATE TABLE IF NOT EXISTS public.coaching_sessions (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_at   timestamptz NOT NULL,
  title        text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  coach        text        NOT NULL DEFAULT '' CHECK (char_length(coach) <= 80),
  notes        text        NOT NULL DEFAULT '' CHECK (char_length(notes) <= 20000),
  -- ["text", ...]
  takeaways    jsonb       NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(takeaways) = 'array'),
  -- [{ "text": "...", "done": false }, ...]
  action_items jsonb       NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(action_items) = 'array'),
  -- review_flags rows copied at attach time (kind, duels_id, note, created_at,
  -- replay_id, result, opp_name, opp_colors, decklist), so deleting a flag
  -- later doesn't empty the session and the coach link needs no flag access.
  games        jsonb       NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(games) = 'array'),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS coaching_sessions_user_session_at
  ON public.coaching_sessions (user_id, session_at DESC);

ALTER TABLE public.coaching_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.coaching_sessions
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Coaching Log sharing, separate from the Review Queue's link. A coach opens
-- /coaching-log/shared/<token> without an account and reads the owner's
-- sessions through get_shared_coaching_log(). Deleting the row (Stop sharing)
-- kills the link.
CREATE TABLE IF NOT EXISTS public.coaching_log_shares (
  user_id    uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token      text        NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.coaching_log_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.coaching_log_shares
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- NULL for an unknown token, else the owner's sessions (possibly an empty array).
CREATE OR REPLACE FUNCTION public.get_shared_coaching_log(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', c.id, 'session_at', c.session_at, 'title', c.title, 'coach', c.coach, 'notes', c.notes,
           'takeaways', c.takeaways, 'action_items', c.action_items, 'games', c.games
         )) FILTER (WHERE c.id IS NOT NULL), '[]'::jsonb)
  FROM public.coaching_log_shares s
  LEFT JOIN public.coaching_sessions c ON c.user_id = s.user_id
  WHERE s.token = p_token
  GROUP BY s.user_id;
$$;

REVOKE ALL ON FUNCTION public.get_shared_coaching_log(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_coaching_log(text) TO anon, authenticated;
