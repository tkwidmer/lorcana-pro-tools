-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- The Play Hub player a signed-in user says they are (Settings → Play Hub
-- account), keyed by the Ravensburger player id. Unverified on purpose: the
-- link only decides whose standing and cut outlook the tournament pages put
-- first (src/hooks/useRphLink.js). Owner-only under RLS.
CREATE TABLE IF NOT EXISTS public.rph_links (
  user_id    uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id  text        NOT NULL,
  name       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rph_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.rph_links
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
