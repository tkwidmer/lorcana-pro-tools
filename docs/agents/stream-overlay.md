# Stream Overlay

Read before touching any `/stream-overlay` route, `StreamPairingPicker.jsx`, `src/components/streamOverlay/`, `src/lib/streamOverlay.js` and the `stream*.js` libs beside it, `src/lib/streamTables.js`, or a `stream_tables` migration. Also covers the Decklist Inspector's OBS overlay, the other content-creator surface.

A tournament gameplay overlay for OBS. One `stream_tables` row is a **table** (a feature match being streamed); four surfaces read it and three roles write it. Supabase access is in `src/lib/streamTables.js`; the pure logic is split by who reads it, each lib with its own test file in `src/lib/__tests__/`:

| Lib | Holds |
|---|---|
| `streamOverlay.js` | What every surface shares: `rowToState()`, the frame size, `winnerIndex()`, `breakHeadline()`, `nameSizeClass()`, `featuredPhase()`, the timer and Play Hub clock and round patches, `currentRoundPairings()`, `featureMatchPatch()`, `uploadedDecklist()`, `deckText()`, `deckInks()`, `SLOT_OFF`, `clearTablePatch()`, `swapSidesPatch()`, `casterNotesPath()`, `playerRounds()`, `HOTKEYS` / `hotkeyAction()`, `DEFAULT_THEME`, `themeTextColor()` |
| `streamSnapshots.js` | What the panel sends from a linked event: `buildStandingsSnapshot()`, `buildBracketSnapshot()`, `buildMatchupsSnapshot()`, `buildResultsSnapshot()`, and the ticker's `latestResult()` / `resultLine()` |
| `streamPlayerCard.js` | The archive player card: `buildPlayerCard()`, `casterPoints()`, `headToHeadLead()`, `playerCardSummary()`, `shortEventName()` |
| `streamMeta.js` | The metagame chart: `parseMeta()`, `metaInks()`, `metaSlices()` |
| `streamView.js` | What only the OBS view derives: the frame's fixed measurements, `themeVars()`, `camPanelEdge()`, the deck grid, `matchupCellStyle()`, `standingsColumns()`, `bracketLayout()` |
| `streamPanel.js` | What only the panel derives: `slotTogglePatch()`, `hotkeyPatch()`, `breakPanelOptions()`, `linkedEventLine()`, `tableLinks()`, `decklistStatus()` |

The four pages are state and layout; their markup is in `src/components/streamOverlay/`. The panel's cards: `EventCard`, `TimerCard`, `PlayerEditor` (with `FeaturedPicker`), `MetagameCard`, `SlotCards` (the break screen, player card, matchups and standings cards), `ConnectedSurfaces`, and the small form pieces in `PanelFields`. The view's frame: `SideColumn`, `TopBanner`, `LoreTrack`, `ResultTicker`, `BreakScreen`, the shared `ViewChrome` pieces, and the panels over the cam or on the break screen (`DeckPanel`, `PlayerCardPanel`, `MetaPanel`, `MatchupsPanel`, `StandingsPanel`, `BracketPanel`). The three sessionless pages follow the row through `usePublicStreamTable(tableId, surface)` (the public read, then every broadcast; a failed first read is returned as `error` and logged as `load_failed`), and every page that draws a clock reads `useNow()`.

## The row

`supabase/migrations/012_stream_tables.sql` and the migrations after it. One column per overlay field, never a JSON blob, so score taps are atomic database increments and two writers can never lose one.

