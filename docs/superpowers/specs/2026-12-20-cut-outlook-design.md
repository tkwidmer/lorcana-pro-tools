# Cut Outlook: design

A panel in Tournament Lookup's player drill-in that says, for the round being played, what a win, a draw and a loss each do to that player's chance of finishing in the Top 8, 16, 32 and 64.

## Why

The site's current projection (`projectCut()` and `analyzeId()` in `src/lib/tournamentApi.js`) gets the points line right but could not answer the questions a player asked during a real event (Desert Valley Showdown CCQ, Play Hub event 1225619, 95 players, 7 Swiss rounds, Top 8):

| | Site's projection, rounds 1 to 6 | Actual |
|---|---|---|
| Top 8 | 16 locks; 15 is the bubble, 2 of about 13 get in | 16 was the bubble (4 of 5 got in); no 15 did |
| Top 32 | 12 is the bubble, about 9 of 20 | 12 was the bubble, 9 of 15 |

Three things decided the top 8 and none is modelled today:

1. **Intentional draws.** The event drew 6.5% of matches through round 6, then 8 of 37 in round 7, including the top three tables.
2. **Real pairings.** Once round 7 was paired, each of the five top tables had to send at least one player to 16+, so at most three seats were open to a 15. The projection never reads pairings.
3. **Tiebreakers carried forward.** The player's OMW was 72% after round 5 and 62.6% at the end. Read off the stale standings, a 5-2 looked like a 67% shot; recomputed forward it was 10–24%.

The player also cared about lines other than the top cut (Top 16 and Top 32 pay prizes), which the site does not analyse at all.

## Who it is for

A player at an event, on a phone, deciding whether to play or take a draw. Also anyone following a player.

## Goals

- For the selected player, show the chance of finishing inside each line for each result of the current round, plus the likely finishing range.
- Use the round's real pairings when they exist.
- Rank simulated finishes with Play Hub's own tiebreaker rules.
- Model draws from measured behaviour, not a guess.

## Non-goals (this version)

- Day 1 of a two-day event (a DLC's points cut to Day 2). `analyzeAdvancement()` keeps covering that.
- The Worlds Hub, the DLC Hub and the Discord bot. The bot keeps its port of `analyzeId()`.
- Player skill. Decisive matches are coin flips; the archive's Glicko ratings are not used.
- Draws agreed before the last round (the two 5-0 players drew in round 6 of the example event). Earlier rounds use a flat rate.

## Anti-goals

- False precision. Whole percentages only, with the number of simulated finishes shown.
- Contradicting the exact checks. Where `analyzeId()` says `locked` or `eliminated`, the Top-cut column must read 100% or 0%.
- Numbers that flicker when nothing changed (see "Stable output").

## What the player sees

Below the existing cut-status card in the player drill-in:

```
Cut outlook · round 7 of 7 · vs Christopher M
              Top 8*  Top 16   Top 32   Top 64   Likely finish
Win            10%     100%     100%     100%     8th–13th
Draw            0%       0%     100%     100%     18th–22nd
Loss            0%       0%     100%     100%     24th–28th
* this event's top cut · from 4,000 simulated finishes
```

- **Columns:** 8, 16, 32, 64, keeping only those smaller than the number of active players, plus the event's `topCutSize` if it is not one of them. The event's cut is marked.
- **Rows:** win, draw, loss for the player's match in the round in progress. When the player's match in that round is already reported, or they have a bye, one row ("Result in") replaces the three. Before the round is paired the three rows still show, with the opponent simulated and the header reading "not yet paired".
- **Likely finish:** the 10th to 90th percentile of the simulated rank.
- **Shown when:** the event is in its last Swiss phase with at least one Swiss round unfinished, and the player has not dropped. Hidden in elimination, after Swiss ends, and during an earlier Swiss phase of a multi-phase event.
- Uses the `ui/` building blocks and palette utilities; no `dark:` variants.

## Approaches considered

1. **Simulate the rest of the Swiss in the browser (chosen).** One simulation yields every line and every row and is the only option that ranks players on the same points. Cost is compute, bounded by scaling the run count to the field.
2. **Extend `projectCut()`** to more lines and add draws. Instant, but with no tiebreakers or pairings it can only say "9 of 15 on 12 points get in", never one player's chance.
3. **Exact enumeration of the last round.** Exact, but covers one round and needs option 2 for the others.

The owner picked option 1. `projectCut()` and `analyzeId()` stay unchanged as the headline and the exact checks.

## How it works

A new pure module, `src/lib/cutOutlook.js`, with unit tests in `src/lib/__tests__/cutOutlook.test.js`. The page calls it with data it already holds (`allStandings`, `allMatches`, `structure`).

### One simulated finish

1. Start from every reported Swiss match.
2. For the round in progress, give each unreported match a result. The selected player's match is forced to the row's result.
3. For each later round, pair the active players: sort by match points, shuffle within a points group, pair neighbours, and give the last unpaired player a bye.
4. After the last round, rank everyone with Play Hub's rules and record the selected player's rank.

### Who is still in

A player is still in when their `registration_status` is neither `DROPPED` nor `ELIMINATED`. In event 1225619 drops read `DROPPED` while Swiss ran, and once the cut was made every player outside the Top 8 read `ELIMINATED`; a DLC's Day 2 therefore pairs only the players who made it. The builder confirms the Day 2 case against a finished DLC before relying on it.

Players who are out keep their record, since they still count in their opponents' tiebreakers, but are not paired and hold no place: every line, the top cut and the prize lines alike, is the rank among players still in. This is the rule `analyzeId()` uses for the cut, so the two agree without clamping. It is slightly generous on prize lines when a dropped player sits above the selected one.

### Ranking

The rules are already implemented and verified to 8 decimals in `liveStandings()`: match and game win % floored at 0.33, OMW and OGW averaged over unique opponents, order by points, OMW, GW, OGW, a bye as a 2-0 win. The simulation must use the same code, not a copy: the builder extracts the stats-and-rank core of `liveStandings()` so both callers share it, and `liveStandings()`'s existing tests keep passing unchanged.

### Match results

- **Draw or not** follows the draw model below.
- **A decisive match** is a coin flip. Its game score is 2-0 or 2-1 at the event's own split among reported decisive matches, `(sweeps + 1) / (wins + 2)`, which is 1:1 before any are reported. A draw is 1-1-1, the usual score of a drawn match on Play Hub (14 of the example event's 25 draws).

