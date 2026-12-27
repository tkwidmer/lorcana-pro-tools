---
name: ravensburger-tournament-api
description: The undocumented Ravensburger Play Hub API, from this repo's two clients. Read before editing tournamentApi.js, tournamentStructure.js, tournamentStandings.js, cutAnalysis.js, tournamentInks.js, api/tournament.ts, api/_lib/discordTournamentApi.ts, Tournament Lookup, the Worlds and DLC hubs or the Discord /tournament commands, or before reading player inks (deck descriptors, on matches only) or decklists (401 so far); match data needs a second host.
---

# Ravensburger Play Hub Tournament API

There is **no official API documentation** for the Ravensburger Play Hub
tournament API (confirmed — no `api-docs`-style endpoint, no published
reference). `src/lib/tournamentApi.js` (browser client, via the
`/api/tournament` proxy) and `api/_lib/discordTournamentApi.ts` (a
standalone port used by the Discord bot, since that serverless function
isn't behind `/api/tournament`) are both hand-written against observed
upstream behavior — they *are* the documentation. Don't assume standard
REST/pagination conventions without checking these files; the upstream has
already surprised this repo once (see below).

## When to use

Before touching:
- `src/lib/tournamentApi.js` — the fetches: `fetchEventDetails`,
  `fetchEventMatches`/`fetchAllRoundMatches`, `fetchAllRegistrations`,
  `fetchAllStandings`, `fetchDeck`, `fetchSetChamps`. It re-exports the three
  pure libs that read the responses, so older `from './tournamentApi'`
  imports still resolve:
  - `src/lib/tournamentStructure.js` — `extractEventId`, `withPhasePoints`,
    `phaseCuts`, `getTournamentStructure`
  - `src/lib/tournamentStandings.js` — `matchResultForPlayer`, `swissStats`,
    `tiebreakers`, `liveStandings`, `roundProgress`, `standingsAfterRound`,
    `registrationsToRosterEntries`
  - `src/lib/cutAnalysis.js` — `analyzeAdvancement`, `projectCut`,
    `analyzeId`, `cutResult`
- `api/tournament.ts` — the Vercel proxy this all routes through (see
  `vercel-proxy-pattern` skill for the general proxy shape; this file has
  tournament-API-specific routing on top of it)
- `api/_lib/discordTournamentApi.ts` — the Discord bot's standalone port of
  the same logic (kept in sync manually, not shared source)
- `TournamentLookupPage`, `WorldsHubPage`, `DlcHubPage` and the Stream
  Overlay panel and caster notes — consumers of standings/structure data
- The Discord `/tournament` and `/favorite` commands and
  `api/discord-tournament-tick.ts`

## Two upstream hosts — one API

`api/tournament.ts` defines two base URLs:

- `RAVEN_BASE = https://api.ravensburgerplay.com/api/v2` — `event`,
  `registrations`, `standings`
- `HYDRA_BASE = https://api.cloudflare.ravensburgerplay.com/hydraproxy/api/v2`
  — `matches`, `store`

Hydra is a Cloudflare-fronted **cache of the same API** (the Play Hub POSTs
`hydraproxy/cache/invalidate` after its own mutations). Match lists once
401'd on `RAVEN_BASE` without a session; as of Nov 2026 they are public on
both hosts, so the split is now only about caching. If a new endpoint 401s
on one host, try the other before concluding the data needs a session.

**The API is documented — inside the Play Hub's own bundle.** The
`tcg.ravensburgerplay.com/_next/static/chunks/*.js` files ship the generated
API client: every operation as `"<operationId>",0,e=>(e.client??X).get({security:[...],url:"/api/..."})`
(1,486 operations in Nov 2026, 640 outside `/api/v2/admin` and
`/api/v2/organize`). Grep the current chunk set for `url:"/api/` to list
them, and probe a GET with plain `curl` to learn whether it needs auth: the
`security` array lists what the client *can* send, not what the server
*requires*. Only ~30 GETs answered 200 unauthenticated, listed under
"Other public endpoints" below.

**One Carde.io instance, several games.** `GET {RAVEN_BASE}/games/` lists
8 games (Disney Lorcana is `game: 1`, slug `disney-lorcana`; Riftbound is
3; UniVersus, Heroscape and others follow). Event, round, match and player
IDs share one space across games, so an event ID found elsewhere (e.g. on
zero.gg, a Riftbound results site built on the same API) resolves here.
Our discovery and store-events calls filter with `game_slug=disney-lorcana`
(`game=1` also works). Riftbound's per-player Legend arrives as
`user_event_status.deck_defining_card`; it is `null` for every Lorcana row.
Lorcana's per-player deck signal is the **deck descriptor** (its inks, see
"Ink pairs on matches"); full decklists are still 401 for us (see
"Decklists").