| Columns | Migration | Written by |
|---|---|---|
| `name`, `event_name`, `event_logo_url`, `sponsor_logo_url`, `round`, `timer_ends_at`, `timer_remaining_ms`, `rph_event_id`, `p1_*`/`p2_*` (`name`, `record`, `inks`, `lore`, `game_wins`), `controller_key`, `owner_id` | 012 | panel; lore and game wins also by `adjust_stream_table()` |
| `mode` (`live` / `break`) | 013 | panel (Live / Break toggle, B hotkey) |
| `theme_fill`, `theme_accent` | 014 | panel Event card |
| `note` | 015 | panel |
| `stream-logos` Storage bucket | 016 | panel's logo upload (`uploadLogo()`); 2 MB, images only, `<user id>/` folder, public read, nothing ever deleted |
| `p1_decklist`, `p2_decklist`, `deck_shown` (0/1/2) | 017 | panel |
| `player_card` (jsonb), `card_shown` | 018 | panel's pairing send (archive data travels on the row because the view has no session) |
| `reset_stream_table_lore(id, key)` | 019 | panel "Next game", N hotkey, the tablet (two taps within 4 s) |
| `standings`, `bracket` (jsonb), `break_panel` (`''` / `standings` / `bracket` / `meta`) | 020 | panel Send standings / Send bracket |
| `sponsor2_logo_url` | 021 | panel |
| `stream_tables_keep_clock()` BEFORE UPDATE trigger | 022 | database: refuses an update that moves `timer_ends_at` more than 30 min into the past (a stale panel on an old event's link used to write that event's expired clock every poll) |
| `results` (jsonb) | 023 | panel's linked-event poll |
| `meta_text`, `meta_players`, `meta_shown` | 024 | panel Metagame card |
| `lore_track` | 026 | panel Event card (Lore display: Counter / Track) |
| `featured_cards` (`off` / `fade` / `stay`), `p1_featured`/`p2_featured`, `p1_featured_at`/`p2_featured_at` | 027 | panel Event card (Featured cards) and each Player card's picker |
| `hide_cams` | 029 | panel Event card (Player cams: Show / Hide) |
| `theme_banner` | 030 | panel Event card (Banner fill; `''` matches `theme_fill`) |
| `stream_events` table, `log_stream_event()` | 033 | every surface: the event log (see "Logging and monitoring") |
| `matchups` (jsonb), `matchups_shown`, `break_panel` `matchups` | 040 | panel Send matchups, Matchups card |
| `standings_shown` | 044 | panel Standings card |

`rowToState(row)` in `streamOverlay.js` is the one mapping from row to render shape; add a column there and in the fixture row in the test file, and extend `stream_table_public()` in the migration so the public read and broadcast carry it.

## Three roles

- **Owner** (the panel) reads and writes rows directly under an owner-only RLS policy.
- **Public readers** (view, controller, notes) have no session. They read `get_stream_table(id)`, a SECURITY DEFINER function returning the public columns only (never `controller_key` or `owner_id`), and a BEFORE INSERT OR UPDATE trigger broadcasts the same shape via `realtime.send()` on topic `stream-table:<id>`. A late joiner reads the row; there is no heartbeat.
- **Controller** taps call `adjust_stream_table(id, key, side, field, ±1)`, a clamped atomic increment gated by `controller_key`, which rides only in the controller link. The view link cannot change scores.

Verified once against the real project with an anonymous client: direct table reads return nothing, the public read hides the key, a wrong key is refused, five taps land as five broadcasts. No serverless function is involved.

## Four surfaces