### Draw model

Measured on the Tournament History archive on 2026-12-20, 132 events with a top cut and at least 4 Swiss rounds. The simulation must classify tables with the same predicates the measurement used. With `p` a player's match points going into the last round (win 3, draw 1, bye 3) and `cut` the event's top cut size:

- **Locked on a draw:** fewer than `cut` other players can finish strictly above `p + 1`. A player can do so when their points are at least `p - 1` (a win takes them past `p + 1`). The player's own opponent draws too, so they count only when they are already ahead (points above `p`). Ties on points are not counted, and no other pairing is considered: two players paired with each other are both assumed able to win.
- **Inside the cut on points:** fewer than `cut` players have strictly more points than `p`.
- The measurement counted every player with a result in an earlier round, since the archive does not record drops by round. The simulation counts players still in the event (see "Who is still in").

| Table, by the standings before the round | Matches | Drew |
|---|---|---|
| Last round, both players locked on a draw | 546 | 80.6% |
| Last round, one player locked on a draw | 108 | 34.3% |
| Last round, both inside the cut on points, neither locked | 1,070 | 15.3% |
| Last round, any other table | 4,799 | 4.6% |
| Earlier rounds, all tables | 126,890 | 2.4% |

The simulation uses these as constants, named and commented with the measurement date:

- **Last Swiss round:** classify each table from the points going into the round and use its row's rate. Events without a top cut use the "any other table" rate.
- **Earlier rounds:** the event's own draw rate shrunk toward the archive's, `(draws + 2.4) / (matches + 100)`, one formula with no branch. The example event ran at 6.5%, so the event's own rate matters.

### Run count