## Known endpoint shapes (routed by `?type=` on `/api/tournament`)

- `event` → `GET {RAVEN_BASE}/events/{eventId}` — full event details incl.
  `tournament_phases` (each with `round_type`: `SWISS` or
  `RANKED_SINGLE_ELIMINATION`, `rounds`, `rank_required_to_enter_phase`),
  `top_cut_size`, `tiebreakers`, `gameplay_format`, `store`, etc.
- `registrations` → `GET {RAVEN_BASE}/events/{eventId}/registrations/` —
  paginated (`page`/`page_size`), response has `results` + `next_page_number`
  (null when done). `fetchAllRegistrations` loops until
  `next_page_number === null`.
- `standings` → `GET {RAVEN_BASE}/tournament-rounds/{roundId}/standings/`
  — **the whole round in one call**: `{ standings: [...], round_number }`
  (778 rows ≈ 1.1 MB, ~3.5 s upstream). Entries have `rank`,
  `match_points`, `record`, `opponent_match_win_percentage`,
  `game_win_percentage`, `opponent_game_win_percentage`, `player`,
  `user_event_status` (`registration_status`, `total_match_points`, …) —
  the same entry shape as the paginated variant
  (`…/standings/paginated/?page=&page_size=`), which `fetchAllStandings`
  (browser, Discord port) and `fetchFinalStandings` (import) used to loop
  over 50 at a time. Don't go back to paging.
- `matches` → `GET {HYDRA_BASE}/tournament-rounds/{roundId}/matches/paginated/?avoid_cache=false`
  — the Hydra-proxied one. Response shape is inconsistent: sometimes
  `{ results: [...], next_page_number }` (paginated), sometimes
  `{ id, matches: [...], round_number, ... }` (a round object with matches
  inline). `extractMatches()` in `tournamentApi.js` normalizes both shapes
  — don't assume one or the other when adding new match-consuming code.
  `page_size` caps at **500** (one page per round of a 778-player DLC,
  ~2 MB: every player carries a signed profile-picture URL). Registrations
  cap at **250** per page. `api/tournament.ts` clamps `pageSize` at 500.

## Events list filters (public)

`GET {HYDRA_BASE}/events/?game_slug=disney-lorcana` also takes `event_configuration_template_id=<uuid>`, `display_statuses=upcoming`, `start_date_after=<ISO>`, and `latitude`/`longitude`/`num_miles` (each row then carries `distance_in_miles`). `page_size` caps at 250. `GET {HYDRA_BASE}/events/quick-filters/?game_slug=disney-lorcana` returns Play Hub's own saved filters; "Drivable Set Championships" lists the two Set Championship template ids (regular and Local Qualifier; the ids change each season, the Jan 2027 ones have no earlier events, so the site reads them from here and only `LQ_TEMPLATE` in `api/_lib/setChamps.ts` is set by hand; ~2,450 regular and ~225 LQ upcoming in Dec 2026, no country filter). `event-configuration-templates/{id}/` is 401, and the public templates list omits both.

## Other public endpoints (200 without a session, Nov 2026)

Verified against Lorcana event 1233041 (DLC Bangkok) and Riftbound 683264.
None is wired up yet; use them before building the same thing by hand.

