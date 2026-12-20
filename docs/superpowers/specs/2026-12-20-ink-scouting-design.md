# Ink scouting with partners: design

Date: 2026-12-20. Status: awaiting approval.

## Why

Many events hide deck inks on Play Hub (Desert Valley Showdown CCQ 1225619 shows none). At those events Tournament Lookup's Pairings, Standings, ink filter, Metagame and Matchups have nothing to show, and what a player learns by walking the room stays in their head. The only place to record an opponent's inks today is the per-match picker in a player's match history, saved in one browser and read only by the share card.

The owner wants to record a player's inks from the pairings, keep them on the account, and have teammates see each other's scouting.

## Goals

- Record a player's inks at an event in one tap from Pairings when Play Hub shows none.
- Scouted inks follow the account (Supabase), not the browser.
- Link accounts with a share link; linked accounts see all of each other's scouted inks.
- Scouted inks appear everywhere inks already appear on Tournament Lookup.

## Non-goals

- The Worlds and DLC hubs, the Discord bot and the results archive. Tournament Lookup only.
- Scouting full decklists or notes. Inks only.
- Play/draw: it stays as it is, per match, in the browser.
- Logins on Team Tracker teams. Scouting partners are separate from the public team directory.

## Anti-goals

- A scouted pair passing for Play Hub's own. Scouted inks are always marked, and Play Hub's inks always win.
- Scouting visible to anyone the owner did not link with.
- An account's email shown to someone who merely holds a link.

## Approaches

1. **Scouting partners, linked in pairs (chosen).** Each account has one invite link. A signed-in person who opens it and confirms is linked with its owner, both ways. Each side sees everything the other scouted. This is what the owner described ("a share link that links the two players as part of the pair"). Smallest build: one table of links, no group to name, own or leave. Ceiling: a team of five needs every pair linked, since A–B and A–C do not link B with C.
2. **Scouting teams.** One team, one link, everyone who joins sees everyone's. Fewer clicks for three or more people, but needs a team's creation, name, owner, leaving and the one-team-or-many question. The upgrade path if pair links get tedious.
3. **Logins on Team Tracker teams.** Reuses the public directory, but only admin-created teams could scout and a team's public roster (Play Hub players) is not its set of logins.

## What the user sees

**Pairings tab (and the bracket).** A player with no Play Hub inks shows a small "+ inks" button, for a signed-in user. It opens the six ink toggles in place; picking one or two saves at once, and deselecting both clears. A scouted pair shows as the usual ink icons inside a dashed ring, with a tooltip naming who scouted it ("Scouted by you" or the partner's name). Tapping a scouted pair reopens the picker. Signed out, the button reads "Log in to scout inks" and links to `/login`.

**Everywhere else on Tournament Lookup.** Scouted inks fill in where Play Hub's are missing: Standings rows, the ink filter, Favorites and Teams rows, Metagame, Matchups, Conversion and Best Of, and the share card's opponent inks. Metagame and Matchups get one line when any inks are scouted: "Includes scouted inks for N players."

**Match history.** The per-match opponent-ink picker is replaced by the same per-player scouting, so there is one way to record inks. Inks saved in the browser by the old picker are no longer read. Play/draw is unchanged.

**Settings → Scouting partners.** Your invite link with Copy and Reset, and the list of linked partners by name, each with Remove. Reset makes the old link dead; existing partners stay.

**`/scouting/join/<token>`.** Signed out: a prompt to log in, returning here. Signed in: "Link scouting with <name>? You will each see the inks the other scouts." and a Link button. An unknown token, or your own link, says so.

## Rules

- A scouted pair is one or two inks for one player at one event, per account: `(user, event, player)`.
- Which pair shows for a player, in order: Play Hub's; your own; otherwise the partner's most recently saved.
- Linking is mutual and needs the invitee's confirmation. Either side can remove it; removal is mutual.
- Partners see your scouting for every event, past and future, while linked.
- Scouting needs sign-in. It is not supporter-gated: Tournament Lookup is free.

## How it is built

**Database (migration `045_ink_scouting.sql`).**

- `scouted_inks (user_id, event_id text, player_id text, inks text[], updated_at)`, primary key `(user_id, event_id, player_id)`, a check that `inks` holds one or two of the six inks, lowercase and sorted. RLS: the owner may do everything; a partner may select (`user_id = auth.uid() OR is_scouting_partner(user_id)`).
- `scouting_invites (user_id primary key, token unique default random hex)`, owner-only RLS, as `review_shares`.
- `scouting_partners (user_id, partner_id)`, primary key on both, two rows per link. RLS: select your own rows only. No insert or delete policy: rows change only through the functions.
- `is_scouting_partner(uuid)`: SECURITY DEFINER, true when a row links `auth.uid()` to the given user.
- `get_scouting_invite(token)`: the inviter's display name for the join page (callable by anon and authenticated), null for an unknown token.
- `accept_scouting_invite(token)`: inserts both rows for `auth.uid()` and the token's owner; raises on an unknown token or the caller's own.
- `remove_scouting_partner(uuid)`: deletes both rows.
- `list_scouting_partners()`: each partner's id and display name.
- Display name is the Google profile name (`auth.users.raw_user_meta_data->>'full_name'`), never the email.

**Client.**

- `src/lib/scoutedInks.js` (pure, unit-tested): `resolveScouted(rows, userId)` picks one pair per player by the order above and keeps who scouted it; `withScoutedInks(matches, scouted)` stamps a pair onto every match relationship that has no Play Hub label, the way the Worlds Hub's `withDeckInks()` does, so every ink tab works unchanged; a count of scouted players for the note.
- `src/lib/scoutedInksStore.js` (Supabase I/O): load an event's rows (RLS returns yours and your partners'), save, clear, and the invite and partner calls.
- `src/components/ScoutInks.jsx`: the button, the picker (the `ColorPicker` moved out of `PlayerMatchHistory`) and the dashed-ring display. Used by `MatchesTab`, `EliminationBracket` and `PlayerMatchHistory` through one optional prop, so the hubs, which do not pass it, are unchanged.
- `TournamentLookupPage`: loads the event's scouted rows on event load and on each live refresh, and feeds `withScoutedInks(allMatches, scouted)` to everything that reads matches.
- `SettingsPage`: the Scouting partners card. `ScoutingJoinPage` at `/scouting/join/:token`, outside the supporter gate.

**Tests.** `scoutedInks.test.js`: Play Hub wins; own over a partner's; the latest partner wins; stamping leaves labelled relationships alone; clearing. The SQL functions are checked by hand against the database with two accounts' ids before the PR (accept, the partner's select, remove, a stranger's select returning nothing).

## Known ceilings

- Pair links do not chain: three people need three links. Upgrade path: scouting teams (approach 2).
- A leaked invite link lets a stranger link with you and read your scouting until you remove them. They must be signed in and you see them by name in Settings; Reset kills the link.
- Two partners who disagree on a player's inks see their own pair, not a vote.
- The old browser-only opponent inks are dropped, not migrated.
