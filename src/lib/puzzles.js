// "Find the clean kill" puzzles from a player's own gamelogs, built on boardState.js.
// A clean kill is a challenge that banishes a character and survives, by printed stats. A puzzle is a
// trusted turn of the player's with one open at the turn's first quest / challenge / end-turn choice, on
// which they either took one or ended the turn with one still open: the two groups scripts/clean-kills.py
// compares (taking it: +12 to +14 points of win rate). Turns where the kill went away
// some other way have no evidence behind them and are not puzzles.
import { boardRows, createBoard, isDeclaration } from './boardState.js'

// What the team's logs say taking an open clean kill is worth, in points of win rate: the team's own turns
// and both players' (scripts/clean-kills.py, Dec 2026; docs/analysis/best-play-puzzles.md). Update it by hand.
export const CLEAN_KILL_EVIDENCE = { low: 12, high: 14, turns: 25327 }

const isClean = (r) => r.option === 'challenge' && r.kills === 1 && r.survives === 1 && r.t_location !== 1
const isDecision = (B, ev) => B.state.active && ev.player === B.state.active && (ev.type === 'CARD_QUEST' || ev.type === 'TURN_END' || isDeclaration(ev))

// Puzzles for player `me` (1 or 2) in one raw gamelog. Each is the state at the turn's first choice:
// { round, lore: { me, opp }, board: { me, opp } (boardState entries), options, best (index of the clean
// kill on the most expensive character), played: 'took' | 'left', firstPlayed (index of the option taken first) }.
export function extractPuzzles(logs, me, cardById) {
  const { rows } = boardRows(logs, cardById)
  const turns = new Map()   // round → decision id → that decision's option rows
  for (const r of rows) {
    if (r.player !== me) continue
    if (!turns.has(r.turn)) turns.set(r.turn, new Map())
    const decisions = turns.get(r.turn)
    if (!decisions.has(r.decision)) decisions.set(r.decision, [])
    decisions.get(r.decision).push(r)
  }

  const wanted = new Map()   // first decision id of a puzzle turn → puzzle
  for (const [round, decisions] of turns) {
    const all = [...decisions.values()]
    const first = all[0], last = all.at(-1)
    if (!first.some(isClean)) continue
    const took = all.some((d) => d.some((r) => r.chosen && isClean(r)))
    const left = !took && last.some(isClean) && last.some((r) => r.chosen && r.option === 'end')
    if (!took && !left) continue
    const options = first.map((r) => ({
      kind: r.option, clean: isClean(r), kills: r.kills, survives: r.survives,
      attacker: r.a_card_id && { cardId: r.a_card_id, damage: r.a_damage },
      target: r.t_card_id && { cardId: r.t_card_id, damage: r.t_damage, cost: r.t_cost },
    }))
    const best = options.reduce((b, o, i) => (o.clean && (b < 0 || o.target.cost > options[b].target.cost) ? i : b), -1)
    wanted.set(first[0].decision, {
      round, lore: { me: first[0].my_lore, opp: first[0].opp_lore }, options, best,
      played: took ? 'took' : 'left', firstPlayed: first.findIndex((r) => r.chosen),
    })
  }
  if (!wanted.size) return []

  // Second pass for the boards: boardRows numbers decisions in log order, so count them the same way.
  const B = createBoard(cardById)
  let decision = 0
  for (const ev of logs) {
    if (isDecision(B, ev)) {
      const puzzle = wanted.get(decision++)
      if (puzzle) puzzle.board = { me: structuredClone(B.state.board[me]), opp: structuredClone(B.state.board[3 - me]) }
    }
    B.step(ev)
  }
  return [...wanted.values()]
}

// The player's answer: right when it is a clean kill, best when it is the one on the most expensive character.
export function judge(puzzle, optionIndex) {
  const option = puzzle.options[optionIndex]
  return { correct: Boolean(option?.clean), best: optionIndex === puzzle.best }
}

// Puzzles across saved gamelogs (gamelogHistory records: _rawLogs, myPlayerNum), the turns the player left
// a kill first, then newest game first. Also how often they left one.
export function puzzlesFromGames(games, cardById) {
  const puzzles = []
  for (const g of games) {
    if (!Array.isArray(g._rawLogs) || !g._rawLogs.length || !(g.myPlayerNum === 1 || g.myPlayerNum === 2)) continue
    for (const p of extractPuzzles(g._rawLogs, g.myPlayerNum, cardById)) puzzles.push({ ...p, gameId: g.id, playedAt: g.playedAt ?? g.savedAt ?? 0 })
  }
  puzzles.sort((a, b) => (a.played === 'left' ? 0 : 1) - (b.played === 'left' ? 0 : 1) || b.playedAt - a.playedAt || a.round - b.round)
  return { puzzles, left: puzzles.filter((p) => p.played === 'left').length }
}
