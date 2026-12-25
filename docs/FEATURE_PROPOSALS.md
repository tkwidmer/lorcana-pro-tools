# Feature Proposals: Helping Players Improve

Five new features for Lorcana Pro Tools, aimed at players trying to get better at the game. Each one was checked against the current code first so it doesn't duplicate a shipped tool, and each builds on data and libraries the app already has.

## Where the platform stands

InkbornForge already covers a lot of ground (see [TOOLS.md](TOOLS.md)):
- **Deck maths**: Deck Insights
- **Personal outcomes**: Match History, Analytics, Card Impact (WAR), and the Kept/Sent mulligan win rates
- **Meta**: Winrate Matrix, Meta Synthesis
- **Event prep**: Practice Plan's Bayesian matchup estimates, tournament Monte Carlo, and rep allocation
- **Live events**: Tournament Lookup
- **Scouting**: Game Scraper, Scouting Library

Shipped since this was written: proposal 4 (Session & Tilt Insights, now the Sessions & Tilt card in Match History), Deck Doctor (`/deck-doctor`, a different cut at proposal 3's question: your list against the field's build rather than version A against version B), Field Breakdown, the public Tournament Results pages, Stock Deck Lists, The Forge Decklists and the Stream Overlay. Since then: proposal 1 shipped as the Matchup Playbook (`/matchup-playbook`); proposal 3 shipped as the Deck Iteration Lab (`/deck-lab`), without the version views in Match History and Analytics (its build steps 4 and 5); proposal 5's *What changed* drill shipped as the Rules Trainer (`/rules/trainer`), with the hand-written interaction flashcards still open. Proposal 2 was not built as written. The Review Queue (`/review`) and the Coaching Log (`/coaching-log`) cover its purpose one level up: a note on each flagged game, a coach's comment, and per-session notes, takeaways and action items, stored in Supabase so a coach link can read them. What it proposed and nothing does yet: notes on a single turn, a fixed tag vocabulary, and the Patterns summary that counts tags over time. Play Puzzles (`/puzzles`), listed below under "Considered and not proposed", also shipped.

What's missing is the **deliberate practice loop** that stronger players rely on:

1. **Reflect** on specific decisions, not just results.
2. **Turn reflection into a plan** they carry into the next game.
3. **Measure whether changes worked** without being fooled by small samples.
4. **Manage the mental game.**
5. **Know the rules cold.**

The proposals below each cover one of those gaps.

| # | Feature | Gap it closes | Effort | Tier |
|---|---|---|---|---|
| 1 | Matchup Playbook | Turn data into a game plan | M | Supporter · **Shipped** |
| 2 | Game Review Journal | Reflect on decisions | M | Supporter · **Not built**; Review Queue and Coaching Log cover per-game and per-session notes |
| 3 | Deck Iteration Lab | Measure changes honestly | M | Supporter · ***/deck-lab* shipped**; Match History and Analytics version views open |
| 4 | Session & Tilt Insights | Mental game | S | Supporter · **Shipped** |
| 5 | Rules Trainer | Rules knowledge | M | Free · ***What changed* shipped** |

---

## 1. Matchup Playbook

> **Shipped** as `/matchup-playbook` (`MatchupPlaybookPage`, `src/lib/matchupPlaybook.js`). Differences from the proposal below: game plans are kept in Supabase (`matchup_playbook_notes`, owner RLS) rather than a new IndexedDB store, so they follow the account; the personal record comes from match history, as on Deck Doctor, and only the card section needs imported gamelogs; there is no separate Round view (the sheets stack to one column on a phone), and Print is the browser's.

**Player problem.** The app already knows a lot about each of a player's matchups, but it's spread across four pages:
- the public win rate (Winrate Matrix),
- the player's own win rate and play/draw split (Practice Plan),
- the opponent's key cards (Meta Synthesis signature cards),
- which cards over- or under-perform and which to keep or ship (Analytics Card Impact filtered by opponent colors).

Nobody opens four tabs between rounds. Players need one short sheet per matchup that they can read in the two minutes before a match.

**What the user sees.** Pick your deck, and you get one card per common opposing archetype. Each card shows:
- **Numbers**: public win rate, your shrunk win rate with its 95% range, and your play vs. draw record.
- **Their threats**: the opponent archetype's top signature cards.
- **Your key cards**: your best and worst cards by WAR in this matchup, with Kept % / Sent %, which works as a mulligan guide.
- **Your game plan**: a free-text box ("race, don't fight Amber early; hold removal for X") that you write once and refine after games.

