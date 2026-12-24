// Readers for raw duels.ink gamelog entries ({ type, player, turnNumber, data }), shared by
// parseGamelog.js and gamelogSummary.js. Imported by mcp-server under plain node, so every
// import on this path carries its .js extension.

// A seat number as the log writes it (1, '1', 2 or '2'), or null for anything else.
export function toSeat(value) {
  if (value === 1 || value === '1') return 1
  if (value === 2 || value === '2') return 2
  return null
}

// Every named card an entry's data refers to. Single-card events (CARD_DRAWN, CARD_PLAYED...)
// carry cardName + cardId; multi-card events (INITIAL_HAND, MULLIGAN) carry arrays of { id, name }.
export function cardRefsOf(d) {
  const refs = []
  if (d.cardName) refs.push({ name: d.cardName, id: d.cardId })
  for (const arr of [d.initialHandCards, d.mulliganedCards, d.drawnCards, d.cards, d.keptCards, d.returnedCards]) {
    if (Array.isArray(arr)) arr.forEach(c => { if (c?.name) refs.push({ name: c.name, id: c.id }) })
  }
  return refs
}

// A MULLIGAN entry's data against the opening hand: what went back, what stayed, what replaced it.
export function mulliganHands(initialHand, d) {
  const mulliganSent = (d.mulliganedCards ?? []).filter(c => c?.name)
  const sentIds = new Set(mulliganSent.map(c => c.id))
  return {
    mulliganSent,
    mulliganKept: initialHand.filter(c => !sentIds.has(c.id)),
    mulliganDrawn: (d.drawnCards ?? []).filter(c => c?.name),
  }
}

// A player's cards map as a list, most-handled first (drawn + played + inked), then by name.
export function toCardList(cardsMap) {
  return Object.values(cardsMap).sort((a, b) => {
    const aTotal = a.drawn + a.played + a.inked
    const bTotal = b.drawn + b.played + b.inked
    return bTotal - aTotal || a.name.localeCompare(b.name)
  })
}
