# CLAUDE.md

Guidance for Claude Code in this repository. This file is the map; the reference for each area lives in `docs/agents/` and the procedures in `.claude/skills/`. Read the area's doc before changing its code.

## Commands

```bash
npm run dev        # Vite dev server (port 5173 or $PORT)
npm run build      # Build app + package Chrome extension (rewrites public/lorcana-extension.zip; restore it before committing)
npm run lint       # ESLint
npm test           # Vitest, once (npm run test:watch to watch)
```

Unit tests: `src/lib/__tests__/<lib>.test.js`, one per pure-logic lib in `src/lib/`, plus `api/_lib/__tests__/` for server-side pure helpers; `npm test` runs both and CI runs it on every push. UI behavior is verified in a browser: `docs/agents/ui-screenshots.md` is the recipe (local Vite server, never the Vercel preview, which sits behind a deployment-protection gate; mocks for gated pages; where screenshots go).

## Pull requests

1. Include the Vercel preview link, read from the vercel[bot] comment per the `vercel-preview-url` skill (the URL cannot be derived from the branch name).
2. Include screenshots for UI changes, before/after when a layout changed, saved under `docs/screenshots/` and referenced by raw GitHub URL.

## The owner on Play Hub

The repo owner plays as **[Inkshop] Teagan** on Ravensburger Play Hub: player ID `8770`, shown as "Teagan W" in the API (`player.id` on standings and matches, `user.id` on registrations). When asked about "my" standing, breakers or pairings in an event, look this player up rather than asking.

## Lorcana deckbuilding

Lorcana has **no sideboard**, in Bo1 or Bo3: a constructed deck is the 60 cards (up to 4 copies each), and nothing is swapped between games. Matchup answers ("tech") go in the main deck, usually the last 4–6 slots, ideally inkable so they are never dead in the wrong matchup. In deck advice say "tech slots", never "sideboard".

## Stack

React 19 + React Router 7 + Tailwind CSS 4 + Vite 8 on Vercel; serverless routes in `api/*.ts`; Supabase + Google OAuth. A user's own game data stays client-side (IndexedDB, localStorage). Supabase holds the session, a `profiles` table of supporter tiers, the admin-imported Tournament History archive, and each supporter's Stream Overlay tables. Local `.env` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; every server-side secret is listed in `docs/agents/api-routes.md`.

## Deeper reference

| Read before touching | Doc |
|---|---|
| `api/*`, server secrets, Discord bot, Metafy, Substack | `docs/agents/api-routes.md` |
| `/stream-overlay/*`, `streamOverlay.js`, `streamTables.js`, `stream_tables` migrations, Decklist Inspector overlay | `docs/agents/stream-overlay.md` |
| Tournament Lookup, Worlds Hub, DLC Hub, Store Lookup, Set Championships, Field Breakdown, `/results/*`, the Tournament History archive | `docs/agents/tournaments.md` |
| Match History, Analytics, Library, player profiles, Winrate Matrix, Meta Synthesis, Deck Doctor, Deck Iteration Lab, Stock Decks, Deck Insights, Game Scraper | `docs/agents/duels-data.md` |
| Blog, rules browser | `docs/agents/content.md` |
| [Format Coconut] | `docs/agents/coconut.md` |
| Card Search, card pages, the query syntax | `docs/agents/cards.md` |
| Any UI change that needs a screenshot or a browser check | `docs/agents/ui-screenshots.md` |

