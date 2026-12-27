# duels.ink data: match history, gamelogs, meta stats and the tools on them

Read before touching Match History, Analytics, the Library and player profiles, Winrate Matrix, Meta Synthesis, Deck Doctor, the Deck Iteration Lab, Practice Plan, Stock Deck Lists, Deck Insights or the Game Scraper. The `duels-api-docs` skill fetches the upstream docs; `gamelog-pipeline` holds the parsing invariants; `chrome-extension-mv3` holds the scraper's 4-script relay.

## Match History Game Object Shape

Key fields on game objects from the duels.ink API:
- `your_player` (1 or 2; 3 or 4 in a four-player Coconut Pod game, which Match History does not offer for gamelog import because Analytics models two seats), `your_deck_id`, `your_deck_colors` ("ruby/sapphire"), `your_decklist` (array of `{cardId, count}`)
- `opp_display_name`, `opp_deck_colors` (the opponent's decklist is never returned)
- `started_at` (ISO string — game time), `went_first`, `result`, `queue_name`
- `gamelog_id`, `mmr_delta`, `your_lore`, `opp_lore`

## Match History Filters

Match History uses a cascading filter pattern where each filter layer narrows the options available to filters below it. The cascade is `applyFilters(games, filters)` in `matchHistory.js` (pure, tested), which returns the option lists, the deck stats and `filteredGames`:

```
games → afterDate → afterQueue → afterMyColors → afterOppColors → filteredGames
```

`SessionInsights` (the Sessions & Tilt card) reads `filteredGames`, so every filter above scopes it too.

Color options exclude 3+ ink entries (sealed/limited formats). Deck identity uses `your_deck_id` (stable API field) with `deckFingerprint(your_decklist)` as fallback (`deckKey()` in `matchHistory.js`). Deck names are stored in localStorage under `lorcana_deck_names`.

`MatchHistoryPage` is state and layout: loading, the filter state, the selection and the bulk gamelog import. The rest of its logic is in `matchHistory.js` (Bo3 series grouping `groupMatches()`, `toggleSelection()`/`selectionSummary()`, `gamelogMeta()` for an import, `retryRateLimited()`), its localStorage in `matchHistoryStore.js` (`lorcana_deck_names`, `lorcana_deck_details`, `lorcana_deleted_deck_ids`, `lorcana_my_name`), and its markup in `components/matchHistory/` (`MatchFilters`, `DeckStats`, `MatchTable` over `GameRows`, `BulkBar`, `ImportGamelogButton`). `useDeckDetails` fetches each deck's current duels.ink list once, caches it and remembers a 404, so a deleted deck is not asked for again. One game's import is `importGamelog()` in `gamelogImport.js` (download, `parseGamelog`, `saveGamelog`), used by the bulk import and by a row's Gamelog button.

`sessionStats.js` behind the Sessions & Tilt card: `buildSessions()` excludes bot games and starts a new session after a `SESSION_GAP_MINUTES` (30) gap between `ended_at` and the next `started_at`; it throws on a row missing either timestamp. Also `winRateByPosition()`, `winRateAfterLossStreak()` (streaks reset at session boundaries, and draws don't move them), `winRateByTimeOfDay()`/`winRateByDayOfWeek()` (browser-local time), and `stopLossSuggestion()`, which only suggests a break when the after-streak gap's `diffInterval()` is entirely below zero with at least 15 games.

## Gamelog Pipeline

This is the most complex data flow in the app:

1. `fetchGamelogBuffer(gameId)` in `duelsApi.js` hits `/api/duels?endpoint=gamelog`, which fetches a gzip binary from `https://duels.ink/g/{id}`
2. `decompressGzip(arrayBuffer)` in `parseGamelog.js` decompresses via native `DecompressionStream('gzip')`
3. `parseGamelog(id, logs, meta)` processes an array of log entries with `{type, player, turnNumber, data, visibility}` shape into a structured object with per-player draw sequences, challenges, lore events, and card effects
4. The result is saved to IndexedDB via `gamelogHistory.js` and displayed in `AnalyticsPage` (the drilldown is `components/analytics/GamelogDetail.jsx` over `components/gamelog/*`, with its derivations in `gamelogView.js`)

Steps 1 to 4 for one game are `importGamelog()` in `gamelogImport.js`. `/gamelog` (`GamelogViewerPage`) does not run the full parser: it shows `summarizeGamelog()` (`gamelogSummary.js`: names, winner, rounds, each player's opening hand, mulligan and card counts) through the same `components/gamelog/` pieces.

Key parsing details in `parseGamelog.js`:
- Junior Woodchuck Guidebook's activation (draw 2) logs no ability event, only two same-tick `CARD_DRAWN` not preceded by `ABILITY_TRIGGERED`/`TURN_DRAW`; `isGuidebookActivation` credits those to the Guidebook while the player has an unactivated copy in play (`guidebooksInPlay`)
- `CARD_PUT_INTO_INKWELL` with `fromZone === 'field'` means the *other* player caused the removal (e.g. Let It Go, Hades) — attribute as effectRemovals on the other player's last played card
- `lastPlayedByPlayer` tracks the most recently played card per player for effect attribution
- `plays: [{ turn, player, cardName, cardId }]` lists every `CARD_PLAYED` in event order; `turns[].plays` is only a count
- The raw-entry readers (`toSeat`, `cardRefsOf`, `mulliganHands`, `toCardList`) are in `gamelogEntries.js`, shared with `gamelogSummary.js`, and the opponent's inferred decklist is `inferDecklist()` in `inferredDecklist.js`. `mcp-server` imports the parser under plain node, so every import on that path keeps its `.js` extension

## Analytics

`AnalyticsPage` is state and layout over libs and `components/analytics/*`: it loads the stored gamelogs, holds the filter state and which sections are open (`PageSection`), and enriches the filtered games (`enrichGame()` in `analyticsAggregation.js`). The filter cascade, the deck cards and the headline numbers are `analyticsOverview.js` (`filterGames()`, `buildDeckStats()`, `summarizeRecord()`), drawn by `AnalyticsFilters`, `DeckPicker` and `OverviewStats`. The chart series and their SVG maths are `analyticsTrends.js`, drawn by `TrendCharts` and `CardImpactViews` on `chartParts` (`useChartWidth` sets each chart's viewBox to its rendered width). The Card Stats and Challenge Stats rows are `cardStatTables.js` (`StatTables`, `ChallengeStats`), and the matchup matrix is `matchupGrid.js` over `buildWinrateMatrixFromGames()` (`MatchupViews`).

## Turning points

The Analytics section of that name (`components/analytics/TurningPoints.jsx`) and the drilldown's lore race (`LoreRaceChart` in `components/gamelog/GameCharts.jsx`) run on `turningPoints.js` (pure, tested). A round is duels.ink's shared `turnNumber` (the first player's opening round is solo), and the UI says "round".
- **Lore curve** (`loreCurve`): each player's total after each round 0..N, carried forward from `loreEvents`, both starting at 0.
- **Decisive round** (`decisiveRound`): the first round after which the winner's lead is never lost or tied again; a wire-to-wire game's is the round of the winner's first lore. Null for a game without a winner and for one the winner did not finish ahead on lore (a concession or timeout while level or behind), so those count as games but not in the decisive-round stats.
- **Deficit** (losses): the winner's lead at the decisive round. **Comeback**: a win in which you trailed by `COMEBACK_LORE` (5) or more at any round from round 3 on. **Late-deficit win rate**: your win rate in games where you trailed by 5 or more after round 5.
- `aggregateTurningPoints(games)` takes games with `myPlayerNum` resolved (Analytics passes its enriched games, so every filter applies) and leaves out games without a winner. "Usually decided on round a to b" is the middle half (quartiles) of the decisive rounds. Rates carry `wilsonInterval()` and `n`; under `MIN_GAMES` (10) the section says "Import more games", and each sentence needs 5 games of its own.
- The decisive-round cards come from the parser's `plays`. `AnalyticsPage` adds `plays` to a stored record that has `_rawLogs` but no `plays` after the games render (an effect on `games`, written back with `saveGamelog`); a record without `_rawLogs` simply has no card data.

## Chrome Extension

`/chrome-extension/` is a separate artifact built with Manifest V3. `npm run build` calls `build-extension.js` which packages it into `/public/lorcana-extension.zip`. It does not share source with the main React app. Users download it from `/extension` (`ExtensionPage`, which reads the version from the manifest). Bump `manifest.json`'s `version` and run `node build-extension.js` to ship a change; the zip in `public/` is committed.

The popup (`popup.html`) also carries **inkDecks pull**: `inkdecks-parsers.js` (DOM parsers and the URL router, exposed as `globalThis.InkdecksParsers`) and `inkdecks-popup.js` export inkdecks.com pages to JSON. Both load as classic scripts into one global scope, so a top-level name declared in both breaks the popup silently; reach the parsers through `InkdecksParsers`.

Data flow when spectating a duels.ink game:

1. User visits `duels.ink/spectate/{uuid}`
2. `patch.js` (MAIN world, `document_start`) patches `WebSocket.prototype` to intercept all game messages
3. `relay.js` (ISOLATED world) receives `postMessage` from `patch.js` and forwards to `background.js`
4. `background.js` (service worker) stores game state in `chrome.storage.local` under `lorcana_active_games`, keyed by UUID; prunes entries older than 2 hours
5. `bridge.js` (injected on lorcana-pro-tools pages) polls `chrome.storage.local` and posts a `lorcana_active_games` message to the page
6. `GameScraperPage` listens for the message and renders the live game state: `parseLiveGame()` in `liveGame.js` (pure, tested) turns a `spectator_update` payload into the display shape `GameView` renders and `scoutedGames.js` stores. The extension is the only source: `bridge.js` also writes every update to the `games` store itself, so the page never saves. `RawPayloadInspector` is the page's debug view of a relayed game

The extension merges incoming `spectator_update` payloads — any field that ever appeared in a game's `meta` is retained across updates.

## Unified Opponent Profiles

`LibraryPage` loads the scouted games and the gamelogs and hands them to `components/library/` (`HistoryTab`, `PlayersTab`, `ImportPanel` for a shared snapshot); the Players tab's name and ink filter is `filterPlayers()` in `scoutingLibrary.js`, and the players hidden from it are a localStorage list (`ignoredPlayers.js`, `lorcana_ignored_players`).

`/library?tab=players` and `/players/:name` merge two independent opponent-tracking systems into one view — there is no route dedicated to gamelog-only opponent data anymore (`/opponent-directory` redirects to `/library?tab=players`):
- **Scouted games** (`scoutedGames.js`) — full board-state snapshots captured via the Chrome extension or an imported shared snapshot. Games may not even involve the signed-in user (spectating two strangers is possible), so stats here are tracked per named player as *that player's own* record, not "my record against them".
- **Imported duels.ink gamelogs** (`gamelogHistory.js`, aggregated per-opponent by `opponentDirectory.js`'s `buildDirectory()`) — always games the signed-in user actually played, with coarser per-card totals (played/inked/discarded/destroyed) but no turn-by-turn detail. `buildDirectory()`'s `wins`/`losses` are from *my* perspective (my record against that opponent); `playerProfiles.js` flips them (`wins`/`losses` swapped) when merging so the unified profile's `wins`/`losses` consistently mean "this opponent's own record", matching the scouted side.

`playerProfiles.js` does the merge:
- `listPlayers(records, gamelogs)` — per-opponent summary (games/W-L/deck count) for the Players tab list, keyed by name across both sources. `scoutedGameCount`/`gamelogGameCount` are broken out so the UI can show where the numbers came from.
- `buildPlayerProfile(records, gamelogs, name)` — full per-opponent detail for `PlayerProfilePage`. Decks are bucketed by ink-color key (`matchupKey()`) and merged via `mergeDeckBuckets()`: a deck seen in only one source keeps that source's fields (`hasScoutedData`/`hasGamelogData` flags tell the UI which); a deck seen in both sums games/wins/losses and combines card stats by name (scouted `plays`/`inks` — max observed in a single game, used for the inferred-decklist `estimatedCopies` — alongside gamelog `played`/`inked`/`discarded`/`destroyed`, summed across games). Play-pattern stats (quests/turn, ink rate, went-first rate) require the full per-turn log a gamelog import doesn't carry, so they're scouted-only and read as 0 for a gamelog-only deck.

The two sources can't be deduplicated against each other — there's no shared game ID between a spectated match and a duels.ink gamelog export — so if the same physical game was somehow captured by both, it's counted twice rather than merged 1:1. In practice this is rare enough not to matter (spectating your own game and also importing its gamelog).

## Winrate Matrix & Metagame Analysis

`AnalyticsPage` builds its matchup matrix from imported gamelogs (`gamelogHistory.js`) via `buildWinrateMatrix.js`, laid out as my ink pairs against the opponents' by `matchupGrid()` in `matchupGrid.js`. (`WinrateMatrixPage` is unrelated — it pulls public meta stats from the duels.ink API via `fetchStats`, not local records.) `buildWinrateMatrix.js`:
- Groups games by `(myColors, oppColors)` pair using sorted JSON string keys
- Tracks wins, games, and first/second player splits per matchup
- Returns `{ matchups, colorPairs, totalGames, winLossMatrix }` — the matrix is a nested map `[playerColorKey][oppColorKey]`

`metagameAnalysis.js` (`analyzeOpponentMetagame`) groups by opponent color pair and returns frequency + win rate sorted by game count.

`WinrateMatrixPage` (defaults to Core Bo1) has two collapsible sections. **Win Rates** (open by default) groups by Archetypes (default) or Ink pairs and shows a Matrix (default) or a List; the archetype matrix is `archetypeMatrix()` (`metaSynthesis.js`) — archetypes with ≥1% of the meta, pairings under 30 games blanked (`ARCHETYPE_MATRIX_MIN_META_SHARE`, `ARCHETYPE_CELL_MIN_GAMES` in `winrateMatrixView.js`); the ink-pair matrix and list are `inkPairMatrix()` and `inkPairList()` in `inkPairMatrix.js` (not the Tournament Lookup function of the same name in `tournamentInks.js`) — and the archetype list expands a row's matchups inline. **Play and draw**: `turnOrder.js` (pure, tested) splits a matchup row's record by who took the first turn (`firstPlayerGames` with `firstPlayerWinRate` on ink-pair `matchups`, with `firstPlayerWins` on `archetypeMatchups`; the draw side is what is left, the other deck's view is `otherSide()`, a mirror counts both seats). Every matrix cell and list row carries `play` and `draw` (`{ games, winRate }`); the matrix's Overall / On the play / On the draw pills (`TURN_ORDERS`) pick which one a cell shows, with the 30-game floor applied to that side's games, and the list shows both as columns. An archetype's own play and draw rates (`archetypeTurnOrder()`) sum its `archetypeMatchups`, which only cover games against named archetypes (about 80% of its games), so they do not average to its win rate. **Archetype Meta Drift** is built on grouped archetypes (`aggregateArchetypes`, below). When opened, it fetches the last 5 of `meta.availableWeeks` (`period=week:<startDate>`) for the selected queue/ranks in parallel. `archetypeDrift()` (`metaDrift.js`) gives one row per archetype with each week's win rate, games and play rate, plus the overall change from the first week to the latest complete week (not week-over-week), plus a "Last week" column for the latest complete week vs the one before; each change header names its span. The in-progress week is shown but excluded, since its sample is partial. Rows sort by the latest complete week's games or win rate. Clicking an archetype expands `archetypeMatchupDrift()` in a row directly beneath it: its win rate vs each other archetype per week (mirrors omitted). Nothing is stored — it works on a first visit. "% of the meta" everywhere (this page, Meta Synthesis) is `metaShare()` (`metaSynthesis.js`): share of decks, archetype games ÷ (2 × `activity.totalGames`), since every game has two decks (`colorPairs` games sum to exactly 2× `totalGames`). duels.ink's own "play rate" divides by games and is twice this. Named archetypes cover ~80% of decks in Core, so their shares sum to less than 100%. (Drift used to diff daily color-pair snapshots saved in IndexedDB; `db.js` v5 drops that `metaSnapshots` store.)

The page itself is state, fetching and layout. The queue, period and rank-band filters and their saved choices (`lorcana_winrate_matrix_filters`) are `metaFilters.js`, shared with Meta Synthesis; how numbers are worded and coloured is `winrateMatrixView.js`; the markup is `components/winrateMatrix/` (`MatrixGrid`, `WinRateList`, `MetaDrift` over `DriftTable`, `StatsTable`, `SectionHeader`).

The page's Archetypes table uses `aggregateArchetypes()` (`metaSynthesis.js`), same as Meta Synthesis: duels.ink's `profiles` are per-build-variant clusters, it reuses one `archetypeName` across several `archetypeSlug`s of the same colors, and one slug can carry several names — so profiles are grouped by colors + `archetypeName`, the only distinction a player can see (Core Bo1 Set 13: 89 named profiles → 30 archetypes). `archetypeMatchups` is keyed by profile `id` and is rolled up to the same groups by `archetypeMatchupSummary()`.

## Meta Synthesis

`MetaSynthesisPage` turns duels.ink's `/api/stats/meta` response (`fetchStats`) into plain English. `metaSynthesis.js` holds pure, unit-tested functions:
- `aggregateArchetypes()` merges duels.ink's per-variant cluster profiles into one archetype per colors + archetype name.
- `buildSynthesis()` covers most-played, top and bottom win rate with a sample floor, matchup summaries, and best/worst signature cards.
- `compareRankBands()` / `compareWeeks()` produce the "higher ranks vs lower" and "this week vs last" deltas.

The page defaults to the user's own rank band (`fetchCurrentMmr` → `rankTiers.js`) and the latest week, offers Core/Infinity × Bo1/Bo3, persists filters in localStorage (`lorcana_meta_synthesis_filters`, read through `loadFilters()` and `parseSynthesisFilters()` in `metaFilters.js`, which also holds the queue, period and rank-band helpers it shares with Winrate Matrix), and has a share image (`metaSynthesisShareImage.js`). Its trend charts' series are `archetypeTrendSeries()` in `metaTrend.js`, and its filter bar, tables, panels and text blocks are `components/metaSynthesis/` (`SynthesisFilters`, `SynthesisTables`, `Panel`, `Blocks`).

## Deck Doctor

`DeckDoctorPage` (`/deck-doctor`, supporter-gated, Coaching Tools) joins three things the app already has for one deck. All logic is in `deckDoctor.js` (pure, unit-tested); the page composes it and the `components/deckDoctor/*` sections.

- **Your list and results** come from match history (`fetchAllMatchHistory()`): every row carries the exact `your_decklist`, so decks group by `your_deck_id` (else list fingerprint) as on Match History, and a deck's versions are its games grouped by fingerprint. Sealed/draft queues are excluded. Match-history queue ids aren't stats queue keys, so decks aren't filtered by queue; choosing a deck defaults the field queue from its `queue_name` (`defaultQueueFor()`), and the user can override. A pasted `4 Card Name` list works too (field sections only); LorcanaJSON lists a reprint under each printing's id and duels.ink names one, so `countsFromPasted()` takes the printing the feed uses (`fieldCardIds()`).
- **The field** is `fetchStats({ queue, period: 'all_time' })`, current era only. `assignArchetype()` scores each same-colour archetype (`aggregateArchetypes()`) by overlap with its representative variant's `centroidCounts` — Σ min(yours, centroid) ÷ the larger deck — and assigns none below 50% (`MIN_ARCHETYPE_OVERLAP`); a picker offers the others with their overlap. Lift comes from the profile's `cardLift` and from `pairCardLift`, a per-colour-pair list of 10 lift entries the feed also carries, keyed `amber/ruby` (lowercase, sorted, `/`). The field's matchup rate is `archetypeMatchups` rolled up from profile ids to opponent colour pairs (as side B, wins = games − winsA), falling back to colour-pair `matchups` when no archetype is assigned.
- **Your cards** are `computeCardImpact()` over imported gamelogs whose `deck_id` matches, with `fetchPersonalStats()` deck versions as Analytics does; without imports the section is a prompt.

Every read of the undocumented fields is null-safe and hides its own section. With no profiles for the era the page shows a banner and only the verdict and your own sections. Note on the feed (checked 2026-10-22): an unscoped `period=all_time` call returns no profiles for Set 14, but the era-scoped call `fetchStats` makes (`era=set-14-core`) returns 78; an unknown era key silently falls back to the current era (`meta.eraResolution: 'current'`), and Set 13's key is `set-13`.

## Matchup Playbook

`MatchupPlaybookPage` (`/matchup-playbook`, supporter-gated, Coaching Tools) is one sheet per opposing ink pair for one deck. It computes nothing new: `matchupPlaybook.js` (pure, tested) joins the libs above, and the page loads data exactly as Deck Doctor does (match history, `fetchStats({ queue, period: 'all_time' })`, imported gamelogs by `deck_id`, `fetchPersonalStats()` deck versions).

- **Sheets key on ink pairs**, since that is all a match-history row or gamelog knows about an opponent; the archetypes inside a pair are listed on its sheet. `buildPlaybook()` makes one per two-ink pair in `stats.colorPairs` or in the deck's record, most common first; `common` is false under `MIN_FIELD_SHARE` (3%) of the field unless the player has `MIN_MATCHUP_GAMES` (5) against it, and the page hides those until "Every ink pair" is ticked.
- **Field** rate: `archetypeVsColorPairs()` for the archetype `assignArchetype()` gives the deck's latest list, else `colorPairField()`.
- **You**: `personalRecords()` (match-history rows, split by `went_first`), `shrinkWR()` toward the field's rate and `wilsonInterval()` of the raw record. No games gives no estimate; under 5 the sheet says "Small sample" and greys the number.
- **Their threats**: `opposingArchetypes()`, the pair's two most-played archetypes with `topSignatureCards()`.
- **Your key cards**: `keyCards()` runs `computeCardImpact()` and `aggregateMulliganWinRates()` over the deck's gamelogs against that pair (`oppInkCombo`); the Kept and Sent columns are win-loss records, not percentages.
- **Game plan** notes live in Supabase `matchup_playbook_notes` (migration 049, owner RLS), one row per deck and opposing ink pair; `matchupPlaybookStore.js` is the I/O (`loadNotes()` once per page load, `saveNote()` when a field loses focus and its text changed; an emptied note deletes its row). A failed load or save shows above the sheets. The chosen deck stays in localStorage `lorcana_matchup_playbook` (`{ deckKey }`). Print uses the `no-print` class on the controls.

## Play Puzzles

`PuzzlesPage` (`/puzzles`, supporter-gated, Coaching Tools) reads the saved gamelogs (`getAllGamelogs()`, the 300 newest with `_rawLogs`) and runs them through `puzzles.js`: `puzzlesFromGames(games, buildCardIdToCard(cards))` calls `extractPuzzles(rawLogs, myPlayerNum, cardById)` per game. One puzzle type only, the clean kill, because it is the only board choice shown to go with winning (`docs/analysis/best-play-puzzles.md`). A puzzle is a trusted turn of the player's (`boardRows()`) with a clean kill among the options at the turn's first quest, challenge or end-turn choice, on which they took one (`played: 'took'`) or ended the turn with one open (`'left'`): the two groups `scripts/clean-kills.py` compares. Turns where the kill went away some other way are not puzzles. The board is cloned from a second `createBoard()` pass that counts decisions the way `boardRows()` does, so a change to what counts as a decision there must be mirrored in `isDecision()`. `judge()` calls any clean kill right and the one on the most expensive character best. `dry` on the opponent's entries is stale on the player's turn and is not shown. Do not add a puzzle type without the same kind of evidence.

## Practice Plan

`PracticePlanPage` (`/practice-plan`) is state and layout over `practicePlan.js` (pure, tested) and `components/practicePlan/`. The lib joins the player's match history with the public matchup matrix into one row per opposing ink pair (`buildPlanRows()`, keyed by `matchupKey()`), with the meta shares the player can edit (`effectiveMeta()`, `planningShares()`), the decks they have reps on ranked by expected event win rate (`deckAlternatives()`) and the leaks to drill by matchup (`leaksByMatchup()`, `weakMatchupDrills()` over `leakDetection.js`). The simulated tournament is `tournamentOutlook()` in `practiceSim.js`, beside the interval and shrinkage maths (`wilsonInterval()`, `diffInterval()`, `shrinkWR()`). Components: `PlanControls`, `PlanTable`, `TournamentOutlook`, `SkillsToDrill`, `DeckAlternatives`, `Methodology`.

## Deck Iteration Lab

`DeckLabPage` (`/deck-lab`, supporter-gated, Coaching Tools) loads the whole match history (`fetchAllMatchHistory({ limit: 250, maxPages: Infinity, onPage })`, progress shown as it pages) and runs it through `deckVersions.js`: `fromMatchHistoryRow()` → `buildDeckVersions(games, buildCardIdToName(cards))`. Versions are keyed by card *name*, so a reprint or promo swap stays one version (`docs/FEATURE_PROPOSALS.md` §3 has the evidence). A card id missing from LorcanaJSON makes `buildDeckVersions()` throw, and the page shows that error rather than guessing. The timeline and compare views are `components/deckVersions/DeckVersionTimeline` and `DeckVersionCompare`, built to be reused by Match History and Analytics (build steps 4 and 5). Sealed and draft games are dropped first (`isLimited()` from `deckDoctor.js`), and only decks still returned by `fetchDecks()` (your current duels.ink decks, which also supply the names) are shown, since a deck missing there was deleted and isn't being iterated on; a failed `fetchDecks()` is an error, not a silent fallback. Decks are listed most recently played first. `?deck=<your_deck_id>` selects a deck.

## Stock Deck Lists

`StockDecksPage` (`/stock-decks`) shows a starting list for every named duels.ink archetype, grouped by ink pair. Each folder in `STOCK_DECK_FOLDERS` (`stockDecks.js`) pins one duels.ink queue + era (`fetchEraStats()` in `duelsApi.js`, `period=all_time`), so an old set's folder keeps showing that set's lists; add a folder per new set or meta. A list is the `centroidCounts` (duels.ink's average build, cardId → copies) of the archetype's most-played variant (`representativeProfile()` in `metaSynthesis.js`). Centroids occasionally total 61–62 cards; the page shows the real total rather than trimming. The card page's "In the duels.ink meta" section reads the same feed per folder through `cardMetaStats.js` (`docs/agents/cards.md`).

`ForgeDecksPage` (`/forge-decks`) shows the site's own recommended lists in the same folders, one file each at `content/forge-decks/<folder id>/<slug>.txt`: a `name`/`inks`/optional `note` frontmatter block (`frontmatter.js`, shared with the blog) over `4 Card Name` lines. `forgeDecks.js` loads them at build time and throws on a malformed file; card names are matched to LorcanaJSON `fullName` at runtime, and unmatched names are listed under the list rather than hidden. Adding a file publishes it.

## Deck Insights and hand inference

**Deck Insights** (`DrawOddsPage.jsx`, which exports `DeckInsightsPage`) is state and layout over these libs and the tiles in `components/deckInsights/`:
- `drawOddsMath.js`: log-space binomial coefficients to avoid overflow and the hypergeometric distribution for exact draw probabilities.
- `monteCarloSim.js`: the group and joint simulations that model mulligans (`keepInMulligan`) and scry effects, 25,000 iterations (`MC_ITERS`). `targetedOdds.js` runs them for the Targeted Card Odds groups and their combinations (`simulateTargetedOdds()`; a combo's per-turn overview uses 8,000).
- `consistencySim.js`: Curve Probability and the two Brickability risks (20,000 iterations each). They deal from the listed copies, capped at the deck size, so a short list is not padded with blanks; under 7 cards the tiles hide. Format Legality's legal-set range, rotation date and set names come from LorcanaJSON's `sets`, never hard-coded.
- `questPressureSim.js`: cumulative lore over `SIM_TURNS` (12) turns, 15,000 iterations.
- `simDeck.js`: what those three share: a seed hashed from each simulation's own inputs (so the same deck and settings always show the same numbers), the shuffle and the mulligan pool.
- `deckInsights.js` (pure, tested): what each tile shows, from the parsed list and LorcanaJSON (`buildCardLookups()`, legality, ink curve, colour balance, lore density, the quest-pressure chart).
- `deckInsightsStore.js`: the saved state under localStorage `drawOdds.*` (the list, deck size, turn order, mulligan size, bonus draws, card groups, scry sources) and the "Copy link" URL, which carries the same state in its `#d=` hash. Match History, Analytics and `DeckListCard` hand a list over by writing `drawOdds.deckText`.

**Hand inference** (`handInference.js` + `HandPredictor.jsx`): hypergeometric P(≥1 copy in hand) given remaining deck size and current hand size, combining observed deck composition with historical player profiles as a prior.

## Review Queue

`/review` (`ReviewPage`) lists games flagged from the extension popup on a duels.ink `/game/<id>` or `/replay/<id>` tab. The popup queues flags in `chrome.storage.local`; the page asks `bridge.js` for them (`lorcana_review_request` → `lorcana_review_queue`), upserts them into `review_flags` (migration 036, owner RLS; 037 capped the note at 500 characters, 041 raises it to 2000: the popup textarea's `maxlength` and `NOTE_MAX`, change all three together), then acks so the extension drops them. `reviewFlags.js` (pure, tested) matches each flag to a match history row by `game_id` or `replay_id`, the two ids of one game, fetched from three hours before the oldest flag. A game flag's replay link needs the duels.ink token and a finished game; a replay flag links without either. The page also takes pasted duels.ink replay links without the extension: `flagsFromLinks` reads every `/replay/<id>` (or `/r/<id>`) link out of the pasted text into replay flags, and takes no `/game/` link (the error says to paste a replay) A replay flag, pasted or from the extension, resolves from its own replay file rather than match history: `fetchReplay` reads `/r/<id>` through `/api/duels?endpoint=replay` (public, no token) and `detailsFromReplay` saves the opponent, result and decklist of the player who saved the replay onto the flag, so a replay of any age, or someone else's, shows its details.

**Archiving**: a row's Archive button sets `archived_at` (migration 041) rather than deleting; archived games move to a collapsed Archived section on both the owner's page and the coach's shared view, where the owner can Restore or Delete (behind a `window.confirm`). Only active flags feed `historyFrom` and Copy all replay links. Notes are edited inline on `/review` (`updateFlag`); a flag's note can't be edited in the extension, since it leaves the extension once saved. **Sharing**: `/review` creates a `review_shares` row (migration 038) whose token makes the unlisted link `/review/shared/<token>` (`ReviewSharedPage`, no sign-in). It reads the owner's current flags through `get_shared_review(token)`, a SECURITY DEFINER function that returns null once the owner presses Stop sharing (the row is deleted). A coach has no match history, so the owner's page saves what history resolves onto each flag (`replay_id`, `result`, `opp_name`, `opp_colors`, and `decklist` from migration 039; `detailsToSave`), and `resolveFlags` falls back to those columns. Each game has a collapsed **Decklist** showing that game's deck as card art (`deckCards`, rendered with `CardGrid`). The same decklist gives the player's own inks, shown before the result (`deckInks`), so both views show which deck was played without another saved column.

**Coach comments**: the coach's view is read-only except for one comment per game. Add comment / Edit comment on `ReviewSharedPage` calls `set_shared_review_comment(token, kind, duels_id, comment)` (migration 043, SECURITY DEFINER, granted to `anon`), which writes `review_flags.coach_comment` on a flag of the token's owner and raises once the link is stopped or the game deleted. The cap is 2000 characters, the same `NOTE_MAX` as the owner's note. `ReviewFlagList` draws it under the note (`CoachComment`) on both views; the owner reads it on `/review` and has no editor for it. It is a single comment, not a thread, and anyone holding the link can write it. A coaching session's copy of a game (`gameFromFlag`) does not carry it.

Both `/review` and `/coaching-log` are supporter-gated (`SUPPORTER_PATHS`); the two coach links (`/review/shared/<token>`, `/coaching-log/shared/<token>`) are not, and keep working until their owner stops them. Anyone can still flag games in the extension, but a non-supporter's flags stay in `chrome.storage.local` until `/review` opens for them.

## Coaching Log

`/coaching-log` (`CoachingLogPage`) is a log of coaching sessions in `coaching_sessions` (migration 042, owner RLS), one row per session: `session_at`, `title`, `coach`, `notes`, and three jsonb arrays, `takeaways` (strings), `action_items` (`{ text, done }`) and `games`. `coachingLog.js` (pure, tested) holds the rules, `coachingLogStore.js` the Supabase calls. The left pane is the session list with a search box (`filterSessions`: every word, any field, in the browser) and a second tab, Open action items, that lists every unticked item by session (`openActionItems`). The selected session is `?session=<id>`. Ticking an action item saves at once (`toggleActionItem`); everything else goes through the form and its Save button.

**The form** (`SessionForm`) is the whole session. The page writes it to localStorage `lorcana_coaching_draft` (`{ id, form }`, id null for a new session) on every change and clears it on Save or Cancel, so a closed tab mid-session reopens on the unsaved form. There is no autosave to Supabase: with a coach link live it would show half-typed notes, and Cancel would mean nothing.

**Notes** are stored as the text typed. `noteMarkup.js` parses `**bold**`, `*italic*`, `[text](https://…)`, bare `http(s)://` links and `- ` bullets into a tree, and `NoteText` renders that tree as React elements, so note text never becomes HTML (the coach link shows other people's notes). A blank line starts a paragraph; other line breaks are kept. `NoteEditor`'s toolbar and Ctrl/⌘ B, I, K call the same module's `wrapSelection`, `insertLink` and `bulletLines`. `marked` is not an option here: it is a build-time dependency of the blog and never ships to the browser.

**Games reviewed.** `GamePicker` lists the user's review flags (`loadFlags`), archived ones included; Add copies the flag's saved columns onto the session (`gameFromFlag`). It is a copy, not a reference: deleting the flag later leaves the session's record, and the coach link needs no access to `review_flags`. A game flag whose replay isn't resolved yet (`canAttach`) can't be added until `/review` has saved its `replay_id`. `SessionView` draws the copies with `resolveFlags(games, [])` and `ReviewFlagList`, the same path the Review Queue's coach view uses.

**Sharing** is separate from the Review Queue's link: `coaching_log_shares` holds one token per owner, and `/coaching-log/shared/<token>` (`CoachingLogSharedPage`, no sign-in) reads every session through `get_shared_coaching_log(token)`, SECURITY DEFINER, null once the row is deleted. The coach's view reuses `SessionList` and `SessionView` without `onToggle` or `actions`, which makes the checkboxes read-only. `ShareWithCoach` is the card both tools show.
