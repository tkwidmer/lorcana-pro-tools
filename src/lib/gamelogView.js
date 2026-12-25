// Derivations behind the Analytics game drilldown (components/analytics/GamelogDetail.jsx and
// components/gamelog/*), from a parsed gamelog record.

// A stored 'Player 1' / 'Player 2' placeholder becomes the user's own name on their seat.
export function resolveDisplayName(storedName, isMe, myName) {
  if (storedName !== 'Player 1' && storedName !== 'Player 2') return storedName
  if (isMe && myName) return myName
  return storedName
}

// The line under the game's title: deck, BO3 game, rounds, who went first, an unusual ending,
// and when it was played (or saved).
export function gameMetaBits(gamelog, p1Name, p2Name) {
  const { turnCount, wentFirst, victoryReason } = gamelog
  const bits = []
  if (gamelog.deckName) bits.push(gamelog.deckName)
  if (gamelog.match_format === 'bo3' && gamelog.match_game_number) {
    bits.push(`Game ${gamelog.match_game_number} of BO3`)
  }
  if (turnCount) bits.push(`${turnCount} turns`)
  if (wentFirst != null) bits.push(`${wentFirst === 1 ? p1Name : p2Name} went first`)
  if (victoryReason && victoryReason !== 'normal') bits.push(victoryReason)
  const displayTime = gamelog.playedAt ?? gamelog.savedAt
  if (displayTime) bits.push(new Date(displayTime).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }))
  return bits
}

// The opponent's decklist rows, by name: each decklist entry (its count, and whether the card
// was seen this game), then every card seen that the decklist does not name (count null).
// oppCards is the opponent's parsed `cards` map.
export function oppDecklistRows(oppDecklist, oppCards) {
  const seenCards = Object.values(oppCards ?? {})
  const listed = new Set()
  const rows = []

  for (const { cardId, count } of oppDecklist ?? []) {
    if (listed.has(cardId)) continue
    listed.add(cardId)
    const card = seenCards.find(c => c.id === cardId)
    rows.push({ cardId, name: card?.name ?? cardId, count, seen: card != null })
  }

  for (const card of seenCards) {
    if (!rows.find(r => r.name === card.name)) {
      rows.push({ cardId: card.id, name: card.name, count: null, seen: true })
    }
  }

  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

// Raw log entries grouped by round, as [round, entries] pairs in round order, empty rounds and
// entries without a round left out.
export function eventsByTurn(rawLogs, turnCount) {
  const byTurn = {}
  for (let i = 1; i <= (turnCount || 20); i++) byTurn[i] = []
  for (const log of rawLogs ?? []) {
    const turn = log.turnNumber ?? 0
    if (turn > 0) (byTurn[turn] ??= []).push(log)
  }
  return Object.entries(byTurn).filter(([, events]) => events.length > 0)
}

// Each player's inkwell size after every round 0..maxTurn, from the parser's turn segments.
// Null when there is nothing to draw.
export function inkwellCurve(turns, turnCount) {
  if (!turns?.length) return null
  const maxTurn = Math.max(turnCount || 0, ...turns.map(t => t.turn))
  if (!maxTurn) return null

  const p1Ink = new Array(maxTurn + 1).fill(0)
  const p2Ink = new Array(maxTurn + 1).fill(0)
  for (const seg of turns) {
    const arr = seg.owner === 1 ? p1Ink : seg.owner === 2 ? p2Ink : null
    if (arr && seg.turn <= maxTurn) arr[seg.turn] += (seg.inked ?? 0)
  }
  for (let t = 1; t <= maxTurn; t++) {
    p1Ink[t] += p1Ink[t - 1]
    p2Ink[t] += p2Ink[t - 1]
  }
  return { maxTurn, p1Ink, p2Ink }
}

// The drilldown's line-chart frame: a 480×120 viewBox whose plot area maps index 0..maxX and
// value 0..maxY. `path` draws one series, one point per index.
export function chartFrame(maxX, maxY) {
  const W = 480, H = 120, PAD = { top: 8, right: 8, bottom: 20, left: 28 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom
  const x = (i) => PAD.left + (i / maxX) * chartW
  const y = (v) => PAD.top + chartH - (v / maxY) * chartH
  const path = (values) => values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return { W, H, PAD, chartW, chartH, x, y, path }
}