- `GET https://api.ravensburgerplay.com/api/magic-events/{eventId}/tournament_overview/`
  (note: `/api/`, not `/api/v2/`) — `current_round` (`round_number`,
  `status`, `pairings_status`, `standings_status`),
  `number_of_incomplete_matches`, `lifecycle_status`, and per round
  `started_at`, `completed_at`, `timer_duration_minutes`,
  `has_manual_pairing_modifications`. This is "how far along is the
  round" in one call; today the site counts reported matches from the full
  match list (`roundProgress()` in `tournamentStandings.js`; a bye counts as
  reported, `isPlayedResult` is a reported match with two players).
- `GET …/api/magic-events/{eventId}/` — the event with the store expanded:
  `twitch_url`, `discord_url`, `legacy_carde_id`, `carde_store_number`.
- `GET {RAVEN_BASE}/player/events/{eventId}/tv/` + `tv/standings/`,
  `tv/matches/?round_id=`, `tv/roster/`, `tv/bracket/` — the Play Hub's
  spectator ("TV") API, page size 500, bracket pre-shaped as rounds with
  `top`/`bottom` seeds. **Display names only, no player IDs**, so it can't
  join the archive or favorites; fine for a read-only board.
- `GET {RAVEN_BASE}/events/{eventId}/team-roster/`,
  `tournament-rounds/{id}/team-standings/` — team events.

## Ink pairs on matches

Since Nov 2026, matches on events that show deck descriptors carry each player's deck inks, public on both hosts, no session. This is the **only** place a player's inks come from. Shape (DLC London 1254364, verified live):

```json
"user_event_status": {
  "deck_defining_card": null,
  "deck_descriptor_label": {
    "label": "Emerald, Steel",
    "parts": [{
      "kind": "descriptor", "key": "", "value": "emerald,steel",
      "display": "Emerald, Steel", "symbol_key": null,
      "symbols": [{ "symbol_key": "emerald", "name": "Emerald",
                    "image_url": "<signed GCS URL, 24h>",
                    "fallback_text": "E", "hex_code": "#50C878" }, ...]
    }]
  }
}
```

- Path: `matches/paginated` → `results[].player_match_relationships[].user_event_status.deck_descriptor_label.parts[0].value`. We read `value` (comma-joined, lowercase) through `resolveColors()`.
- Standings and registrations **do not** carry it. Only matches do, so an event shows inks once round 1 pairings exist.
- Gate: the event's `tournament_phases[].effective_show_deck_descriptor_to_opponents`. London is `true` on every phase; DLC Bangkok 1233041 is `false`, and its matches have no label.
- No label on a relationship = the player submitted no deck (53 slots in London).
- **Not** the inks: `full_profile_picture_url` (`.../profile/EmeraldRuby.webp`) is the player's chosen avatar, and `deck_defining_card` is Riftbound's Legend (`null` for Lorcana).
- `api/tournament.ts` strips `symbols` (signed image URLs, most of the payload) like it strips the profile images.

Read by `src/lib/tournamentInks.js` and the import's `playerInksFromMatches()`; see `docs/agents/tournaments.md`.

## Decklists (public once published, Dec 2026)

**Worlds 2026 (events 1294131, 1294133, 1298647, `settings.decklist_status = PUBLISHED`):** every registration carries `deck_id` (all 38 players, in all three events), and `GET {HYDRA_BASE}/deckbuilder/decks/{deck_id}/` answers 200 with no session (`/api/tournament?type=deck&deckId=`). The deck: `name`, `format` ("Core Constructed", "Sealed", ...), `card_count`, `descriptor.values` (its inks, e.g. `["amber","sapphire"]`; three or more in Sealed), `user.id`, and `sections[]` (`section_type: "main"`) of `{ quantity, card: { display_name: "Mowgli - Man Cub", attribute_values: { Ink, "Ink Cost", "Card Set", "Collector Number", "Card Image", ... } } }`. A registration's `user.id` is the `player.id` on matches and standings (Dave S = 42681 on both), so decks join to results by it. DLC London's registrations had `deck_id: null` (its lists were never published). The rest of this section predates that.