It has a phone-friendly *Round view* and a print option, like the Lore Tracker.

**How it works.**
- A new page, `/playbook`, that reads existing data only.
- Public win rates and archetype matchups: `fetchStats`, plus `archetypeMatchupSummary()` and `topSignatureCards()` from `src/lib/metaSynthesis.js`.
- Personal estimate: `shrinkWR()` and `wilsonInterval()` from `src/lib/practiceSim.js`, on games filtered by opponent colors, the same way Practice Plan does it.
- Card and mulligan guidance: `computeCardImpact()` (`src/lib/cardImpact.js`) and `aggregateMulliganWinRates()` (`src/lib/analyticsAggregation.js`) on the games for one deck against one set of opponent colors.

**New storage.** Game-plan notes go in a new `playbookNotes` store in the `lorcana_pro_tools` IndexedDB, keyed by `deckKey|oppColorKey`. That needs a version bump; follow the `indexeddb-schema-map` skill.

**Risks / open questions.**
- Archetype (duels.ink clusters) and colors (your gamelogs) are different keys. The sheet should key on **colors** and list the archetypes within each.
- Sample sizes in a single matchup are small, so every personal number needs the shrinkage and interval treatment, and low-sample cells should be shown faded, as Card Impact already does.

---

## 2. Game Review Journal

> **Not built as proposed.** Two later tools took over most of its purpose: the Review Queue (`/review`, `src/lib/reviewFlags.js`) keeps a note and a coach's comment on each flagged game, and the Coaching Log (`/coaching-log`, `src/lib/coachingLog.js`) keeps notes, takeaways and action items per coaching session. Both store in Supabase, not IndexedDB, because their coach links need a server. Still open from the proposal below: a note on one turn of a game, the fixed tags, the Journal list filtered by tag, and the Patterns summary. There is no `reviewNotes` store. The per-turn log it would hook into is now `TurnByTurnLog` in `src/components/gamelog/GameEventLogs.jsx`, drawn by `GamelogDetail.jsx`.

**Player problem.** Improving means reviewing *decisions*, not just results. Analytics can already find mechanical leaks automatically (`leakDetection.js`), but it can't see a bad attack, a missed lethal, or the wrong card inked. Players who keep a mistake log improve faster, and right now they have nowhere to keep one.

**What the user sees.**
- In Analytics' **Game Detail** and in a scouted game's action log, each turn gets an *Add note* button. You pick a tag (Misplay, Sequencing, Ink choice, Mulligan, Missed lethal, Misread opponent, Good play) and optionally write a sentence.
- A **Journal** tab lists every note, filterable by tag, deck, and matchup.
- A **Patterns** summary shows things like "Your most common tag in the last 30 days is *Ink choice*, mostly vs Amethyst/Steel", with a trend line per tag.
- The auto-detected leaks from `summarizeLeaks()` appear next to your manual tags, so there's one list of what to fix. Practice Plan's *Skills to drill* reads from the combined list.

**How it works.**
- Notes are `{ gameId, source: 'gamelog' | 'scouted', turn, tag, text, createdAt }`.
- They hook into `src/components/analytics/GamelogDetail.jsx` (which already renders per-turn draws and plays) and `src/components/GameView.jsx`'s action log.
- The journal view reuses the date/deck/opponent-colors filters from `AnalyticsPage`.

**New storage.** A `reviewNotes` store in the `lorcana_gamelogs` IndexedDB, next to the games it annotates. Notes stay in the browser, consistent with the "your game data stays local" design. The existing `gameExport.js` export can include them so a coach can see a student's journal.