Skills (`.claude/skills/`) hold procedures and upstream API notes: `add-coconut-card` (also syncs the Coconut set with its Drive print sheet), `new-blog-post`, `tournament-history-sync`, `vercel-preview-url`, `vercel-proxy-pattern`, `ravensburger-tournament-api`, `duels-api-docs`, `lorcanajson-docs`, `discord-interactions-docs`, `gamelog-pipeline`, `chrome-extension-mv3`, `indexeddb-schema-map`, `lorcana-coach` (coach a player from their duels.ink games), `youtube-thumbnail` (the channel's thumbnails and titles, made as pairs: the house layout and 24 formats to vary it, title patterns, real card images composited over a generated ink background).

## Architecture

Pages in `src/pages/` are self-contained; shared logic lives in `src/lib/` as pure functions (tested) beside thin I/O modules. Page wrappers are full-width (`w-full px-6 py-8`), matching `Nav`/`Footer`; `max-w-* mx-auto` only for a small centered message or list.

### Routes (`src/App.jsx`)

| Route | Page | Purpose |
|---|---|---|
| `/` | `HomePage` | Tool catalog from `src/lib/siteSections.js` (Resources, Deckbuilding, Coaching, Tournament, Content Creators) |
| `/sitemap` | `SitemapPage` | The same catalog as plain links |
| `/blog`, `/blog/:slug` | `BlogIndexPage`, `BlogPostPage` | Posts from `content/blog/` |
| `/login`, `/auth/callback` | `LoginPage`, `AuthCallbackPage` | Google OAuth via Supabase |
| `/proxy` | `ProxyGeneratorPage` | B&W proxy print sheets, plus Coconut card faces |
| `/cards`, `/cards/:setCode/:number` | `CardSearchPage`, `CardPage` | Scryfall-style card search (grid or list, prices); one printing with legality, every printing with its price, duels.ink meta stats, rulings |
| `/extension` | `ExtensionPage` | Download and install the InkbornForge Chrome extension (Game Scraper capture, review flags, inkDecks pull) |
| `/coconut-deck-builder` | `CoconutDeckBuilderPage` | [Format Coconut] singleton deck builder |
| `/limited-guide` | `LimitedGuidePage` | Static limited-format reference |
| `/rules`, `/rules/:doc`, `/rules/:doc/changes` | `RulesPage`, `RulesDocumentPage`, `RulesChangesPage` | Versioned official documents with diffs |
| `/rules/trainer` | `RulesTrainerPage` | Rules Trainer: a "which wording is current?" drill on the rules an update changed (`?doc=&v=`), with Leitner-box progress; its route sits above `/rules/:doc` |
| `/deck-insights` | `DrawOddsPage` (exports `DeckInsightsPage`) | Draw odds, mulligan/scry simulation, curves |
| `/game-scraper` | `GameScraperPage` | Live duels.ink game state via the Chrome extension |
| `/library` | `LibraryPage` | Saved games (`?tab=history`) and opponent directory (`?tab=players`) |
| `/scouting/game/:uuid` | `ScoutedGamePage` | One scraped game replay |
| `/players/:name` | `PlayerProfilePage` | Unified opponent profile (scouted games + imported gamelogs) |
| `/deck-comparison` | `DeckComparisonPage` | Diff two pasted decklists |
| `/decklist-inspector`, `/decklist-inspector/overlay` | `DecklistInspectorPage`, `DecklistOverlayPage` | Creator decklist view with a share image of the deck (4:5 and 16:9), and its OBS overlay (overlay unguarded by design) |
| `/stream-overlay`, `/view`, `/control`, `/notes` | `StreamOverlay*Page` | Tournament stream overlay: panel (gated), OBS view, tablet controller, caster notes (the last three unguarded) |
| `/settings` | `SettingsPage` | duels.ink tokens, the Play Hub account link (archive name search → `rph_links`), the Metafy card (`MetafyAccessSteps`, Connect / Disconnect, upgrade link), dark mode, the Scouting team card |
| `/scouting/join/:token` | `ScoutingJoinPage` | Join a scouting team from its invite link (sign-in needed, not supporter-gated) |
| `/match-history` | `MatchHistoryPage` | duels.ink ranked history with cascading filters and Sessions & Tilt |
| `/gamelog` | `GamelogViewerPage` | Bare single-gamelog inspector (`?id=`); nothing links here |
| `/analytics` | `AnalyticsPage` | Imported gamelogs: drilldown, card stats (WAR), matchup matrix |
| `/winrate-matrix` | `WinrateMatrixPage` | Public duels.ink matchup matrix and meta drift |
| `/meta-synthesis` | `MetaSynthesisPage` | Plain-English meta report by rank band |
| `/stock-decks`, `/forge-decks` | `StockDecksPage`, `ForgeDecksPage` | duels.ink average builds per archetype; the site's own lists from `content/forge-decks/` |
| `/practice-plan` | `PracticePlanPage` | Matchup practice allocation and tournament Monte Carlo |
| `/deck-doctor` | `DeckDoctorPage` | Your list vs the field's build, lift, WAR and matchups |
| `/review`, `/review/shared/:token` | `ReviewPage`, `ReviewSharedPage` | Review Queue: games flagged from the extension popup on a duels.ink `/game/` or `/replay/` tab, or pasted as duels.ink replay links, with their replay links and editable notes (supporter-gated); the coach's view from a share link, read-only but for a comment on each game (unguarded) |
| `/coaching-log`, `/coaching-log/shared/:token` | `CoachingLogPage`, `CoachingLogSharedPage` | Coaching Log: one entry per coaching session with formatted notes, key takeaways, a checklist of action items (open ones collect in one view), the Review Queue games gone through and a search box (supporter-gated); the coach's read-only view from its own share link (unguarded) |
| `/matchup-playbook` | `MatchupPlaybookPage` | Matchup Playbook: one sheet per opposing ink pair for a deck: field and own win rate, play/draw record, the opposing archetypes' signature cards, own best and worst cards by WAR with kept/sent records, and a game-plan note |
| `/deck-lab` | `DeckLabPage` | Deck Iteration Lab: each deck's versions from match history, and whether two versions really differ |
| `/puzzles` | `PuzzlesPage` | Play Puzzles: turns from the player's imported gamelogs where a clean kill (a challenge that banishes and survives) was open, the rebuilt board, and what they played (supporter-gated) |
| `/field-breakdown` | `FieldBreakdownPage` | A room's decklists (pasted or carde.io PDF) → ink pairs for the Stream Overlay |
| `/tournament-lookup` | `TournamentLookupPage` | Ravensburger live standings, ID analysis, pairing history, ink-pair metagame and matchup matrix |
| `/worlds` | `WorldsHubPage` | Worlds 2026: standings, every player's three decklists, meta, matchups and conversion by format |
| `/dlc` | `DlcHubPage` | The current DLC's major events (`CURRENT_DLC` in `dlcHub.js`): registrations then live standings with the top cut, pairings, bracket, ink meta, top cards and decklists once Play Hub publishes the lists, Best Of, teams; home page banner until a week after its last day |
| `/results`, `/results/events/:id`, `/results/players/:id` | `Results*Page` | Public Tournament History archive |
| `/results/qualifications` | `ResultsQualificationsPage` | Who has earned an invite to Worlds or a region's championship this season, derived from the archive: `api/_lib/qualifications.ts` classifies each imported event and applies its region's rule |
| `/results/disqualifications` | `ResultsDisqualificationsPage` | Every disqualification marked in the archive: player, event and date. Off, with every other disqualification display, while `SHOW_DISQUALIFICATIONS` in `tournamentHistoryApi.js` is false; admins still mark them on a results event page |
| `/results/ratings` | `ResultsRatingsPage` | Glicko player ratings over the archive, top 100 established players, and a name search over every rated player |
| `/teams`, `/teams/:slug`, `/teams/:slug/manage` | `TeamsPage`, `TeamPage`, `TeamManagePage` | Team Tracker: directory, a team's roster and archive results and the live majors its players are in, and the roster editor (admin or the team's manager) |
| `/lore-tracker` | `LoreTrackerPage` | Mobile lore counter |
| `/store-lookup` | `StoreLookupPage` | RPH store details and store-tier status |
| `/set-championships` | `SetChampionshipsPage` | Upcoming Set Championships from Play Hub, worldwide (Local Qualifiers, regular ones or both), by country, region or distance from a postal code, as a list or a map |
| `/admin`, `/admin/tournament-import`, `/admin/teams` | `AdminPage`, `AdminTournamentImportPage`, `AdminTeamsPage` | Supporter grants; archive import; teams and their managers |

