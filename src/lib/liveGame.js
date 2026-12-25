import { resolveInkName } from './inkColors'

// The Game Scraper's read of a duels.ink spectator_update payload: the display shape
// GameView renders and scoutedGames.js stores.

const cardSummary = (c) => ({ color: c.color, name: c.name, fullName: c.fullName })

// LorcanaJSON cards as { byId: 'setCode-number' → card, byName: name or fullName → card },
// each card cut down to { color, name, fullName }. When several entries share a setCode-number
// (promo reprints), non-promo wins, then Core over Infinity over other formats, then the higher set.
export function buildCardLookup(cards) {
  const score = c => {
    const promoBonus = (c.promoGrouping == null && c.promoSourceCategory == null) ? 10 : 0
    if (c.allowedInFormats?.Core?.allowed) return promoBonus + 2
    if (c.allowedInFormats?.Infinity?.allowed) return promoBonus + 1
    return promoBonus
  }
  const cardById = {}
  for (const c of cards) {
    if (c.setCode == null || c.number == null) continue
    const key = `${c.setCode}-${c.number}`
    const existing = cardById[key]
    if (!existing) { cardById[key] = c; continue }
    const ts = score(c), es = score(existing)
    if (ts > es) { cardById[key] = c; continue }
    if (ts === es && (parseInt(c.setCode) || 0) > (parseInt(existing.setCode) || 0)) cardById[key] = c
  }

  const byId = {}
  for (const [key, c] of Object.entries(cardById)) byId[key] = cardSummary(c)

  const byName = {}
  for (const card of cards) {
    if (card.fullName) byName[card.fullName] = cardSummary(card)
    if (card.name) byName[card.name] = cardSummary(card)
  }

  return { byId, byName }
}

// spectator_update payloads only include a recent window of log entries, not the
// full game history. Merge by finding where the new window overlaps the tail of
// what we've already accumulated, so the observed-cards list grows across turns
// instead of resetting each update.
export function mergeLogs(prevLogs, newLogs) {
  if (!prevLogs.length) return newLogs
  if (!newLogs.length) return prevLogs
  const maxOverlap = Math.min(prevLogs.length, newLogs.length)
  for (let k = maxOverlap; k > 0; k--) {
    if (JSON.stringify(prevLogs.slice(-k)) === JSON.stringify(newLogs.slice(0, k))) {
      return [...prevLogs, ...newLogs.slice(k)]
    }
  }
  return [...prevLogs, ...newLogs]
}

const isPlayer = (log, playerNum) => log.player === playerNum || log.player === String(playerNum)

const OBSERVED_ACTIONS = new Set(['CARD_PLAYED', 'CARD_INKED', 'CARD_DISCARDED', 'CARD_DRAWN'])