**Risks / open questions.**
- Tag vocabulary: should the tags be fixed so they can be counted over time, or user-defined? Recommend a fixed set plus free text.
- A coach-sharing flow (a coach comments on a student's notes) would need server storage. Leave that out of v1.

---

## 3. Deck Iteration Lab

> **Shipped** as `/deck-lab` (`DeckLabPage`, `src/lib/deckVersions.js`, `src/components/deckVersions/`): build steps 1 to 3 below. Steps 4 and 5, the version timeline and filter in Match History and the version filter in Analytics, are still open; `DeckVersionTimeline` and `DeckVersionCompare` are used only by `DeckLabPage`. "What exists today" describes the app before the page shipped; since then Match History's deck grouping moved to `deckKey()` and `buildDeckStats()` in `src/lib/matchHistory.js`, and its "updated" badge to `src/components/matchHistory/DeckStats.jsx`.

**Player problem.** Players change 2–3 cards, play 12 games, see 8–4, and decide the change worked. At that sample size the result is mostly noise. Analytics has per-card WAR, but nothing answers the question players actually ask: *"Is version B of my deck better than version A?"*

### What exists today

The app does **not** track deck versions:
- **Match History** groups games by `your_deck_id`, falling back to `deckFingerprint(your_decklist)` (`src/pages/MatchHistoryPage.jsx`, `getDeckKey`/`deckStats`). Its only version awareness is an "updated" badge from `isDeckModified()` (`src/lib/deckFingerprint.js`), which compares the newest game's list with the deck's current list on duels.ink. Every edit's games are pooled into one record.
- **Analytics** filters by deck the same way (`src/pages/AnalyticsPage.jsx`, `filteredGames`). It fetches the undocumented `personal-stats` `deckVersions` (`cardIds` + `timeframes`), but only so Card Impact (`findDeckVersion()` in `src/lib/cardImpact.js`) can tell whether a card was in the 60 for a given game.

The raw data to do better already exists. In the official duels.ink docs (`GET /api/me/match-history`), every game row carries `your_deck_id` and `your_decklist` (`{cardId, count}[]`). Imported gamelogs carry `deck_id`, `yourDecklist` and `playedAt` (`src/lib/parseGamelog.js`). Versions can be worked out in the browser, with no new API route, so the Vercel function budget is untouched.

### Step 0: data check (done)

The docs call `your_decklist` "your aggregated decklist". That doesn't prove it's the list **as played in that game**; it could be the deck's current list stamped onto every row. So before building, a read-only console check ran against a real account (1,843 games, 196 decks).

**Result 1: `your_decklist` is the list as played.** Every edited deck showed several distinct lists, each in its own date range, in order and not overlapping. The boundaries matched duels.ink's `personal-stats` `deckVersions` to the game.

**Result 2: a version must compare cards by name, not id.** duels.ink gives every printing its own id: a reprint (`9-6` and `9-206` are both Aurora - Holding Court) or a promo (`1-C1-2` is Let It Go). `personal-stats` merged some back-to-back lists into one version. In all three decks checked, every merge was a printing-only swap, and every boundary it kept had real card changes:

| Deck | Lists by card id (games) | `personal-stats` versions (games) |
|---|---|---|
| Amber/Amethyst | 7 · 1 · 6 · **4 · 66 · 9** | 7 · 1 · 6 · **79** |
| Amethyst/Sapphire | 9 · **2 · 5** · 4 · **23 · 44** | 9 · **7** · 4 · **67** |
| Amber/Steel | 19 · 32 · 12 · **1 · 14** | 19 · 32 · 12 · **15** |

Keyed by name, the lists produce the same versions as duels.ink, straight from match history. `personal-stats` isn't needed at all.

**Found along the way:**
- `buildCardIdToName()` keyed promos as `setCode-number`, so promo ids (`setCode-promoGrouping-number`) never resolved anywhere in the app. Fixed in the first build PR.
- `personal-stats` `cardIds` holds one entry per copy, and a version can have several timeframes (going back to an old list reuses its version).
- 393 early games (Feb–Apr) have no `your_deck_id`. They're mostly 40, 24 and 12-card lists from other formats, and go in Unassigned.

### What the user sees

**Definitions:**
- A **version** is one distinct card-and-count list played under one deck (keyed by `your_deck_id`), with cards compared by name so a reprint or promo swap isn't a new version.
- Versions are ordered by the first game played and labelled **v1…vN**.
- Switching back to an earlier list counts as the same version, and that version shows every date span it was played.
- Games with no deck id or no recorded list go into a visible **Unassigned** bucket rather than being dropped.

**Version timeline:** one row per version, showing:
- the label and date spans,
- W–L and win rate with a 95% range (low-sample rows shown faded, as Card Impact already does),
- the changes from the previous version (*+2 Card X / −2 Card Y*).

**Compare:** pick any two versions to see:
- the win-rate difference with a 95% range,
- a plain verdict, for example:
  - *"Not enough games yet: about 350 more per version needed to detect a 10-point difference."*
  - *"No clear difference: the gap is within the noise."*
  - *"v3 is ahead with reasonable confidence."*
- a side-by-side win rate by opponent colors, so a version that happened to face an easier meta is easy to spot.

It appears in three places, as requested:
1. **Standalone page `/deck-lab`** (Supporter). A deck picker, then the timeline, the comparison, and each version's full list. `?deck=<key>` deep-links straight to a deck.
2. **Match History.** The expanded deck panel gets a compact timeline and an *Open in Deck Lab* link. A **version filter** after the deck filter narrows the games table to one version.
3. **Analytics.** A **version picker** next to the deck filter, so every existing view (Card Impact, mulligan tables, matchups, trends) can be read for a single version.

### How it works

**Shared logic: `src/lib/deckVersions.js`** (pure functions, unit-tested in `src/lib/__tests__/deckVersions.test.js`)
- **Adapters.** One per data source, both producing `{ id, deckKey, decklist, playedAt, won, oppColors }`:
  - `fromMatchHistoryRow(row)` uses `your_deck_id`, `your_decklist`, `started_at`, `result` and `opp_deck_colors`.
  - `fromEnrichedGame(game)` is for Analytics, added with the Analytics step.
- **`buildDeckVersions(games, cardIdToName)`** groups by `deckKey`, then by the list's name-keyed card counts. Each version gets its record, a `wilsonInterval()` (reused from `src/lib/practiceSim.js`), its date spans, and the card changes from the previous version.
- **`compareVersions(a, b)`** returns:
  - the win-rate difference with a 95% interval (Newcombe's method, built from two `wilsonInterval()`s),
  - a verdict: `not-enough-games` / `no-clear-difference` / `a-ahead` / `b-ahead`,
  - `gamesNeeded`: games per version needed to detect a 10-point difference, from the two-proportion sample-size formula at 80% power (393 at a 50% win rate). A 5-point difference would need about 1,570 games per version, more than any one list gets played,
  - both versions' win rates by opponent colors.
- **Card changes.** Move `computeDelta()` out of `src/pages/DeckComparisonPage.jsx` into `src/lib/decklistDelta.js`. The Deck Comparison page and deck versions then share one diff implementation. Card names come from `buildCardIdToName()` (`src/lib/cardIdResolver.js`).

**Shared UI: `src/components/deckVersions/`**
- `DeckVersionTimeline` and `DeckVersionCompare`, used by all three surfaces.

**Page wiring**
- **`/deck-lab`**: new `src/pages/DeckLabPage.jsx`.
  - Add it to `SUPPORTER_PATHS` (`src/lib/access.js`), the Coaching Tools section of `src/lib/siteSections.js`, and `App.jsx`.
  - It loads the full match history by following `fetchMatchHistory` cursors until `next_cursor` is null. Pages are 250 games each (the documented maximum, the same one Match History uses), within duels.ink's limit of 20 requests a minute, and the page shows progress while loading.
  - Deck names come from the existing `lorcana_deck_names` localStorage key and `fetchDecks()`.
- **Match History**: add a `filterVersion` step after the `filterDeck` step in `filteredGames`, and put the compact timeline in the expanded deck panel.
- **Analytics**: add a `filterVersion` step after `filteredGames`. Card Impact keeps using `personal-stats` versions as it does today; switching it over is out of scope.

**New storage.** None. Versions are derived from data each page already loads.

### Build order

Each step can ship as its own PR:
1. Step 0 evidence check. **Done.**
2. `deckVersions.js`, `decklistDelta.js`, and their tests. **Done.**
3. The `/deck-lab` page, with `DeckVersionTimeline` and `DeckVersionCompare`. **Done.**
4. The Match History timeline and version filter.
5. The Analytics version filter.

### Risks / open questions

- **Per-game list reliability.** Settled by step 0: the lists are per game.
- **Card data lag.** A card id missing from LorcanaJSON (a brand-new set) makes `buildDeckVersions()` throw rather than guess a name.
- **Tiny versions.** A one-game test list makes a noisy row. Show it, faded, rather than hiding it, so the history stays complete.
- **Long histories.** A heavy player's full history takes several paged requests. Show progress, and reuse what's already loaded when coming from Match History.
- **Mixed formats.** Core and Infinity games of the same list count as one version. The existing queue filter can split them.
- **Keep the maths honest and simple.** Use intervals and sample-size estimates, not p-values, and state plainly when the data can't tell the versions apart yet.

---

## 4. Session & Tilt Insights

> **Shipped** as the *Sessions & Tilt* section of Match History (`src/lib/sessionStats.js`, `src/components/SessionInsights.jsx`).

**Player problem.** Many ladder players lose MMR not because of their deck but because of *when* and *how long* they play: late-night sessions, the fifth game after two losses, or queueing again straight after a painful game. Match History has every game's timestamp and result, but nothing turns that into advice about the mental game.

**What the user sees.** A new *Sessions* tab in Match History:
- **Games are grouped into sessions**: a new session starts after a gap of more than 30 minutes.
- **Win rate by game number within a session**: game 1, 2, 3… A drop-off at game 6+ shows fatigue.
- **Win rate after N consecutive losses vs. after a win.** This measures tilt directly.
- **Win rate and MMR change by time of day and day of week.**
- **Suggested stop-loss**, for example: *"After 2 straight losses your next-game win rate drops from 54% to 41% (n=63). Consider a break after 2 losses."* It only appears when the interval says the drop is real.

**How it works.**
- Pure functions in a new `src/lib/sessionStats.js`, with unit tests, over the match objects Match History already loads (`started_at`, `result`, `mmr_delta`, `queue_name`).
- It respects the page's existing cascading filters (`games → afterDate → afterQueue → …`).
- Uses `wilsonInterval()` to decide when a difference is worth showing.

**New storage.** None, apart from a localStorage preference for the session-gap threshold.

**Risks / open questions.**
- Times need to be in the player's local timezone.
- Confounders: players often queue into harder opponents as MMR rises during a good session. The page should say that plainly rather than over-claim.

---

## 5. Rules Trainer

> ***What changed* drill shipped** at `/rules/trainer` (`src/lib/rules/trainer.js`, `src/pages/RulesTrainerPage.jsx`): "which wording is current?" cards from each update's changed rules, with Leitner-box progress in localStorage. The interaction flashcards are still open.

**Player problem.** Rules mistakes cost games and create judge calls, and every rules update changes some interactions. The Rules browser already stores every version of the official documents and computes exactly what changed. Right now players can only *read* it; they can't *practise* it.

**What the user sees.** A `/rules/trainer` page with two modes:
- **What changed drill**: after a rules update, short cards built from the changed rules. It shows the old wording and the new wording side by side, then asks "Which is current?" or "What's different?". This helps players unlearn stale rules.
- **Interaction flashcards**: a curated set of question-and-answer cards on common tricky interactions (timing, triggered abilities, Shift, challenge and banish ordering). Each answer cites the rule number and links to `/rules/comprehensive-rules/<chapter>`.

Progress is saved with simple spaced repetition: cards you miss come back sooner.

**How it works.**
- *What changed* cards are generated automatically from `loadVersionDiff()` and `changesById`/`wordDiff` (`src/lib/rules/index.js`, `src/lib/rules/diff.js`). No hand-written content is needed.
- Interaction flashcards are static content in `src/lib/rules/trainer/`, each citing rule `id`s so a later rules version can flag a card as possibly stale when its cited rule changed.
- Free tier, in the same bucket as the Rules browser, which grows the free funnel.

**New storage.** Card scores in localStorage (small, per-browser).

**Risks / open questions.**
- The interaction deck needs hand-written, accurate content. Every card must cite a rule, and ideally a judge reviews it before launch.
- Start with *What changed*, which costs nothing to author, and add interaction cards over time.

---

## Considered and not proposed

- **Matchup mulligan coach.** Already covered: Analytics' Card Impact shows *Kept % / Sent %* win rates per card, and it can be filtered by opponent colors and deck. Proposal 1 brings that onto the playbook sheet instead of rebuilding it.
- **"Find the best play" puzzles from real games.** Deferred here for want of a board-state rebuilder. `src/lib/boardState.js` now is one, and Play Puzzles (`/puzzles`) ships the one puzzle type the evidence supports, the clean kill; `docs/analysis/best-play-puzzles.md` has the numbers and what other types would need.

## Recommended build order

1. **Session & Tilt Insights**: smallest effort (pure functions over data already loaded) and immediately useful to every ladder player.
2. **Deck Iteration Lab**: medium. The data and interval maths already exist. It ships as a standalone `/deck-lab` page plus version views in Match History and Analytics, after the step 0 data check. **The page shipped; the two version views are open.**
3. **Matchup Playbook**: medium. Mostly combines existing libraries, and it's the most visible "coaching" feature for Supporters. **Shipped.**
4. **Game Review Journal**: medium, and adds a new IndexedDB store. It gets more valuable once the Playbook exists to hold the lessons. **Not built; see the note under proposal 2.**
5. **Rules Trainer**: ship the auto-generated *What changed* mode first, and add hand-written interaction cards over time. ***What changed* shipped; the interaction cards are open.**
