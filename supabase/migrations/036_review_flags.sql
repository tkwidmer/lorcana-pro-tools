-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Games flagged for later review (e.g. with a coach) from the InkbornForge
-- extension's popup, on a duels.ink game (/game/<id>) or replay
-- (/replay/<id>) tab. The extension queues flags locally; /review uploads
-- them here when the signed-in user opens it (src/lib/reviewFlagsStore.js).
-- Owner-only under RLS.
CREATE TABLE IF NOT EXISTS public.review_flags (
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind       text        NOT NULL CHECK (kind IN ('game', 'replay')),
  duels_id   text        NOT NULL,
  note       text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, duels_id)
);

ALTER TABLE public.review_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.review_flags
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
