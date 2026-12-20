# Ink scouting with a scouting team: design

Date: 2026-12-20. Status: approved 2026-12-20, with leave-only membership.

## Why

Many events hide deck inks on Play Hub (Desert Valley Showdown CCQ 1225619 shows none). At those events Tournament Lookup's Pairings, Standings, ink filter, Metagame and Matchups have nothing to show, and what a player learns by walking the room stays in their head. The only place to record an opponent's inks today is the per-match picker in a player's match history, saved in one browser and read only by the share card.

The owner wants to record a player's inks from the pairings, keep them on the account, and have teammates see each other's scouting.

## Goals

- Record a player's inks at an event in one tap from Pairings when Play Hub shows none.
- Scouted inks follow the account (Supabase), not the browser.
- A scouting team of any size, joined by a share link; every member sees every other member's scouted inks.
- Scouted inks appear everywhere inks already appear on Tournament Lookup.

## Non-goals

- The Worlds and DLC hubs, the Discord bot and the results archive. Tournament Lookup only.
- Scouting full decklists or notes. Inks only.
- Play/draw: it stays as it is, per match, in the browser.
- Logins on Team Tracker teams. A scouting team is separate from the public team directory.
- More than one scouting team per account.

## Anti-goals

- A scouted pair passing for Play Hub's own. Scouted inks are always marked, and Play Hub's inks always win.
- Scouting visible to anyone outside the scouting team.
- An account's email shown to someone who merely holds a link.

## Approaches

1. **Scouting team (chosen).** A team has one invite link. A signed-in person who opens it and confirms joins, and every member sees every member's scouting. An account is in one team at a time. The owner asked for three or more players all seeing each other's scouting, which this does with one link.
2. **Partners linked in pairs.** One table of links and nothing to own or leave, but links do not chain: A–B and A–C do not link B with C, so a team of five needs ten links. Ruled out by the owner.
3. **Logins on Team Tracker teams.** Reuses the public directory, but only admin-created teams could scout and a team's public roster (Play Hub players) is not its set of logins.

## What the user sees

**Pairings tab.** A player with no Play Hub inks shows a small dashed "+" button. It opens the six ink toggles in place; picking one or two saves at once, and deselecting both clears. A scouted pair shows as the usual ink icons inside a dashed ring, with a tooltip naming who scouted it ("Scouted by you" or the teammate's name). Tapping a scouted pair reopens the picker. Signed out, the button opens a "Log in to scout inks" link to `/login`. The Bracket tab shows no inks at all, so it has no scouting.

**Everywhere else on Tournament Lookup.** Scouted inks fill in where Play Hub's are missing: Standings rows, the ink filter, Favorites and Teams rows, Metagame, Matchups, Conversion and Best Of, and the share card's opponent inks. Metagame, Matchups, Conversion and Best Of get one line when any inks are scouted: "Includes scouted inks for N players."

**Match history.** The per-match opponent-ink picker is replaced by the same per-player scouting, so there is one way to record inks. Inks saved in the browser by the old picker are no longer read. Play/draw is unchanged. The DLC hub uses the same match history without scouting, so its Opp Inks column is now Play Hub's inks, read-only.

**Settings → Scouting team.** With no team: a "Start a scouting team" button. In a team: the invite link with Copy and Reset, the members by name, and "Leave team". Reset makes the old link dead; members stay.

**`/scouting/join/<token>`.** Signed out: "Log in, then open this link again." Signed in: "Join this scouting team? You and its members (<names>) will see the inks each of you scouts." and a Join button. If you are already in another team it adds "You will leave your current team." An unknown token, or your own team's link, says so.

## Rules

- A scouted pair is one or two inks for one player at one event, per account: `(user, event, player)`.
- Which pair shows for a player, in order: Play Hub's; your own; otherwise the teammate's most recently saved.
- An account is in at most one scouting team. Joining another leaves the first.
- A team has no owner: any member can reset the link, and a member can remove only themselves (Leave team). A team with no members is deleted.
- Members see your scouting for every event, past and future, while you are in the team. Leaving ends that at once, both ways; your scouted inks stay yours.
- Scouting needs sign-in. It is not supporter-gated: Tournament Lookup is free.

## How it is built

**Database (migration `046_ink_scouting.sql`).**

- `scouted_inks (user_id, event_id text, player_id text, inks text[], updated_at)`, primary key `(user_id, event_id, player_id)`, a check that `inks` holds one or two of the six inks, lowercase and sorted. RLS: the owner may do everything; a teammate may select (`user_id = auth.uid() OR is_scouting_teammate(user_id)`).
- `scouting_teams (id, token unique default random hex, created_at)` and `scouting_team_members (user_id primary key, team_id, joined_at)`: the primary key on `user_id` is the one-team rule. RLS on, with no policies: both tables are reached only through the functions below, all SECURITY DEFINER with `search_path = public`.
- `is_scouting_teammate(uuid)`: true when the given user is in the caller's team.
- `my_scouting_team()`: null, or the caller's team: its token and its members' ids and display names.
- `create_scouting_team()`: a new team with the caller as its member; raises if the caller is in one.
- `get_scouting_invite(token)`: the team's member names for the join page (callable by anon and authenticated), null for an unknown token.
- `join_scouting_team(token)`: moves the caller into the token's team (leaving any other, deleting it if empty); raises on an unknown token.
- `leave_scouting_team()`: deletes the caller's membership, and the team when it is empty.
- `reset_scouting_invite()`: a new token for the caller's team.
- Display name is the Google profile name (`auth.users.raw_user_meta_data->>'full_name'`), never the email.

**Client.**

- `src/lib/scoutedInks.js` (pure, unit-tested): `resolveScouted(rows, userId, names)` picks one pair per player by the order above and keeps who scouted it; `withScoutedInks(matches, scouted)` stamps a pair onto every match relationship that has no Play Hub label, the way the Worlds Hub's `withDeckInks()` does, so every ink tab works unchanged; a count of scouted players for the note.
- `src/lib/scoutedInksStore.js` (Supabase I/O): load an event's rows (RLS returns yours and your teammates'), save, clear, and the team calls.
- `src/components/ScoutInks.jsx`: the button, the picker (the `ColorPicker` moved out of `PlayerMatchHistory`) and the dashed-ring display. Used by `MatchesTab` and `PlayerMatchHistory` through one optional `scout` prop; the hubs do not pass it.
- `TournamentLookupPage`: loads the event's scouted rows and the team's names on event load and every 60 seconds, and feeds `withScoutedInks(allMatches, scouted)` to everything that reads matches.
- `SettingsPage`: the Scouting team card. `ScoutingJoinPage` at `/scouting/join/:token`, outside the supporter gate.

**Tests.** `scoutedInks.test.js`: Play Hub wins; own over a teammate's; the latest teammate wins; stamping leaves labelled relationships alone; clearing. The migration and its rules were run against the database inside a transaction that rolls back, as four accounts: create, two joins, each member seeing all three rows and the outsider one, a teammate unable to edit or forge a row, the team tables and the roster function closed, leave ending it both ways, reset killing the old link, joining a second team leaving the first, an empty team deleted.

## Known ceilings

- One team per account: someone who scouts with two separate groups has to switch.
- Nobody can remove another member (the owner's call). A stranger who joins through a leaked link shows by name in Settings and stays until they leave; Reset stops further joins, and the remedy is for the real members to leave and start a new team. An owner who can remove members is the upgrade.
- Two teammates who disagree on a player's inks each see their own pair, not a vote.
- The old browser-only opponent inks are dropped, not migrated.