// The cards one player has shown (played, inked, discarded, drawn, or on the field), sorted by
// name, and the inks those cards prove. A card seen only on the field counts as one play.
export function buildObservedDeck(logs, fieldCards, playerNum, cardLookup = {}) {
  const byName = cardLookup.byName ?? {}
  const byId = cardLookup.byId ?? {}
  const cards = {}
  const colors = new Set()
  const addColor = (cardDef) => {
    const name = cardDef?.color && resolveInkName(cardDef.color)
    if (name) colors.add(name)
  }

  for (const log of logs) {
    if (!isPlayer(log, playerNum) || !OBSERVED_ACTIONS.has(log.type)) continue

    for (const ref of (log.cardRefs ?? [])) {
      if (!ref.id || !ref.name) continue
      cards[ref.id] ??= { name: ref.fullName ?? byId[ref.id]?.fullName ?? ref.name, plays: 0, inked: 0, discarded: 0 }
      if (log.type === 'CARD_PLAYED') cards[ref.id].plays++
      else if (log.type === 'CARD_INKED') cards[ref.id].inked++
      else if (log.type === 'CARD_DISCARDED') cards[ref.id].discarded++
      addColor(byName[ref.name])
    }
  }

  for (const card of fieldCards) {
    if (!card.definitionId) continue
    cards[card.definitionId] ??= { name: card.fullName ?? card.name ?? card.definitionId, plays: 0, inked: 0, discarded: 0 }
    addColor(byName[card.fullName] || byName[card.name])
  }

  const cardList = Object.entries(cards)
    .map(([definitionId, { name, plays, inked, discarded }]) => ({
      definitionId,
      name,
      plays: Math.max(plays, 1),
      inked,
      discarded,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return { cards: cardList, colors: Array.from(colors).sort() }
}

// A spectator_update payload ({ game } or the game itself) as the flat p1*/p2* display shape.
// Field cards get their names from the log's cardRefs first, then the card lookup.
export function parseLiveGame(data, cardLookup = { byId: {}, byName: {} }) {
  const game = data.game ?? data

  const defIdToName = {}
  const defIdToFullName = {}
  const logs = game.logs ?? []
  for (const log of logs) {
    for (const ref of (log.cardRefs ?? [])) {
      if (ref.id && ref.name) {
        defIdToName[ref.id] = ref.name
        defIdToFullName[ref.id] = ref.fullName ?? ref.name
      }
    }
  }
  for (const [id, card] of Object.entries(cardLookup.byId ?? {})) {
    if (card.name && !defIdToName[id]) defIdToName[id] = card.name
    if (!defIdToFullName[id]) defIdToFullName[id] = card.fullName ?? card.name
  }

  const p1 = game.player1 ?? {}
  const p2 = game.player2 ?? {}
  const names = game.playerNames ?? {}

  const enrichField = (field) => (field ?? []).map(card => ({
    ...card,
    name: defIdToName[card.definitionId] ?? card.name ?? card.definitionId,
    fullName: defIdToFullName[card.definitionId] ?? card.fullName ?? card.name ?? card.definitionId,
  }))

  const p1Field = enrichField(p1.field)
  const p2Field = enrichField(p2.field)

  const p1Observed = buildObservedDeck(logs, p1Field, 1, cardLookup)
  const p2Observed = buildObservedDeck(logs, p2Field, 2, cardLookup)

  const countInked = (n) => logs.filter(l => isPlayer(l, n) && l.type === 'CARD_INKED').length
  const p1InkedCount = countInked(1)
  const p2InkedCount = countInked(2)
  const inkPool = (p, inkedCount) => p.inkCount ?? p.inkAvailable ?? p.inkPool ?? p.ink ?? (inkedCount > 0 ? inkedCount : null)

  return {
    p1Name: names.player1 ?? names['1'] ?? 'Player 1',
    p2Name: names.player2 ?? names['2'] ?? 'Player 2',
    p1Lore: p1.lore ?? null,
    p2Lore: p2.lore ?? null,
    currentTurn: game.turnNumber ?? null,
    activePlayer: game.currentPlayer ?? game.timerView?.activePlayer ?? null,
    phase: null,
    status: game.status ?? null,
    winner: game.winner ?? null,
    p1Field,
    p2Field,
    p1Hand: p1.handCount ?? null,
    p2Hand: p2.handCount ?? null,
    p1Deck: p1.deckCount ?? null,
    p2Deck: p2.deckCount ?? null,
    p1InkPool: inkPool(p1, p1InkedCount),
    p2InkPool: inkPool(p2, p2InkedCount),
    p1InkUsed: p1.inkUsed ?? p1.inkSpent ?? null,
    p2InkUsed: p2.inkUsed ?? p2.inkSpent ?? null,
    p1InkedCount,
    p2InkedCount,
    p1ObservedDeck: p1Observed.cards,
    p2ObservedDeck: p2Observed.cards,
    p1InkColors: p1Observed.colors,
    p2InkColors: p2Observed.colors,
    log: logs,
    raw: data,
  }
}