`runs = clamp(round(400,000 / (players still in × rounds to play)), 250, 4,000)`: 4,000 for a 95-player event in its last round, about 1,000 with four rounds left. Measured in Node at about a quarter of a second for 96 to 256 players at any round. A 1,600-player field sits at the 250-run floor and takes 0.4 s in its last round and 1.5 s with four rounds left; no event has that many players in its last Swiss phase (a DLC's Day 2 has about 220). The panel runs it after paint, and again only when a new result arrives, not on every live refetch; no worker.

All three rows come from the same runs, each run replayed with the player's result forced three ways from the same random stream, so the rows differ only by that result.

### Stable output

The random generator is seeded from the event id, the round number, the selected player's id and the count of reported matches. The same data gives the same numbers; a new result reseeds. A seeded generator also makes the unit tests deterministic.

## Module shape

Left to the builder, within this contract:

```
cutOutlook({ standings, matches, structure, playerId })
→ null when the panel should not show, else
  { roundNumber, totalRounds, opponentName | null, paired, runs,
    lines: [8, 16, 32, 64], cutLine: 8,
    rows: [{ result: 'win' | 'draw' | 'loss' | 'in',
             chance: { 8: 0.10, 16: 1, 32: 1, 64: 1 },
             finish: [8, 13] }] }
```

## Tests

- Final round with every other match reported: the result is exact, so chances are 0 or 1, and the simulated rank is the one Play Hub published (11th).
- A player `analyzeId()` calls `eliminated` reads 0% at the cut line in every row, from the same standings and matches. (No player of the fixture is `locked` going into round 7, so the 100% side is covered by the exact final-round test.)
- A fixture cut from event 1225619 going into round 7, for player 8770 (paired against Christopher M). Only what the pairings prove is asserted: a win reaches Top 16 in every run (at most 14 others can end on 15 or more), and a draw or a loss never reaches Top 8 (ten players already have 15 or more).
- Draw classification: each of the four last-round classes from a hand-built standings.
- Same inputs give identical output; one more reported match changes the seed.
- Returns `null` in elimination, after Swiss ends, for a dropped player and during Day 1 of a two-phase Swiss.

The panel itself is checked in a browser per `docs/agents/ui-screenshots.md`, with a screenshot in the PR.

## Docs

`docs/agents/tournaments.md` gets a paragraph on the panel, the draw table and how it was measured; `CLAUDE.md`'s library table gets `cutOutlook.js`.

## Known ceilings

- No rematch avoidance in simulated pairings.
- Coin-flip matches, whatever the players' records.
- The draw table is a snapshot; rerun the archive query when the archive has grown a lot.

## Appendix: the archive query behind the draw table

```sql
with ev as (
  select id, top_cut_size, total_swiss_rounds from tournament_history_events
  where has_elimination and top_cut_size is not null and total_swiss_rounds >= 4
), m as (
  select m.event_id, m.round_number, m.player1_id, m.player2_id, m.winner_id, m.is_bye, m.is_draw,
         e.top_cut_size, e.total_swiss_rounds
  from tournament_history_matches m join ev e on e.id = m.event_id
  where m.round_number <= e.total_swiss_rounds
), res as (
  select event_id, round_number, player1_id pid,
         case when is_bye then 3 when is_draw then 1 when winner_id = player1_id then 3 else 0 end pts from m
  union all
  select event_id, round_number, player2_id,
         case when is_draw then 1 when winner_id = player2_id then 3 else 0 end from m where player2_id is not null
), pre as (
  select r.event_id, r.pid, sum(r.pts) pts from res r join ev e on e.id = r.event_id
  where r.round_number < e.total_swiss_rounds group by 1, 2
), dist as (select event_id, pts, count(*) n from pre group by 1, 2),
cum as (select event_id, pts, sum(n) over (partition by event_id order by pts desc) ge from dist),
last as (
  select m.event_id, m.is_draw, m.top_cut_size cut, a.pts p1, b.pts p2,
    (select coalesce(max(ge), 0) from cum c where c.event_id = m.event_id and c.pts >= a.pts - 1) g1,
    (select coalesce(max(ge), 0) from cum c where c.event_id = m.event_id and c.pts >= b.pts - 1) g2,
    (select coalesce(max(ge), 0) from cum c where c.event_id = m.event_id and c.pts > a.pts) s1,
    (select coalesce(max(ge), 0) from cum c where c.event_id = m.event_id and c.pts > b.pts) s2
  from m join pre a on a.event_id = m.event_id and a.pid = m.player1_id
         join pre b on b.event_id = m.event_id and b.pid = m.player2_id
  where m.round_number = m.total_swiss_rounds and not m.is_bye
), cls as (
  select is_draw,
    (g1 - 1 - (case when p2 >= p1 - 1 and p2 <= p1 then 1 else 0 end) < cut) safe1,
    (g2 - 1 - (case when p1 >= p2 - 1 and p1 <= p2 then 1 else 0 end) < cut) safe2,
    (s1 < cut) in1, (s2 < cut) in2
  from last
)
select case when safe1 and safe2 then 'both locked on a draw'
            when safe1 or safe2 then 'one locked on a draw'
            when in1 and in2 then 'both inside the cut, neither locked'
            else 'any other table' end grp,
       count(*) matches, sum(is_draw::int) draws, round(100.0 * avg(is_draw::int), 1) pct
from cls group by 1;
```

The earlier-rounds rate is `is_draw` over every non-bye match in `m` with `round_number < total_swiss_rounds`.