- **Panel** `/stream-overlay` (`StreamOverlayPage.jsx`, supporter-gated). Lists the owner's tables; the first is an explicit click, never auto-created (a mount effect that created one ran twice under StrictMode and made two). Every edit is an optimistic local change plus a column `update` (`updateTable()`). From the row's broadcasts the panel adopts **only** the four score columns and `rph_event_id`; adopting the echo of a keystroke would clobber the next one. Selected table in localStorage `lorcana_stream_table`. Hotkeys (`HOTKEYS` / `hotkeyAction()`, turned into a column patch by `hotkeyPatch()` in `streamPanel.js`): Q/A W/S left player lore and game wins, I/K O/L right, B Live/Break, 1/2 a deck, 3 the player card, 4 the metagame, 5 the matchups, 6 the standings, N Next game, X both featured cards off; letters only, ignored with a modifier or while typing.
- **View** `/stream-overlay/view?table=<id>` (`StreamOverlayViewPage.jsx`, unguarded, the one OBS Browser Source). Fixed 1920×1080 frame: opaque side columns with a transparent square cutout for each player cam, a top banner (logos, round, timer), everything else transparent. Winner is derived (`winnerIndex()` at `MAX_GAME_WINS`), shown in a reserved fixed-height slot so the other column never moves. `mode = 'break'` renders the opaque break screen instead: `breakHeadline()` from the score (2 wins "Final", 0-0 "Next match", else "Match in progress"), the round clock while it has time, and the `break_panel`. A player's name steps down a size class as it outgrows its slot (`nameSizeClass()`); the lore number pulses at `WINNING_LORE` (20) as a cue only, never an automatic win. While the table is linked to an RPH event, a `ResultTicker` bottom-center (below the panels over the cam, which stop 40px above the edge) shows the round's most recently reported result: `latestResult()` picks the finished, non-bye match with the newest `reportedAt` (Play Hub's match `updated_at`, which moves when the match is reported), `resultLine()` splits it into the two names, the verb ("beat" or "drew with", styled apart from the names) and the score. A new result slides the strip up for 20 s (`RESULT_HOLD_MS`); one arriving while it's up swaps the text and restarts the hold. The panel writes `results` at most once per 15 s poll, so in a big round the strip stays up through the reporting rush, showing the newest result each poll and skipping the ones between, then slides away 20 s after the last. The result already on the row when the view loads counts as seen, so reloading the Browser Source doesn't replay it. With `lore_track` on, the big lore number leaves the column and a full-height `LoreTrack` strip (WIN, 20 down to START, an accent marker on the player's lore) sits against each column's inner edge; the panels over the gameplay cam move in by its width (`edge`), and the space it frees at the bottom of the column is unused. With `hide_cams` on, the square cam cutout is dropped from both columns: the name, record, inks and pips start at the top and the featured card takes the freed height.
- **Controller** `/stream-overlay/control?table=<id>&key=<controller key>` (unguarded): a tablet at the table, lore and game-win taps per player, the round clock across the top.
- **Caster notes** `/stream-overlay/notes?table=<id>` (unguarded): the row as text for a second screen: each player's majors, DLCs, championships, top cuts and Day 2s, `casterPoints()` per player, their rounds at the Play Hub event (`playerRounds()` over `fetchAllRoundMatches()`, from the table's `rph_event_id` and the card's `playerId`s, fetched again when the round changes), archive finishes, decklists (as card images, `CardGrid`), head-to-head, the round's `results` and live score, the full `standings` in columns across the bottom. Without a table, `?p1=<id>&n1=<name>&r1=<record>&i1=<ink,ink>&p2=…&n2=…&r2=…&i2=…&event=<name>&eid=<RPH event id>` builds the same `buildPlayerCard()` from the archive for any pairing (no clock, score, results or standings); each match on Tournament Lookup's Matches tab and bracket links there (Notes ↗, `casterNotesPath()`), with the player's current record and the inks of the deck they submitted for that match. The Worlds Hub's links add `d1`/`d2`, each side's Play Hub deck id for the format that round plays (`casterNotesPath()`'s `deckIds`), and the page fetches those decks (`fetchDeck()`, `deckSummary()`) and shows them as card images; `notesPathFor(p1, p2, match)` gets the match so a caller can tell the round.

## Linked RPH event

The panel's Event card writes a Play Hub event id to `rph_event_id` (`extractEventId()` in `tournamentStructure.js`). While linked, the panel polls `fetchEventDetails` every 15 s, ticked by an inline Web Worker because a background tab's `setInterval` throttles to about once a minute. The poll writes `rphClockPatch()` (the Timer card's manual controls disappear: one source of truth), `rphRoundPatch()` (the active round's label, so the Round input is disabled while linked; a table whose players were typed by hand used to stay on a blank round) and the active round's `results` (`buildResultsSnapshot()`, only when the snapshot changed; each finished match carries `reportedAt` for the view's ticker), both through `updateWhileLinked(id, rphEventId, patch)`, which lands only while the row is still linked to the event it was polled from. Unlink clears `rph_event_id` and `results`.

