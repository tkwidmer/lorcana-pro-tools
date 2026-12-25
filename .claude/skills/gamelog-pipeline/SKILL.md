---
name: gamelog-pipeline
description: Read before editing parseGamelog.js, gamelogEntries.js, gamelogSummary.js, leakDetection.js, handInference.js or anything interpreting raw gamelog entries: the draw-attribution and inkwell-removal invariants are easy to break.
---

# Gamelog Parsing Pipeline

`parseGamelog.js` turns a raw array of duels.ink log entries into structured
per-player stats (draws, plays, effects, challenges, lore, tempo segments).
It has no external docs — this repo's own code and the "Gamelog Pipeline"
section of `docs/agents/duels-data.md` are the only reference, and the parsing logic contains
several non-obvious invariants that are easy to break silently (wrong
attribution, not a crash) when adding new event handling.

## When to use

Before touching:
- `src/lib/parseGamelog.js` — the core parser, and the two modules it
  imports: `src/lib/gamelogEntries.js` (the raw-entry readers `toSeat`,
  `cardRefsOf`, `mulliganHands`, `toCardList`) and
  `src/lib/inferredDecklist.js` (`inferDecklist`, the opponent's list as far
  as a log shows it). `mcp-server` runs this path under plain node, so every
  import on it keeps its `.js` extension
- `src/lib/duelsApi.js`'s `fetchGamelogBuffer` (the gzip fetch feeding into
  the parser) and `src/lib/gamelogImport.js`'s `importGamelog` (fetch, parse
  and save one game)
- `src/lib/gamelogSummary.js` — `summarizeGamelog`, the bare read behind
  `/gamelog`, which shares `gamelogEntries.js` with the parser
- `src/lib/leakDetection.js`, `src/lib/handInference.js`,
  `src/lib/gamelogView.js` — consumers that depend on the parser's output
  shape
- `AnalyticsPage`'s game drilldown (`src/components/analytics/GamelogDetail.jsx`
  over `src/components/gamelog/*`), `GamelogViewerPage` (`/gamelog`), or any
  other UI reading parsed gamelog output
- Anything debugging why a stat (draws, effect attribution, lore, tempo) is
  wrong for a specific game

## The pipeline (condensed)

1. `fetchGamelogBuffer(gameId)` in `duelsApi.js` → `/api/duels?endpoint=gamelog` →
   gzip binary from `https://duels.ink/g/{id}`
2. `decompressGzip(arrayBuffer)` in `parseGamelog.js` → native
   `DecompressionStream('gzip')`
3. `parseGamelog(id, logs, meta)` processes the array of
   `{type, player, turnNumber, data, visibility}` entries into the
   structured game object
4. Saved to IndexedDB via `gamelogHistory.js` (`saveGamelog`), displayed in
   `AnalyticsPage`: the drilldown is `GamelogDetail.jsx`, drawing
   `components/gamelog/*` from `gamelogView.js`'s derivations

`importGamelog(gamelogId, meta, fetchBuffer)` in `gamelogImport.js` is steps
1 to 4 for one game; Match History's bulk import and its per-row button both
call it. `/gamelog` (`GamelogViewerPage`) stops short of the full parser: it
decompresses a log and shows `summarizeGamelog()`.

## Non-obvious invariants — read before editing the parser

- **Draw attribution comes from the event right before the draws.** Every
  draw source logs `ABILITY_TRIGGERED` (draw keys in `effectDescriptionKeys`)
  or `TURN_DRAW` in the same tick as its `CARD_DRAWN` events. The one known
  exception is Junior Woodchuck Guidebook's activated THE BOOK KNOWS
  EVERYTHING, which logs nothing but two same-tick `CARD_DRAWN`.
  `isGuidebookActivation` detects that pair while the player has an
  unactivated Guidebook in play (`guidebooksInPlay`). Playing the item draws
  nothing; a copy may be activated on a later turn.
- **`CARD_PUT_INTO_INKWELL` with `fromZone === 'field'` means the *other*
  player* caused it** (effects like Let It Go, Hades pulling a card back to
  hand/inkwell) — this gets attributed as an `effectRemovals` increment on
  the *other* player's `lastPlayedByPlayer` entry, not the owning player's
  own stats. Getting the player index backwards here silently misattributes
  removal credit.
- **`lastPlayedByPlayer`** tracks the most recently played card per player
  specifically so effect-attribution events (the inkwell case above, and
  others) know which card to credit. It's updated on `CARD_PLAYED`-type
  events — if a new event type represents "playing" a card in a way that
  doesn't update this map, later effect attribution for it will silently
  point at a stale card.
- **`turnNumber` is a shared *round* number, not per-player.** The first
  player gets a solo opening round, then each round contains both players'
  turns. Per-player-turn tempo aggregation (`turnSegments`/`curSeg`)
  therefore segments on `TURN_START` boundaries, not by comparing
  `turnNumber` values directly — don't key new per-turn logic off raw
  `turnNumber` without accounting for this.
- **Visibility/hidden information**: a player's own gamelog only contains
  their own perspective — the opponent's hand contents are never present.
  `handInference.js`/`HandPredictor.jsx` exist specifically to *infer*
  probable opponent hand contents from what's observable (deck composition,
  known removed cards) — don't assume any field exposes actual opponent hand
  state.

## Steps

1. Read the relevant section of `parseGamelog.js` in full before editing —
   the event-handling loop is a single function with significant local
   state threaded through (`pendingRemovalSource`, `lastPlayedByPlayer`,
   `guidebooksInPlay`, `curSeg`, etc.), so a change in one branch can affect
   attribution in another.
2. If adding a new event type or a new stat, check whether it interacts with
   any of the invariants above (on-play draws, opponent-caused removals,
   turn-segment boundaries).
3. Validate against a real gamelog when possible — the Analytics drilldown
   (`/analytics`, a game's row) renders the parsed output, which is the
   fastest way to spot a misattribution. `src/lib/__tests__/parseGamelog.test.js`
   holds the unit tests.