### Before publication (401 as of Nov 2026)

Full decklists exist on Play Hub but no unauthenticated read has worked. What the API exposes (event `GET {RAVEN_BASE}/events/{id}/`, public):

- `settings.decklist_status`: `DecklistStatus` enum, seen `SUBMISSIONS_OPEN`, `SUBMISSIONS_CLOSED`, `PUBLISHED`. Also `settings.decklists_on_spicerack`, `allow_late_decklist_submissions`, `auto_close_decklist_submission_timestamp`.
- Event lifecycle (`EventLifecycleStatus` in the bundle) has `EVENT_FINISHED`, `DECKLISTS_PUBLISHING`, `DECKLISTS_PUBLISHED`.
- Per phase: `effective_show_decklists_to_opponents`, beside the descriptor flag. DLC London: Phase 1 (Day 1 Swiss) `false`, Phase 2 (Day 2 Swiss) and Phase 3 (top cut) `true`. "To opponents" suggests a signed-in opponent sees the list, not the public; unconfirmed.

Decklist endpoints in the Play Hub bundle, all **401 unauthenticated on both hosts** for London on 2026-11-13 (Day 1, `SUBMISSIONS_CLOSED`):

- `/api/magic-events/{id}/decklists_by_user_event_status/` (also 401 on earlier events with `decklist_status = PUBLISHED`)
- `/api/v2/deckbuilder/deck-submissions/events/{event_id}/`, `.../all/`, `.../export/`, `.../export/csv/`, `.../export/preview/`
- Not probed: `/api/magic-events/{id}/publish_decklists_with_final_standings/` (name suggests an organizer action, not a read).

Day 2 test: once a phase with `effective_show_decklists_to_opponents = true` is running, or `decklist_status` changes, re-probe each endpoint without auth, on both hosts. Build only on an endpoint that answers 200. If all stay 401, capture a HAR while viewing an opponent's or published list and look at the request the page makes. A HAR exported from a signed-in Play Hub session holds the user's `Authorization: Token`, which the page's Next server action (`POST /events/{id}`, header `next-action`) returns in plain text. Never commit one.

## Fields already in our payloads that nothing reads yet

- Match relationships: `is_starting_player`, `player_order` (who went
  first). Match: `reports_are_in_conflict`,
  `time_extension_seconds`, `assigned_judge`, `table_label`,
  `table_section_label`, `public_table_tags`.
