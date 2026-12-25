// The opponent's decklist as far as a gamelog shows it: a lower bound on copies per card, the max of
//   - unique instanceIds seen in any of their events (the only signal that counts copies
//     in a filtered log; plays and inks carry no instanceId),
//   - unique drawn instanceIds + post-mulligan hand copies (opening-hand cards never fire
//     CARD_DRAWN, so these are distinct copies; empty in a filtered log),
//   - 1 for any card revealed at all, including mulliganed cards.
// Play/ink counts are not copies: Tamatoa-style recursion and bounces replay the same card.
//
// hands: the player's { mulliganSent, mulliganKept, mulliganDrawn } card arrays.
// revealed: Set of cardIds seen in any event. seen, drawn: Map of instanceId → cardId
// (any event, CARD_DRAWN only).
export function inferDecklist(hands, { revealed, seen, drawn }) {
  const count = {} // cardId → count
  const bump = (counts, id) => { counts[id] = (counts[id] ?? 0) + 1 }
  const raise = (counts) => { for (const [id, n] of Object.entries(counts)) count[id] = Math.max(count[id] ?? 0, n) }

  for (const id of revealed) count[id] = 1
  for (const c of hands.mulliganSent) count[c.id] = Math.max(count[c.id] ?? 0, 1)

  const seenCopies = {}
  for (const id of seen.values()) bump(seenCopies, id)
  raise(seenCopies)

  const drawnPlusHand = {}
  for (const id of drawn.values()) bump(drawnPlusHand, id)
  for (const c of [...hands.mulliganKept, ...hands.mulliganDrawn]) bump(drawnPlusHand, c.id)
  raise(drawnPlusHand)

  return Object.entries(count)
    .map(([cardId, n]) => ({ cardId, count: n }))
    .sort((a, b) => b.count - a.count || a.cardId.localeCompare(b.cardId))
}