Supporter-gated routes are the `SUPPORTER_PATHS` set in `src/lib/access.js` (`SupporterRoute` wraps them; `HomePage` badges them). `/admin` enforces admin itself. Legacy redirects live at the bottom of `App.jsx`. All routes render inside one `ErrorBoundary` keyed on the pathname; `Nav` sits outside it. Usage analytics depends on order: `<Analytics>` stays the first child of `BrowserRouter` (ready before page mount effects), and `prerender.js` strips its script tag from prerendered HTML (else it would send raw URLs before `scrubEvent` is registered).

### Components (`src/components/`)

`Nav` (ink-black bar, one dropdown per catalog section, Blog and Extension links, ⌘K `ToolSearch`; hidden on `/lore-tracker`, the decklist overlay and every `/stream-overlay/*` route, as is `Footer`) · `ui/` building blocks (`Button`, `Card`, `PageHeader`, `Input`/`Textarea`/`Select`, `Tabs`, `Badge`) · `ErrorBoundary` · `SupporterRoute` (the gate: tool name, description, a preview screenshot and a Metafy call to action) + `MetafyAccessSteps` · `GameView` + `HandPredictor` (scraped-game display) · `SearchBar` + `ProxyCard` (proxy generator) · `ShareCardModal` (canvas share images) · `ReviewFlagList` (Review Queue rows, owner and coach views; also a coaching session's games) · `ShareWithCoach` (the share-link card of the Review Queue and the Coaching Log) · `coachingLog/*` (`SessionList`, `SessionView`, `SessionForm`, `NoteEditor`, `NoteText`, `ListEditor`, `GamePicker`, `OpenActionItems`) · `PlayerMatchHistory`, `CutOutlook` (with `CutForecast`, the room-wide cut line forecast above the tabs of Tournament Lookup and both hubs), `EliminationBracket`, `MatchesTab`, `PlayerTags` (favorite star, team mark, `DqBadge`, and `QualBadges`: Worlds years and championship invites beside a player), `TrackedActivity`, `ScoutInks` (a scouted player's inks and their picker) (Tournament Lookup; the bracket and `MatchesTab` also on the Worlds Hub) · `ScoutingTeamCard` (Settings) · `TeamLogo`, `LiveMajorsList` (Team Tracker) · `MyStanding` (Tournament Lookup, DLC Hub and Worlds Hub: the linked Play Hub player's standing and cut outlook above the tabs) · `TeamsTab` (Worlds and DLC hubs: Team Tracker teams in an event) · `SetChampMap` (Set Championships map view: Leaflet on OpenStreetMap tiles, lazy-loaded) · `ChampionBanner`, `ProjectedBracket` (Worlds and DLC hubs) · `StreamPairingPicker` (Stream Overlay) · `SessionInsights` (Match History) · `analytics/TurningPoints` (Analytics) · `InkIcons`, `InkToggles` (the ink filter on the Worlds and DLC hubs), `DeckTabs` (their Top Cards and Decklists tabs and a player's deck view), `ToolIcon`, `StatCard`, `MetaTrendChart`, `DeckListCard`, `DecklistCardBar` (bars link to card pages in deck lists), `CardLink`, `CardMetaSection`, `PostByline`, `PlayerProfileDetail`, `ResultsArchive` · `deckDoctor/*`, `deckVersions/*` (`DeckVersionTimeline`, `DeckVersionCompare`) and `analytics/*` sub-views.