**Pick pairing…** (`StreamPairingPicker.jsx`) lists the **active** round (`activeRoundId`: the latest round that has started, since RPH posts pairings before that round's standings exist) with records from the current standings (`currentRoundPairings()`). Send writes `featureMatchPatch()`: names, records, event name (RPH's only when the table's is blank), round, clock (`timerFromRph()`), link; lore and game wins reset; inks from the decklist the send fills in (below; `deckInks()`, as a pasted list sets them), else from each player's submitted deck where the event shows them (`deck_descriptor_label`, read by `currentRoundPairings()`; see "Ink pairs" in `docs/agents/tournaments.md`), else cleared with the old pair's; decklists from Play Hub once the event publishes them (`structure.decklistsPublished`, `settings.decklist_status = PUBLISHED`: the two players' registrations' `deck_id`, `fetchDeck()`, written as `deckText()` lines into `pN_decklist`, so the deck panel, featured cards and caster notes read them like pasted lists; Worlds 2026's main event is published, DLC London's never was), else from the operator's uploaded carde.io decklists PDF (`uploadedDecklist()`: the Metagame card's upload keeps the PDF's room, `{ event, decks: [{ player, list }] }` from `roomFromPdf()`, in this browser's localStorage `lorcana_stream_room`, never in Supabase; a picked player gets the one deck under their name, and only while the linked event's name is the PDF's, so an earlier event's upload never lands on stream; the PDF draws a character WinAnsi lacks, an emoji, as a square, which `pdfName()` reproduces from the Play Hub name; on The Collector Store CCQ all 142 decks matched exactly one of the 170 registrations), else both cleared (`decklists_failed` is logged and the pairing still sends). It fetches both players' archive histories and the head-to-head first and writes `player_card` (`buildPlayerCard()`, which also carries each player's archive rating and rank; see "Player ratings" in `docs/agents/tournaments.md`), sending without a card if any fetch fails. Send standings / Send bracket write `buildStandingsSnapshot()` / `buildBracketSnapshot()` snapshots (the view has no session, so the operator re-sends each round); Send bracket errors rather than sending an empty bracket.

Polling, not push: RPH's Pusher channel was never observed to broadcast (see the `ravensburger-tournament-api` skill).

## Logging and monitoring

Two parts: a live connection line in the panel for the operator, and an event log to check afterwards.

**Connection line.** Every surface joins its table's channel with realtime presence (`channel.track({ surface })` on each `SUBSCRIBED`, so a rejoin re-announces it). The panel's `ConnectedSurfaces` line, under the header, reads `OBS overlay` / `Player controller` / `Caster notes`: connected (×n), or not connected. The overlay shows red when no view is connected, so a dropped Browser Source shows up in the panel before anyone notices it on stream. Verified against the live project with two anon clients: the panel saw the view join and leave.

**Event log.** `stream_events` (migration 033): `table_id`, `surface` (`panel`/`view`/`control`/`notes`), `kind`, `detail`, `created_at`. Clients write only through `log_stream_event()`, a SECURITY DEFINER function granted to anon (the view has no session). It drops unknown table ids and cuts `detail` to 2000 characters. There are no RLS policies, so only SQL as an admin or the service role reads it. `logStreamEvent()` in `streamTables.js` is fire-and-forget and also prints to the console. `failureTracker(tableId, surface, kind)` writes `<kind>_failed` once at the start of a run and `<kind>_recovered` with the run's length, never each repeat. A log written while the network is down is lost, so the recovery row carries the outage's length.

| `kind` | Surface | When |
|---|---|---|
| `realtime_failed` / `_recovered` | all | the table's channel left `SUBSCRIBED` (`CHANNEL_ERROR: …`, `TIMED_OUT`, `CLOSED`) / rejoined. Broadcasts sent in between are lost and not replayed; the row's next change catches the surface up |
| `load_failed` | view, control, notes | the first `get_stream_table` read failed (the view shows the error on stream) |
| `crash` | all | `ErrorBoundary` caught a render crash on a `/stream-overlay*` route (stack and component stack) |
| `rph_poll_failed` / `_recovered` | panel | the 15 s `fetchEventDetails` poll (clock, round); the message carries the proxy's HTTP status |
| `rph_matches_failed` / `_recovered` | panel | the active round's matches (the result ticker and caster-notes results) |
| `rph_write_failed` / `_recovered` | panel | `updateWhileLinked()` |
| `pairings_failed`, `player_card_failed`, `decklists_failed`, `send_standings_failed`, `send_bracket_failed`, `send_matchups_failed` | panel | Pick pairing… load; the archive card and the published decklists (the pairing still sends); Send standings / bracket / matchups |
| `write_failed`, `tap_failed`, `next_game_failed` | panel, control | a column write, a score tap, Next game |

