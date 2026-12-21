-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Tournament History: whether a player was the Best Of winner on their two-ink
-- pair. A pair's promo is settled when the pair goes out, so the import reads
-- the winner from Play Hub's standings of the last round any of the pair's
-- players was in a match, and stores it here (an ink-pair upload does too).
-- The player page shows it when the event paid Best Of prizing. The standings
-- upsert does not send the column.
ALTER TABLE public.tournament_history_standings
  ADD COLUMN IF NOT EXISTS won_best_of boolean NOT NULL DEFAULT false;

-- Events already imported: the best final rank on each pair, what the player
-- page showed until now. Re-import an event to settle it by round.
UPDATE public.tournament_history_standings s
  SET won_best_of = true
  FROM (
    SELECT event_id, inks, min(rank) AS rank
    FROM public.tournament_history_standings
    WHERE array_length(inks, 1) = 2 AND rank IS NOT NULL
    GROUP BY event_id, inks
  ) best
  WHERE s.event_id = best.event_id AND s.inks = best.inks AND s.rank = best.rank;
