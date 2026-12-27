// A record split by turn order: `play` is the games the deck took the first
// turn in, `draw` the rest, each as { games, wins }. duels.ink's matchup rows
// give side A's first-player games and wins, so its games on the draw are
// what is left over (a few old games have no recorded starting player and
// land there; a best-of-three match counts by who started game 1).

const EMPTY = { play: { games: 0, wins: 0 }, draw: { games: 0, wins: 0 } }

// Side A's split from its total and first-player counts. Null when the row
// carries no first-player counts.
export function turnOrderSplit({ games, wins, firstPlayerGames, firstPlayerWins }) {
  if (firstPlayerGames == null || firstPlayerWins == null) return null
  return {
    play: { games: firstPlayerGames, wins: firstPlayerWins },
    draw: { games: games - firstPlayerGames, wins: wins - firstPlayerWins },
  }
}

// The same games from the other side: it was on the play when this side was
// on the draw, and won the games this side did not (the rare drawn game
// counts as its win).
export function otherSide(split) {
  if (!split) return null
  return {
    play: { games: split.draw.games, wins: split.draw.games - split.draw.wins },
    draw: { games: split.play.games, wins: split.play.games - split.play.wins },
  }
}

// Two splits summed; a null one adds nothing.
export function addSplits(a, b) {
  const x = a ?? EMPTY
  const y = b ?? EMPTY
  return {
    play: { games: x.play.games + y.play.games, wins: x.play.wins + y.play.wins },
    draw: { games: x.draw.games + y.draw.games, wins: x.draw.wins + y.draw.wins },
  }
}

// A mirror row's split for the deck itself: every game has one copy on the
// play and one on the draw, so both seats count.
export function mirrorSplit(split) {
  return split && addSplits(split, otherSide(split))
}

const rate = ({ games, wins }) => ({ games, winRate: games > 0 ? (wins / games) * 100 : null })

// { play: { games, winRate }, draw: { games, winRate } }, win rates 0-100 and
// null without games. A null split has no games on either side.
export function splitRates(split) {
  const s = split ?? EMPTY
  return { play: rate(s.play), draw: rate(s.draw) }
}
