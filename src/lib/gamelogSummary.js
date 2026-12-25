import { toSeat, cardRefsOf, mulliganHands, toCardList } from './gamelogEntries.js'

// The bare read of a raw gamelog behind /gamelog: names, winner, round count and, per player,
// the opening hand, the mulligan and a count of each card drawn, played, inked, discarded and
// destroyed. parseGamelog() is the full parser (effects, lore, challenges, match metadata);
// this one takes names from GAME_START and the winner from GAME_END only.
export function summarizeGamelog(logs) {
  const players = {
    1: { initialHand: [], mulliganSent: [], mulliganKept: [], mulliganDrawn: [], cards: {} },
    2: { initialHand: [], mulliganSent: [], mulliganKept: [], mulliganDrawn: [], cards: {} },
  }
  let p1Name = 'Player 1'
  let p2Name = 'Player 2'
  let winner = null
  let turnCount = 0

  for (const entry of logs) {
    const p = toSeat(entry.player)
    const type = entry.type
    const d = entry.data ?? {}

    if (entry.turnNumber > turnCount) turnCount = entry.turnNumber

    if (type === 'GAME_START') {
      if (d.playerNames) {
        p1Name = d.playerNames['1'] ?? d.playerNames.player1 ?? 'Player 1'
        p2Name = d.playerNames['2'] ?? d.playerNames.player2 ?? 'Player 2'
      }
      if (d.players) {
        p1Name = d.players[0]?.name ?? p1Name
        p2Name = d.players[1]?.name ?? p2Name
      }
    }

    if (type === 'GAME_END') winner = d.winner ?? null

    if (!p) continue
    const pData = players[p]

    if (type === 'INITIAL_HAND') pData.initialHand = (d.initialHandCards ?? []).filter(c => c?.name)
    if (type === 'MULLIGAN') Object.assign(pData, mulliganHands(pData.initialHand, d))

    for (const card of cardRefsOf(d)) {
      pData.cards[card.name] ??= { name: card.name, id: card.id, drawn: 0, played: 0, inked: 0, discarded: 0, destroyed: 0 }
      const c = pData.cards[card.name]
      if (type === 'CARD_DRAWN') c.drawn++
      else if (type === 'CARD_PLAYED') c.played++
      else if (type === 'CARD_INKED') c.inked++
      else if (type === 'CARD_DISCARDED') c.discarded++
      else if (type === 'CARD_DESTROYED') c.destroyed++
    }
  }

  return {
    p1Name, p2Name, winner, turnCount,
    p1: { ...players[1], cardList: toCardList(players[1].cards) },
    p2: { ...players[2], cardList: toCardList(players[2].cards) },
  }
}