Reading it:

```sql
select created_at, surface, kind, detail from stream_events
where table_id = '<id>' and created_at > now() - interval '1 day' order by created_at;
```

`api/tournament.ts` also `console.error`s each upstream failure (type, status, URL) to Vercel's runtime logs, which Pro keeps for 1 day (30 with Observability Plus).

## Featured cards

A card from a player's decklist shown in that player's side column, between the game-win pips and the lore. Per table, `featured_cards` is `off` (the default), `fade` (the panel's "15 seconds") or `stay`. With it on, each Player card has a picker (`FeaturedPicker`): the matched deck as tiles; a click writes `pN_featured` (the name as written in the decklist) and `pN_featured_at` (the panel's clock); clicking the card that's on stream clears it. `featuredPhase(mode, name, at, now)` says whether a side's card is `shown`, `fading` (its last `FEATURED_FADE_MS`) or `hidden` (after `FEATURED_SECONDS`, 15, in `fade` mode), and both the view and the picker's highlight read it, so the view compares the panel's timestamp to its own clock as the round timer does. The view resolves the name through `matchDeckList()` on that side's decklist, so a card edited out of the list simply stops showing.

The card's slot is `flex-1 min-h-0` in the column's lower block, which is itself `min-h-0`: the card takes the free height, so the lore display sizes it (162×224 beside the big lore number, 276×383 with the lore track). Without `min-h-0` on the lower block, the full-size image's natural height pushed the column and squeezed the cam cutout. The card is not in the slot over the cam, so a deck, player card or metagame can show at the same time; the break screen doesn't show it.

## The slot over the cam

Decklist (`deck_shown`), player card (`card_shown`), metagame (`meta_shown`), matchups (`matchups_shown`) and standings (`standings_shown`) share one slot; every toggle that shows one goes through `slotTogglePatch()` (`streamPanel.js`), which spreads `SLOT_OFF` first, so it hides the others. `swapSidesPatch()` mirrors every per-side column and carries a shown deck with its player. `clearTablePatch()` clears the pairing (players, decklists, featured cards, player card, snapshots, anything shown) and keeps the event setup (name, logos, theme, timer, link, round, note, metagame text).

**Metagame** (`metaSlices()`): `meta_text` lines `<name> <decks>` or `<name> <n>%`, grouped into ink pairs by the inks the name starts with; no ink reads as Other, as do pairs under `META_OTHER_MAX_SHARE` (5%) in a room over `META_OTHER_MIN_PLAYERS` (50). `MetaPanel` draws one bar per pair painted half in each ink. While the table is linked to an event that shows deck inks, the panel's poll fills a **blank** box from round 1's pairings (the starting field, `inkPairCountLines()` in `lib/tournamentInks.js`); round 1 is fetched once per link, typed text is never replaced, and clearing the box refills it on the next poll. Otherwise three ways to fill it, all producing `Emerald/Steel 8` lines: carde.io's decklists export, JSON or CSV, dropped on the card (`decklistsFromExport()` in `lib/cardeExport.js`, see `docs/agents/tournaments.md`), the `scripts/carde-field-export.js` bookmarklet run on the carde.io admin page, or Field Breakdown's "Copy for Stream Overlay".

**Matchups** (`buildMatchupsSnapshot()`): Send matchups in the Event card fetches every started round of the linked event (`fetchAllRoundMatches()`) and writes the `MATCHUP_PAIRS` (8) most played ink pairs (`inkPairMeta()`, players and the record against other pairs, mirrors left out) and `cells[row][col]`, the row pair's record against the column pair (`inkPairMatrix()`), captioned with the active round; it errors when no match carries deck inks. `MatchupsPanel` draws it as a grid of match win rates (draws half), green above 50% and red below, faded under 5 matches, mirrors on the diagonal, a "vs field" column last; framed over the cam or bare on the break screen. A snapshot like standings: re-send after each round.

