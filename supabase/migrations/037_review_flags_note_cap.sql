-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Cap a review flag's note at 500 characters, matching the extension popup's
-- textarea maxlength.
ALTER TABLE public.review_flags
  ADD CONSTRAINT review_flags_note_length CHECK (char_length(note) <= 500);
