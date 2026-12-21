-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Tournament History: whether a player was disqualified from an event. Play
-- Hub doesn't say, so an admin marks it on the event's results page. It is the
-- bare fact only: no reason is stored. The import's standings upsert does not
-- send the column, so a mark survives a re-import.
ALTER TABLE public.tournament_history_standings
  ADD COLUMN IF NOT EXISTS disqualified boolean NOT NULL DEFAULT false;

-- The pairing-badges lookup: which of these players has a disqualification.
CREATE INDEX IF NOT EXISTS tournament_history_standings_disqualified_idx
  ON public.tournament_history_standings (rph_player_id)
  WHERE disqualified;