### Hooks (`src/hooks/`)

`useAuth` (session, ensures a `profiles` row) · `useToolUsed` (sends the `tool_used` usage event once per mount, after sign-in state loads) · `useSupporter` (`isSupporter` is true for `supporter` and `admin`) · `useCards` (card data and sets from `/api/cards`, IndexedDB-cached) · `useCardPrices` (duels.ink's TCGplayer price snapshot, once per page load) · `useTournamentLiveUpdates` (RPH Pusher) · `usePairingBadges` · `useTransparentBackground` (OBS views) · `useTheme` · `useLiveMajors` (in-progress and upcoming majors) · `useRphLink` (the Play Hub player linked in Settings) · `useQualifications` (championship and Worlds invites, one public read per page load).

### Shared libraries (`src/lib/`)

| Area | Files |
|---|---|
| Auth, access, theme | `supabaseClient.js`, `access.js` (`SUPPORTER_PATHS`; `METAFY_URL`/`METAFY_JOIN_URL`/`METAFY_PRICE`, the one home of the Metafy link and The Forge tier's price), `theme.js`, `usage.js` (`scrubEvent`, `trackUsage`; the only caller of `@vercel/analytics`' `track()`; event data is fixed strings only) |
| Storage | `db.js` (IndexedDB `lorcana_pro_tools`), `cardsCache.js`, `scoutedGames.js`, `coconutDecks.js`, `gamelogHistory.js` (IndexedDB `lorcana_gamelogs`); see the `indexeddb-schema-map` skill before adding a store |
| Cards and inks | `inkColors.js` (`resolveInkName`, `resolveColors`, `matchupKey`), `cardAnalysis.js` (`buildCardIndex`), `parseDeckList.js`, `decklistShared.js` (`matchDeckList`, `inkFill`, deck URL params), `decklistDelta.js` (`computeDelta`, card adds/removes between two lists), `cardIdResolver.js` (duels.ink card id → card/name; promos are `setCode-promoGrouping-number`), `cardSearch.js` (card-pool filters for the MCP server's `search_cards`/`get_cards`), `replayLogs.js` (rebuilds the gamelog shape from a duels.ink replay file before `parseGamelog`), `cardQuery.js` (Scryfall-style query parser and `runQuery`), `cardLegality.js` (Core/Infinity/Coconut status), `cardPrintings.js` (`cardPath`, printing groups, `cardLinkIndex`), `cardPrices.js` (TCGplayer prices from duels.ink's snapshot), `cardMetaStats.js` (a card's archetypes and lift from the meta feed) |
| duels.ink | `duelsApi.js` (tokens, match history, gamelogs, stats), `parseGamelog.js`, `gameStats.js`, `analyticsAggregation.js`, `cardImpact.js` (WAR), `turningPoints.js` (decisive round, comebacks), `buildWinrateMatrix.js`, `metagameAnalysis.js`, `sessionStats.js`, `opponentDirectory.js`, `playerProfiles.js`, `leakDetection.js`, `handInference.js`, `gameSnapshot.js`, `gameExport.js`/`gameImport.js`, `exportGameIds.js`, `decisionRows.js` (mulligan and ink training rows from a raw gamelog, with the reconstructed hand checked against full-hand prompts and each card tagged from its rules text; `scripts/decision-rows.mjs` runs it over `logs/`, `scripts/train-decision-models.py` trains baseline models on its rows and flags the choices they rank low, `scripts/outcome-test.py` tests whether those choices predict winning; both load through `scripts/decision_data.py`; `scripts/win-probability.py` fits win chance to the rebuilt board turn by turn, `scripts/decision-value.py` values every quest/challenge/end-turn option by it, `scripts/clean-kills.py` tests whether leaving a clean kill costs games), `boardState.js` (both players' boards rebuilt from a raw gamelog and checked against every logged quest and challenge; legal quest/challenge/end-turn options and choice rows for the turns where it fully agrees), `puzzles.js` (Play Puzzles: clean-kill turns of one player from `boardState.js` rows, with the board at the turn's first choice; `docs/analysis/best-play-puzzles.md` has the evidence and why it is the only puzzle type) |
| Meta stats | `metaSynthesis.js`, `metaDrift.js`, `rankTiers.js`, `archetypeStats.js`, `deckDoctor.js`, `stockDecks.js`, `forgeDecks.js`, `reviewFlags.js` (Review Queue: flags to match history rows and replay links; `reviewFlagsStore.js` is its Supabase I/O), `coachingLog.js` (Coaching Log: form to row, search, open action items, the copy of a review flag kept on a session; `coachingLogStore.js` is its Supabase I/O), `noteMarkup.js` (the log's notes: `**bold**`, `*italic*`, links and `- ` bullets parsed to a tree that `NoteText` renders as elements, never HTML, plus the editor toolbar's text edits), `deckVersions.js` (Deck Iteration Lab versions, compared by card name; `docs/FEATURE_PROPOSALS.md` §3), `matchupPlaybook.js` (Matchup Playbook: joins `deckDoctor.js`, `metaSynthesis.js`, `practiceSim.js`, `cardImpact.js` and `analyticsAggregation.js` into one sheet per opposing ink pair), `practiceSim.js`, `drawOddsMath.js`, `monteCarloSim.js` |
| Tournaments | `tournamentApi.js`, `tournamentFavorites.js` (Tournament Lookup stars: Supabase signed in, localStorage signed out), `tournamentInks.js` (ink pairs from match deck descriptors: Metagame and Matchups tabs), `scoutedInks.js` (ink scouting: one scouted pair per player, stamped onto matches where Play Hub shows none; `scoutedInksStore.js` is its Supabase I/O, scouting team calls included), `worldsHub.js` (Worlds 2026 events, formats and decklist helpers), `dlcHub.js` (`CURRENT_DLC`, the /dlc hub's events and days), `tournamentLive.js`, `tournamentHistoryApi.js`, `resultsArchive.js`, `teams.js` (Team Tracker roster helpers), `cutOutlook.js` (Cut Outlook: a simulation of the Swiss rounds left, giving a player's chance of each line now and for a win, draw or loss, and the final record each line takes; `cutForecast()` is the same simulation for the whole room: the share of each final points total inside each line, and in the last round the ID check: how many intentional draws each line holds and where it lands if they all draw), `bracket.js` (round labels, `finalResult()`, `withTopCut()` final standings), `storeTiers.js`, `trackedStores.js`, `setChampionships.js` (the Set Championships page's country, region and distance filter; its rows come from `api/_lib/setChamps.ts`, which reads the season's event templates from Play Hub's quick filters and holds `LQ_TEMPLATE`, the Local Qualifier one, updated by hand each season), `fieldBreakdown.js`, `cardeExport.js` (carde.io decklists JSON/CSV; `roomFromFile()` is the one entry for an uploaded export), `cardePdf.js` (carde.io's decklists PDF: each deck's player and list) |
| Stream Overlay | `streamOverlay.js` (pure, tested), `streamTables.js` (Supabase) |
| Content | `siteSections.js` (the catalog; new tools need an `icon` in `toolIcons.js`, a test enforces it), `blog.js`, `blogPost.js`, `blogMeta.js`, `frontmatter.js`, `metaDigest.js` (the weekly meta digest post), `rules/` (`rules/trainer.js`: the Rules Trainer's cards from a version diff, seeded shuffle and Leitner rounds) |
| Coconut | `coconutCards.js`, `coconutFormat.js`, `coconutDecklistText.js` |
| Share images (canvas) | `shareBrand.js` (the shared InkbornForge look and the two formats: 4:5 social, 16:9 video with a webcam corner), `tournamentShareImage.js`, `metaSynthesisShareImage.js`, `coconutShareImage.js`, `decklistShareImage.js` (the Decklist Inspector's deck as card art, built from the Coconut image's drawing helpers), `tournamentLookupShareImage.js` (Tournament Lookup's Metagame, Matchups, Best Of and Teams as PNGs) |

### Design system

Paper surfaces, an ink-black nav bar, condensed caps display type, one forge-gold accent, defined as tokens in `src/index.css`'s `@theme` block. `font-sans` is Source Sans 3, `font-display` is Oswald (every `<h1>` gets it via a base rule; use `font-display uppercase tracking-wide` for matching headings). Brand colors: `paper`, `ink`/`on-ink`, `forge`/`on-forge`/`forge-ink`/`forge-soft`; the gray scale is a warm paper neutral and `white` is the card surface. Radii are squared off (`rounded`, `rounded-lg` are 2–4px). Use the `ui/` building blocks rather than hand-rolled class strings; `forge` is for the one primary action or current selection, ink and gray for the rest; blue is off-brand; win/loss and similar status colors stay semantic.

### Dark mode

**No `dark:` variants anywhere, and none in new code.** `src/index.css` remaps Tailwind's color variables under `html.dark`, so every palette utility themes itself: grays 50–300 become dark surfaces and borders, 400–950 light text, accent families mirror so tinted panels darken while their text lightens. Stay on the palette and it works. `bg-black` is not remapped (it is the modal scrim) so use `bg-gray-900` for a solid dark fill. Inline hex and canvas colors do not participate (`ProxyCard.jsx` is inline-styled on purpose: a proxy prints white). The remap is `@media screen` only, so print stays light. The preference (`light`/`dark`/`system`, localStorage `lorcana_theme`) is read by `theme.js`, applied by `context/ThemeProvider.jsx`, written only by `SettingsPage`; an inline script in `index.html` applies the class before first paint and duplicates the storage key, so change both together.

### Access control

`profiles.supporter_tier` (`supporter` | `admin`) with `supporter_source` (`manual` from `AdminPage`, `metafy` from the Metafy integration, which never overwrites a manual grant). RLS lets users read their own row; only admins (`is_admin()`) update tiers. Gating is client-side UX only: the `/api/*` proxies do not check supporter status. The gate (`SupporterRoute`) shows the tool's catalog entry, a screenshot from `public/previews/<tool path>.jpg` (a unit test in `access.test.js` requires one per `SUPPORTER_PATHS` entry; capture it against the local dev server as a supporter at 1440×900; a gated sub-route names its tool with `previewPath`) and the Metafy call to action with `MetafyAccessSteps`.

### API routes

Vercel functions in `api/*.ts`, flat files only (a nested route once deployed green and silently served the SPA shell). The project is on Vercel Pro: no cap on functions per deployment (Hobby's was 12, which is why the dispatchers exist). An endpoint for an upstream that already has a dispatcher joins it (`duels.ts`, `tournament-history.ts`, `metafy.ts` on `?endpoint=`, `tournament.ts` on `?type=`); a new upstream or concern gets its own flat file. The `vercel-proxy-pattern` skill has the shape. Routes: `duels` (every duels.ink call), `tournament` (Ravensburger), `tournament-history` (the archive, Supabase), `duels-tokens` (encrypted token store), `card-image` (allow-listed image proxy), `postal` (GeoNames postal code lookup for Set Championships), `metafy`, `discord-interactions`, `discord-tournament-tick`, `subscribe-substack`. `/api/cards` is a rewrite to LorcanaJSON, not a function. Details, secrets and the integrations: `docs/agents/api-routes.md`.

`mcp-server/` is a separate local stdio MCP server (own `package.json`, `DUELS_TOKEN` env var) exposing a user's duels.ink games and LorcanaJSON card search (`src/lib/cardSearch.js`) to MCP clients; it imports `src/lib/parseGamelog.js`, so a change to the parser's output shape changes its `get_game` tool. See `mcp-server/README.md`.

Scheduled GitHub Actions: `tournament-tracker-tick.yml` and `metafy-reconcile-tick.yml` call their ticks every 30 minutes; `meta-digest.yml` runs `scripts/meta-digest.mjs` every Monday and commits a draft meta digest post to `main` (`docs/agents/content.md`).

### Storage

| Where | What |
|---|---|
| IndexedDB `lorcana_pro_tools` | `games` (scraped snapshots), `cards` (LorcanaJSON cache), `coconutDecks` |
| IndexedDB `lorcana_gamelogs` | `gamelogs` (parsed imports) |
| localStorage | `lorcana_theme`, `lorcana_deck_names`, `lorcana_stream_table`, `lorcana_stream_room` (the Stream Overlay panel's uploaded decklists PDF, for Pick pairing), `lorcana_field_breakdown`, `lorcana_lore_tracker`, `lorcana_rules_trainer` (the Rules Trainer's progress per document update), `lorcana_set_championships` (the Set Championships page's last filters), `lorcana_coaching_draft` (the Coaching Log's unsaved form), `lorcana_matchup_playbook` (the Matchup Playbook's chosen deck), per-page form state |
| `chrome.storage.local` | `lorcana_active_games` (extension, 2-hour TTL), `lorcana_review_queue` (review flags until `/review` saves them) |
| Supabase | `auth`, `profiles`, `duels_api_tokens` (encrypted), `metafy_links`, `discord_favorite_players`, `stream_tables` (owner RLS + public read function), `stream_events` (Stream Overlay event log, written only through `log_stream_event()`), `tournament_history_events`/`_standings`/`_matches`/`_ratings` (service-role only; `_ratings` rebuilt nightly from the matches), `teams`/`team_members` (service-role only; the Team Tracker), `tournament_favorites` (Tournament Lookup stars, owner RLS; signed-out stars stay in localStorage), `scouted_inks` (ink scouting, owner RLS plus read by scouting teammates), `scouting_teams`/`scouting_team_members` (RLS with no policies; reached only through the scouting functions of migration 046), `rph_links` (the Play Hub player a user linked in Settings, owner RLS), `review_flags` (Review Queue, owner RLS), `review_shares` (its coach link tokens, owner RLS; read through `get_shared_review()`, the coach's comment written through `set_shared_review_comment()`), `coaching_sessions` (Coaching Log, owner RLS), `coaching_log_shares` (its coach link tokens, owner RLS; read through `get_shared_coaching_log()`), `matchup_playbook_notes` (the Matchup Playbook's game-plan notes, one per deck and opposing ink pair, owner RLS) |

### Ink icons

`public/ink/{amber,amethyst,emerald,ruby,sapphire,steel}.png` (1800px, one shared frame; amethyst's source art is 1200px with a larger frame and is fitted to the others'), rendered through `components/InkIcons.jsx` or a direct `<img>`; normalize raw color strings with `resolveColors()` first. `public/ink/pairs/<ink>-<ink>.png` holds the 15 two-ink pairs as one half-and-half icon each (the first ink's left half, the second's right; inks in `resolveColors()` order, so `resolveColors(inks).join('-')` is the file name; 256px, cut from the six icons). `InkIcons` draws one when given `pair` and exactly two inks, as the ink-pair tabs (`InkPairStats`, the Worlds Hub's), Stock Decks, Field Breakdown, Deck Doctor's matchups and Meta Synthesis do; share images through `shareBrand.js` `drawInkPair`.
