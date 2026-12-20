-- Run this in the Supabase SQL editor: https://supabase.com/dashboard/project/_/sql

-- Ink scouting (Tournament Lookup). A signed-in user records a player's inks
-- at an event when Play Hub shows none; the members of their scouting team
-- see them too. Design: docs/superpowers/specs/2026-12-20-ink-scouting-design.md
--
-- scouted_inks is read through RLS (your rows and your teammates'). The team
-- tables have RLS on and no policies: they are reached only through the
-- SECURITY DEFINER functions below. An account is in at most one team
-- (scouting_team_members' primary key), a member removes only themselves, and
-- a team with no members is deleted.

CREATE TABLE IF NOT EXISTS public.scouting_teams (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  token      text        NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.scouting_team_members (
  user_id   uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  team_id   uuid        NOT NULL REFERENCES public.scouting_teams(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scouting_team_members_team_idx ON public.scouting_team_members (team_id);

ALTER TABLE public.scouting_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scouting_team_members ENABLE ROW LEVEL SECURITY;

-- True when `p_user` is in the caller's scouting team.
CREATE OR REPLACE FUNCTION public.is_scouting_teammate(p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.scouting_team_members me
    JOIN public.scouting_team_members them ON them.team_id = me.team_id
    WHERE me.user_id = auth.uid() AND them.user_id = p_user
  );
$$;

CREATE TABLE IF NOT EXISTS public.scouted_inks (
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id   text        NOT NULL,
  player_id  text        NOT NULL,
  inks       text[]      NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id, player_id),
  CONSTRAINT scouted_inks_valid CHECK (
    cardinality(inks) BETWEEN 1 AND 2
    AND inks <@ ARRAY['amber', 'amethyst', 'emerald', 'ruby', 'sapphire', 'steel']
  )
);

ALTER TABLE public.scouted_inks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON public.scouted_inks
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "teammate_read" ON public.scouted_inks
  FOR SELECT
  USING (public.is_scouting_teammate(user_id));

-- A team's members as [{ id, name }], oldest first. The name is the Google
-- profile name, never the email. Internal: not granted to any role.
CREATE OR REPLACE FUNCTION public.scouting_team_roster(p_team uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', m.user_id,
           'name', COALESCE(u.raw_user_meta_data->>'full_name', 'A player')
         ) ORDER BY m.joined_at), '[]'::jsonb)
  FROM public.scouting_team_members m
  JOIN auth.users u ON u.id = m.user_id
  WHERE m.team_id = p_team;
$$;

-- NULL when the caller has no team, else { token, members }.
CREATE OR REPLACE FUNCTION public.my_scouting_team()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('token', t.token, 'members', public.scouting_team_roster(t.id))
  FROM public.scouting_team_members me
  JOIN public.scouting_teams t ON t.id = me.team_id
  WHERE me.user_id = auth.uid();
$$;

-- Removes the caller from their team; deletes the team when it is empty.
CREATE OR REPLACE FUNCTION public.leave_scouting_team()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team uuid;
BEGIN
  DELETE FROM public.scouting_team_members WHERE user_id = auth.uid() RETURNING team_id INTO v_team;
  DELETE FROM public.scouting_teams t
  WHERE t.id = v_team AND NOT EXISTS (SELECT 1 FROM public.scouting_team_members m WHERE m.team_id = t.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_scouting_team()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF EXISTS (SELECT 1 FROM public.scouting_team_members WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Already in a scouting team';
  END IF;
  INSERT INTO public.scouting_teams DEFAULT VALUES RETURNING id INTO v_team;
  INSERT INTO public.scouting_team_members (user_id, team_id) VALUES (auth.uid(), v_team);
END;
$$;

-- The join page's read: NULL for an unknown token, else { members }.
CREATE OR REPLACE FUNCTION public.get_scouting_invite(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('members', public.scouting_team_roster(t.id))
  FROM public.scouting_teams t
  WHERE t.token = p_token;
$$;

-- Moves the caller into the token's team, leaving any other first.
CREATE OR REPLACE FUNCTION public.join_scouting_team(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT id INTO v_team FROM public.scouting_teams WHERE token = p_token;
  IF v_team IS NULL THEN RAISE EXCEPTION 'Unknown scouting invite'; END IF;
  IF EXISTS (SELECT 1 FROM public.scouting_team_members WHERE user_id = auth.uid() AND team_id = v_team) THEN
    RETURN;
  END IF;
  PERFORM public.leave_scouting_team();
  INSERT INTO public.scouting_team_members (user_id, team_id) VALUES (auth.uid(), v_team);
END;
$$;

-- A new invite token for the caller's team; the old link stops working.
CREATE OR REPLACE FUNCTION public.reset_scouting_invite()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.scouting_teams t
  SET token = encode(extensions.gen_random_bytes(16), 'hex')
  FROM public.scouting_team_members me
  WHERE me.team_id = t.id AND me.user_id = auth.uid();
$$;

-- Supabase grants EXECUTE on new functions to anon and authenticated by
-- default, so revoke from them by name, then grant what each role may call.
REVOKE ALL ON FUNCTION public.is_scouting_teammate(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scouting_team_roster(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.my_scouting_team() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_scouting_team() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_scouting_team() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_scouting_invite(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.join_scouting_team(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_scouting_invite() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_scouting_teammate(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_scouting_team() TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_scouting_team() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_scouting_team() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_scouting_invite(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_scouting_team(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_scouting_invite() TO authenticated;
