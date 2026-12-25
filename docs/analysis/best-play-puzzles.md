# "Find the best play" puzzles: what the data supports

Dec 2026. Question: now that `src/lib/boardState.js` rebuilds the board, is there a puzzle whose answer can be defended? Answer: one, the clean kill. It ships as Play Puzzles (`/puzzles`, `src/lib/puzzles.js`). No other board choice has evidence behind it yet.

## The numbers

Data: the team's ranked gamelogs under `logs/` (Git LFS; `git lfs pull` first), 10 accounts, 16,897 match rows, 15,773 kept logs (1,124 excluded). The four files in `fixtures/gamelogs/` were not needed.

| Question | Number | From |
|---|---|---|
| Turns the rebuilt board fully agrees with | 221,685 of 250,231 (88.6%); 95.9% in games since 2026-10-08 | `boardRows().checks` over every kept log |
| Games with every turn trusted | 8,383 of 15,773 (53.1%) | same |
| Games with at least one trusted turn | 15,529 (98.5%) | same |
| The player's own decisions on trusted turns | 13.7 a game | distinct `decision` of `your_player` in `boardRows().rows` |
| Clean-kill puzzles (the player's side) | 12,253 in 7,324 games: 0.78 a game, 46% of games have one | `extractPuzzles()` |
| ...of which the kill was left | 3,376 (27.6%); per account 22% to 37% | same |
| Options per puzzle | 7.3 on average; 84% have two or more challenges, 67% a challenge that is not a clean kill | same |
| Taking an open clean kill, both players | +13.6 points of win rate (95% +12.2 to +15.0), 18,859 took, 6,468 left | `scripts/clean-kills.py` |
| ...the team only | +11.9 (+9.6 to +14.0), 8,877 took, 3,376 left | same |

`extractPuzzles()` and `clean-kills.py` count the same team turns (8,877 took, 3,376 left), so the puzzles are exactly the turns the evidence is about. The effect holds when also matched on colors (+12.5), MMR gap (+13.1) and each account against itself (+11.3), and with each side's last two turns dropped (+12.7). It grows with what is left alive (+12.1 when the biggest kill costs 1-2, +14.6 at 3-4, +18.0 at 5+), which is why the puzzle calls the most expensive target the best answer. `clean-kills.py` was run here without its win-chance-decile check, because `scripts/win-probability.py` did not finish in 14 minutes on a shared machine; `logs/README.md` has that check from November (+12.8).

## Why only this puzzle

- **Mulligan and ink choices do not predict winning** beyond the spot they were made in (`scripts/outcome-test.py`: ink −0.6 × 10⁻⁴, interval −5.1 to +4.2; mulligan +3.9, −4.0 to +12.4). Not a puzzle answer.
- **The win-probability model's pick is not one either.** `scripts/decision-value.py` values every option, but the values do not predict winning over a random option (+4.1 × 10⁻⁴, 95% −0.4 to +8.0). The model is also LightGBM trees, not a few coefficients, so it does not ship as a JS constant.
- **Lethal or lore-race puzzles** have no test behind them, and 82% of games end by concession, mostly far from 20 lore.
- **The clean kill** is a rule the browser can judge from the rebuilt board alone: a challenge option with `kills` and `survives` by printed stats, not into a location.

All of the above except the table is from `logs/README.md`.

## What the answer cannot see

- Printed stats only. Temporary buffs are not logged: `kills` is right about 87% of the time and `survives` 94%; after a chosen clean kill the opponent has one character fewer 90% of the time.
- The hand. The log holds the player's own draws only from mid-June 2026 and never the opponent's, and the board holds no hands, ink or items. A player holding a sweeper, or keeping the challenger ready on purpose, is in "left" with everyone else. The page says so on every reveal.
- The result is observational: matched, not randomized.

## Where the player's games come from

`gamelogHistory.js` keeps the raw log beside the parsed game (`_rawLogs`, with `myPlayerNum`), which is what `boardState.js` needs. Games imported before raw logs were kept, or brought in by `gameImport.js` from an export without them, give no puzzles.

## What another puzzle type would need

A spot-by-spot matched test like `clean-kills.py` that survives the same checks. `logs/README.md` names the candidates and what blocks them: quest versus keeping a character ready (needs the opponent's ready characters that could challenge it), challenges that do not banish (needs damage in the win model's state), and anything about the hand (needs it in the state).