**Standings**: the snapshot Send standings writes (`buildStandingsSnapshot()`), its top `STANDINGS_ROWS` (16) in two columns. `StandingsPanel` draws it framed over the cam (the Standings card's Show on stream, or 6) or bare on the break screen.

## Theme

`theme_fill`, `theme_banner` and `theme_accent` per table, defaulting to `DEFAULT_THEME` (ink black, forge gold); `theme_banner` is `''` until an operator picks a banner color, and a blank banner matches the fill (`themeOf()`), so most tables change one fill and the panel's Match fill button blanks it again. Text color is derived by `themeTextColor()` (WCAG luminance) for the fill and for the banner, never stored. The view sets `--fill`, `--accent`, `--on-fill` on the frame root and every color utility reads them (`bg-(--fill)`); `TopBanner` rebinds `--fill` and `--on-fill` to the banner's pair, so the banner alone takes `theme_banner` (a lighter banner over darker sides, say). The break screen and the panels over the cam stay on `theme_fill`. Fonts, layout and the InkbornForge lockup stay fixed.

## Applying a migration

Write the file under `supabase/migrations/NNN_stream_tables_<thing>.sql`, then apply it to the live project with the Supabase MCP `apply_migration`. Statements the MCP classes as destructive (`DROP … IF EXISTS` included) stall waiting for a confirmation that never comes; on a fresh schema apply the file's statements without those guards. `DROP CONSTRAINT` followed by `ADD CONSTRAINT` has applied cleanly. Always extend `stream_table_public()` in the same migration when adding a public column.

## Verifying a change

Every surface renders from a mocked row with no Supabase: see `docs/agents/ui-screenshots.md` for the Playwright setup (the panel needs the fake session and a `stream_tables` intercept; view, controller and notes need only a `get_stream_table` RPC intercept; all four also intercept `log_stream_event`, so a failure on a mocked page is not written to the real project's event log). Screenshots live in `docs/screenshots/stream-overlay-*.png` and go in the PR body.

## Design history, so it is not retried

- The first version kept state in the panel's localStorage on a Broadcast channel with a heartbeat: one stream per browser profile, and the panel tab as a single point of failure (background tabs throttle timers). The row replaced it.
- "Send to Stream Overlay" buttons once lived on Tournament Lookup; they hid the flow on a player tool, so the linked event moved into the panel.
- The metagame chart was a pie, then per-archetype bars, before one bar per ink pair.
- Deliberately not built, cheap to add: any layout other than 1920×1080.
- The featured card was first specced over the gameplay area; it moved into the side column so it never covers the game (`docs/superpowers/specs/2026-10-30-stream-overlay-featured-card-design.md`).

## Decklist Inspector and its overlay

`/decklist-inspector` (`DecklistInspectorPage.jsx`, supporter-gated) is the content-creator decklist view: browse by type/cost, pin up to 4 cards' full art beside stat charts, copy an OBS overlay link, and open the deck as a share image (`decklistShareImage.js`: every card's art with cost and count, type counts and curve, 4:5 or 16:9 with the webcam corner; card art needs `/api/card-image`, which Vite does not serve, so a local browser check mocks that route). `/decklist-inspector/overlay` (`DecklistOverlayPage.jsx`) is the chrome-less, read-only render for an OBS Browser Source; the deck comes entirely from the `?deck=` param (`decklistShared.js` `encodeDeckParam`/`decodeDeckParam`). It is **deliberately not supporter-gated**: a Browser Source has no Supabase session, and the view exposes only what is in the link. `Nav`/`Footer` are hidden there, as on every `/stream-overlay/*` sub-route and `/lore-tracker`. Both pages draw the deck through `components/DecklistBuckets.jsx` (the cards under their type headings, from `buildBuckets()`); the Inspector's stat charts are `components/decklistInspector/Charts.jsx` (`PieChart`, `BarChart`, `CostCurveChart`) over `inkableCounts()` and `costCurve()` in `src/lib/decklistInspector.js`, whose `shareImageInput()` feeds the share image. `matchDeckList()`, `buildBuckets()` and `deckInks()` are shared with the Stream Overlay's decklist panel, which shows the card images (`deckCardWidth()` sizes them to fit the whole deck).