- Event: `timer_end_datetime`, `timer_is_running`,
  `timer_paused_at_datetime` (the live round clock),
  `day_2_start_datetime`, `is_test_event` (discovery excludes
  Ravensburger's fixtures by store name instead), `settings.decklist_status`
  (see "Decklists").
- Standings: `user_event_status.registration_status` (`COMPLETE`,
  `ELIMINATED`, drops). Registrations: `final_place_in_standings`,
  `matches_won/lost/drawn`, `team_name`.

## Feature match

`is_feature_match` on a match is what the Play Hub's "Feature Match" label
reads (its strings: "Feature Match", "Do not start playing until you have
spoken to a judge"). The Matches tab sorts it above team and favorites and
tints the row. Never yet seen `true`: all ~7,000 matches of finished DLC
London 1254364 are `false`, so it is probably cleared when the round ends.
Confirm against a live round.

## Other quirks to know

- `api/tournament.ts` validates `eventId`/`roundId` against
  `/^[A-Za-z0-9_-]{1,64}$/` before building the upstream URL — both to reject
  path/query injection and because IDs can be numeric or UUID-style
  depending on context.
- A 404 on `type=matches` is treated as "no matches yet" and normalized to
  an empty result (`{ matches: [], results: [], next_page_number: null }`)
  rather than surfaced as an error — a round with no reported matches yet is
  a normal state, not a failure.
- `getTournamentStructure()` derives "current round" by preferring an
  `IN_PROGRESS` round with `standings_status === 'GENERATED'`, falling back
  to the last `COMPLETE` round with generated standings — a round existing
  doesn't mean its standings are ready to read yet.
- `advancementRequirement` is inferred two ways: an explicit
  `rank_required_to_enter_phase` field, or — if that's absent — regex-parsing
  a point threshold out of the next phase's `phase_name` (e.g. "24+ Point
  Bracket"). This is inherently fragile; if a phase name format changes
  upstream, this regex needs updating.

## Live updates: a real Pusher-backed cache-invalidation channel (mechanism confirmed from source; a live payload capture is still open)

The site opens a Pusher WebSocket and subscribes to a per-event channel:

```
wss://ws-us2.pusher.com/app/09b48f339d5acd1ffeb6?protocol=7&client=js&version=8.4.0&flash=false
→ client sends: {"event":"pusher:subscribe","data":{"auth":"","channel":"player-event-{eventId}"}}
→ server replies: {"event":"pusher_internal:subscription_succeeded","data":"{}","channel":"player-event-{eventId}"}
```

The app key (`09b48f339d5acd1ffeb6`, cluster `us2`) is public and the channel
subscribes with an **empty `auth` token** — a public, unauthenticated
channel, no session/secret needed to listen.

**This is a real, deliberate live-update mechanism** — confirmed by reading
the site's own JS bundle (fetched directly, e.g.
`https://tcg.ravensburgerplay.com/_next/static/chunks/{hash}.js`; the
relevant one exports `usePusherSubscription`/`EventClientProvider` — hashes
are per-deploy so grep the current bundle set for `player-event` rather than
trusting a specific filename). `player-event-{id}` is the **only** Pusher
subscription anywhere in the app (confirmed — no other `channelName:` call
site exists). It's wired into React Query as a cache-invalidation/patch
channel:

- The client binds a custom Pusher event named **`"message"`** on the
  channel (not the Pusher-protocol-level `pusher:*` events).
- Payload shape: `{ type: "INVALIDATE" | "UPDATE" | "EVENT", entity: [...queryKey], id?, payload? }`.
  - `"INVALIDATE"` → calls `queryClient.invalidateQueries({queryKey: entity})`,
    forcing a refetch via the normal REST endpoints — no data in the push
    itself.
  - `"UPDATE"` → **patches the query cache directly with `payload`**
    (`setQueriesData`, matching by `payload.id`) — genuine pushed data, no
    refetch needed. Falls back to invalidating everything if `id` is
    missing/null.
  - `"EVENT"` → dispatched to a named handler in an `eventHandlers` map
    passed to the hook; the one call site in this app passes `{}` (no
    named-event handlers registered), so `"EVENT"` messages are inert here
    even if the server sends them.
  - The `entity` (query key) values observed in the `Set` gating which
    `INVALIDATE`s are acted on: `tournamentRoundsMyMatchRetrieve`,
    `tournamentRoundsMatchesPaginatedList`, `eventsRegistrationsList`,
    `userEventStatusesEventRetrieve`, `tournamentRoundsStandingsRetrieve` —
    i.e. exactly matches, registrations, user status, and standings.
  - There's self-write debouncing: a client that just performed a mutation
    ignores the broadcast echo of its own change for a short window, so a
    reporting client doesn't double-process its own update.

**Still unresolved — a real payload has not actually been captured, across
three separate live tests now.**

1. Event `734895` round 2 `IN_PROGRESS`: stayed connected/subscribed for
   ~5 minutes while a real match on that round completed and was scored
   (`updated_at` moved `18:21:51` → `19:11:10`, `status` flipped to
   `COMPLETE`, `winning_player` populated) — zero frames beyond the
   subscription confirmation.
2. Same event, round 3 `IN_PROGRESS`: connected/subscribed at `20:11:15`;
   match `7329567` on that round completed at `20:14:18` (`status` →
   `COMPLETE`, `winning_player` populated) — three minutes into an
   already-live subscription, so no "missed it before connecting"
   explanation applies here — and again zero frames arrived.
3. Independently reproduced by the repo owner running the same capture
   script locally against the same event at the same time, with the same
   result (nothing beyond the handshake).

Both observed match completions are exactly the kind of event the `entity`
set above should cover (`tournamentRoundsMatchesPaginatedList`), so this is
now fairly strong evidence that **individual match completions do not
trigger a broadcast** on this channel — at least not reliably. The
remaining untested theory: broadcasts are gated to round-level milestones
(a round transitioning to `COMPLETE` with `standings_status: GENERATED`)
rather than each match score. Round 2 reached that state in event `734895`
between test 1 and test 2 above, but no listener was connected at that
exact moment to confirm either way — that's still the next thing to catch.
**Before building anything further on this channel, capture a broadcast
against a round actually finishing** (or a new registration coming in, an
`eventsRegistrationsList`-covered action, as an alternative trigger to
test). Don't guess the payload beyond what's confirmed above from source.

### The real primary mechanism is refetch-on-focus, not Pusher

Reading the same JS bundle further turned up the actual explanation for why
the site feels live regardless of whether Pusher ever fires. Two things,
both confirmed from source:

1. **The queries themselves are configured to refetch aggressively on tab
   focus**, independent of any push. E.g. the matches-list query:
   ```js
   useQuery({
     ...matchesQueryOptions,
     staleTime: 0,
     gcTime: 0,
     refetchOnWindowFocus: true,
     refetchOnMount: false,
     refetchOnReconnect: true,
   })
   ```
   and the "my match" query: `staleTime: 100, gcTime: 500,
   refetchOnWindowFocus: true, refetchOnReconnect: true`. With `staleTime`
   at or near zero, React Query treats the data as stale immediately, and
   `refetchOnWindowFocus`/`refetchOnReconnect` mean **every time the browser
   tab regains focus or the network reconnects, it refetches** — no
   WebSocket needed. In real usage (someone glancing at their phone, then
   back to the tournament tab) this alone produces a "live-feeling" page.
2. **The client that actually submits a result updates itself directly**,
   not via Pusher:
   ```js
   useMutation({
     ...tournamentMatchesUpdateStatusCreateMutation,
     onSuccess: async () => {
       toast.success('matchResultsSubmitted')
       await Promise.all([
         invalidateQueries({ queryKey: [{ _id: 'event' }] }),
         invalidateQueries({ predicate: e => e.queryKey[0]?._id === 'tournamentRoundsMyMatchRetrieve' }),
         invalidateQueries({ predicate: e => e.queryKey[0]?._id === 'tournamentRoundsMatchesPaginatedList' }),
       ])
     },
   })
   ```
   The reporter's own view updates from this local `onSuccess` handler, not
   from a round-trip through Pusher. This is also *why* the self-write
   debounce logic on the Pusher side exists — Pusher's actual job is
   narrower than "notify everyone of every change": it's specifically for
   notifying *other* connected clients (spectators, other players) who
   aren't the one who made the change, and the reporter needs to ignore the
   echo of its own action so it doesn't double-invalidate.

Net effect: Pusher may be a secondary/best-effort layer for third-party
viewers, while focus-based refetch + local-mutation-success invalidation
are doing the real work of keeping the acting user's own view current. This
is a much better-supported theory than either "unused" or "just needs more
patience" — and it's directly actionable even without ever capturing a
Pusher payload: `TournamentLookupPage`'s live-updates integration (below)
now also refetches on `visibilitychange` becoming `'visible'`, mirroring
the upstream site's actual behavior rather than depending solely on Pusher.

To capture a live payload: connect to the same URL, subscribe to
`player-event-{eventId}` for a currently-live event, and log every frame.
Node 22's built-in `WebSocket` global is enough — no `ws` package needed:

```js
const ws = new WebSocket(
  'wss://ws-us2.pusher.com/app/09b48f339d5acd1ffeb6?protocol=7&client=js&version=8.4.0&flash=false'
)
ws.addEventListener('message', (ev) => {
  console.log(ev.data)
  const msg = JSON.parse(ev.data)
  if (msg.event === 'pusher:connection_established') {
    ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel: `player-event-${eventId}` } }))
  }
})
```

**Now integrated:** `src/lib/tournamentLive.js` (`subscribeToTournamentLive`)
+ `src/hooks/useTournamentLiveUpdates.js` wire `TournamentLookupPage` up to
this channel via the `pusher-js` package (same client library the upstream
site itself uses). Given the payload shape is still only partially
confirmed (see above), the integration deliberately does **not** try to
parse `type`/`entity`/`payload` or apply anything from the message
directly — it treats every `"message"` event as a generic "something
changed, go refetch" signal (debounced ~1.5s) and re-runs the same REST
calls (`fetchEventDetails`/`fetchAllStandings`/`fetchAllRegistrations`/
`fetchAllRoundMatches`) the manual "Load Standings" button already uses,
silently, without resetting the open UI state (selected player, active tab,
search term). This sidesteps the unconfirmed-payload risk entirely — if a
message arrives with a shape we didn't anticipate, the generic refetch
still does the right thing. A small pulsing "Live" badge shows in the info
strip while `pusher.connection.state === 'connected'`, with a ticking
"Updated Xs ago" label; if the connection never reaches `'connected'`
(blocked network, Pusher outage, etc.) the badge simply never appears and
the page behaves exactly as before — this is a pure enhancement, never a
required dependency for the page to work.

`TournamentLookupPage` also refetches on `visibilitychange` becoming
`'visible'` (a plain `document.addEventListener`, no library needed; the
listener and the 60-second timer below are `src/hooks/useRefreshWhileVisible.js`) —
mirroring the refetch-on-focus behavior confirmed above as the site's real
primary live-update mechanism. This one is guaranteed to work in every
browser (no proxy/network caveats like Pusher) and needs no payload to be
useful, so it's the more load-bearing of the two mechanisms in practice.

Fourth live test (Worlds 2026, event 1294131, round 1, 2026-12-04): subscribed
19:57:24, a match completed between 20:00:25 and 20:00:55, and nothing but
`pusher:subscription_succeeded` arrived. So `TournamentLookupPage` and
`WorldsHubPage` also refetch every 60 seconds while the tab is visible
(matches on a live round are CDN-cached 30 s, so faster gains nothing).

**Sandbox note:** this channel could not be verified end-to-end from
Playwright inside the agent sandbox — a raw `new WebSocket('wss://ws-us2.pusher.com/...')`
call from a sandboxed headless Chromium never received a single event
(`open`/`message`/`error`/`close`) even after 6s, both with and without
explicitly routing Chromium through the sandbox's `$HTTPS_PROXY`. The
sandbox's outbound proxy is evidently HTTP(S)-request-shaped and doesn't
tunnel arbitrary `wss://` WebSocket upgrades for a real Chromium network
stack, even though the same URL connects fine from a plain Node script in
the same sandbox (Node's own `WebSocket`/undici networking apparently
routes differently). This is a sandbox limitation, not a code defect —
confirmed working from real end-user browsers via two independent HAR
captures earlier in this investigation. If a future sandboxed session needs
to browser-verify Pusher connectivity again, expect this same silent
failure and don't chase it as a bug; verify via the deployed Vercel preview
in a real browser instead.

Once a real `"message"`-event payload is captured (still an open item —
see above), come back and either tighten the integration to act on specific
`entity` keys instead of refetching everything, or confirm the generic
approach is sufficient and drop this note.

## Steps

1. Check `src/lib/tournamentApi.js` (and `tournamentStructure.js`,
   `tournamentStandings.js`, `cutAnalysis.js` for how a response is read) and
   `api/tournament.ts` first — they're the ground truth, not an external doc.
2. If the task needs a new kind of data, check whether the public
   Ravensburger tournament results page (in a browser) exposes it, and which
   host (`RAVEN_BASE` vs `HYDRA_BASE`) the network tab shows it coming from,
   before guessing.
3. If `api/_lib/discordTournamentApi.ts` needs the same change as
   `tournamentApi.js` or one of the three libs it re-exports, update both — they're not shared source and will
   drift if only one is touched.
4. Keep response-shape normalization (like `extractMatches`) defensive —
   this API's shapes are not guaranteed consistent across endpoints.
