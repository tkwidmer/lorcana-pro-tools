-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Raise a review flag's note cap from 500 to 2000 characters, matching the
-- extension popup's textarea maxlength and NOTE_MAX in src/lib/reviewFlags.js.
ALTER TABLE public.review_flags
  DROP CONSTRAINT review_flags_note_length,
  ADD CONSTRAINT review_flags_note_length CHECK (char_length(note) <= 2000);
