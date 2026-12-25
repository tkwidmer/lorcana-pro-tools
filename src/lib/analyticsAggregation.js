// Per-game enrichment and cross-game aggregation for AnalyticsPage's personal
// analysis views (win rate breakdowns, card stats, mulligan stats, leak
// detection, single-game drilldown). These need "my side" of the game
// resolved even for older gamelogs imported before myPlayerNum was reliably
// stored.

const REPLAY_ID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

export function replayViewerUrl(replayUrl) {
  if (!replayUrl) return null
  const match = replayUrl.match(REPLAY_ID_RE)
  return match ? `https://duels.ink/replay/${match[1]}` : replayUrl
}

// Callers that may not know the player's side check myPlayerNum first: an
// unfinished game has a null winner, which would match a null side.
export function wonGame(game, myPlayerNum = game.myPlayerNum) {
  return game.winner === myPlayerNum || game.winner === String(myPlayerNum)
}

export function getMyPlayerNum(gamelog, myName) {
  if (!myName?.trim()) return null
  const n = myName.trim().toLowerCase()
  if (gamelog.p1Name?.toLowerCase() === n) return 1
  if (gamelog.p2Name?.toLowerCase() === n) return 2
  if (gamelog.p1Name?.toLowerCase().includes(n)) return 1
  if (gamelog.p2Name?.toLowerCase().includes(n)) return 2
  return null
}

// Per-card counters the parser keeps under the same name on a stored card and
// on an enriched one (plays and inks are renamed: played → playedCount).
const CARD_STATS = [
  'loreGained', 'effectDraws', 'oppForcedDiscards', 'extraInks', 'effectRemovals', 'exerts',
  'cardsRecovered', 'sings', 'oppRestrictions', 'statModifiers', 'oppLoreLoss', 'damageHealed', 'infoGained',
]
const CARD_TOTALS = ['playedCount', 'inkedCount', ...CARD_STATS]

const cardKey = card => card.fullName || card.name
const withFullName = cards => (cards ?? []).map(c => ({ ...c, fullName: c.name }))

function countByName(cards) {
  const counts = {}
  for (const card of cards) counts[cardKey(card)] = (counts[cardKey(card)] ?? 0) + 1
  return counts
}

export function enrichGame(gamelog, myName) {
  const myPlayerNum = gamelog.myPlayerNum ?? getMyPlayerNum(gamelog, myName)
  if (!myPlayerNum) return null

  const myP = myPlayerNum === 1 ? gamelog.p1 : gamelog.p2
  const opponentName = myPlayerNum === 1 ? gamelog.p2Name : gamelog.p1Name

  const myCards = {}
  for (const [name, card] of Object.entries(myP.cards ?? {})) {
    myCards[name] = {
      fullName: name,
      name,
      id: card.id,
      playedCount: card.played ?? 0,
      inkedCount: card.inked ?? 0,
      ...Object.fromEntries(CARD_STATS.map(stat => [stat, card[stat] ?? 0])),
    }
  }

  const challenges = (gamelog.challenges ?? []).map(c => ({
    ...c,
    isMe: c.player === myPlayerNum,
  }))

  const iWentFirst = gamelog.wentFirst === myPlayerNum

  return {
    ...gamelog,
    myPlayerNum,
    opponentName,
    won: wonGame(gamelog, myPlayerNum),
    wentFirst: iWentFirst,
    victoryReason: gamelog.victoryReason ?? null,
    disconnected: gamelog.disconnected ?? false,
    loreEvents: gamelog.loreEvents ?? [],
    myCards,
    challenges,
    myInkCombo: gamelog.myInkCombo ?? [],
    oppInkCombo: gamelog.oppInkCombo ?? [],
    mulligan: {
      openingHand: withFullName(myP.initialHand),
      sentBack: withFullName(myP.mulliganSent),
      kept: withFullName(myP.mulliganKept),
      replacements: withFullName(myP.mulliganDrawn),
      tookMulligan: (myP.mulliganSent?.length ?? 0) > 0,
      wentFirst: iWentFirst,
    },
  }
}

export function aggregateMyCards(games) {
  const map = {}
  for (const game of games) {
    for (const card of Object.values(game.myCards ?? {})) {
      const key = card.fullName
      map[key] ??= { fullName: key, name: key, ...Object.fromEntries(CARD_TOTALS.map(stat => [stat, 0])) }
      for (const stat of CARD_TOTALS) map[key][stat] += card[stat] ?? 0
    }
  }
  return Object.values(map)
}

export function aggregateMulliganSentBack(games) {
  const map = {}
  for (const game of games) {
    const handCounts = countByName(game.mulligan?.openingHand ?? [])
    const sentBackCounts = countByName(game.mulligan?.sentBack ?? [])
    for (const [key, inHand] of Object.entries(handCounts)) {
      if (!map[key]) map[key] = { fullName: key, sentBackCount: 0, keptCount: 0, openingHandCount: 0 }
      map[key].openingHandCount++
      if ((sentBackCounts[key] ?? 0) >= inHand) map[key].sentBackCount++
      else map[key].keptCount++
    }
  }
  return Object.values(map)
}

// Cross-tabs each card's mulligan-keep status (kept in opening hand vs sent to bottom)
// against the game outcome, so we can compare win rate when a card is kept vs mulliganed.
// Counts games, not copies: a game where 2 copies of a card were kept counts once
// toward "kept" (not twice), and a game where one copy was kept while another copy
// of the same card was sent back counts once toward each side — genuinely mixed
// evidence, not double-counted evidence.
export function aggregateMulliganWinRates(games) {
  const map = {}
  const bump = (key, status, won) => {
    if (!map[key]) map[key] = { fullName: key, keptWins: 0, keptLosses: 0, sentWins: 0, sentLosses: 0 }
    if (status === 'kept') won ? map[key].keptWins++ : map[key].keptLosses++
    else won ? map[key].sentWins++ : map[key].sentLosses++
  }
  for (const game of games) {
    for (const name of new Set((game.mulligan?.kept ?? []).map(cardKey))) bump(name, 'kept', game.won)
    for (const name of new Set((game.mulligan?.sentBack ?? []).map(cardKey))) bump(name, 'sent', game.won)
  }
  return Object.values(map)
}

// aggregateMulliganWinRates as whole-number win rates by card name, for the
// Card Impact table's "Kept % / Sent %" column. A side never taken is null.
export function mulliganRatesByCard(games) {
  const byCard = {}
  for (const m of aggregateMulliganWinRates(games)) {
    const keptTotal = m.keptWins + m.keptLosses
    const sentTotal = m.sentWins + m.sentLosses
    if (keptTotal === 0 && sentTotal === 0) continue
    byCard[m.fullName] = {
      keptPct: keptTotal > 0 ? Math.round((m.keptWins / keptTotal) * 100) : null,
      sentPct: sentTotal > 0 ? Math.round((m.sentWins / sentTotal) * 100) : null,
      keptTotal,
      sentTotal,
    }
  }
  return byCard
}

// For games where 2+ copies of a card were in the opening hand, breaks down what
// happened to them: kept all, split (kept some/sent some), or sent all back — each
// with its own win count, so multi-copy mulligan decisions can be compared by outcome.
export function aggregateMultiCopyMulligan(games) {
  const map = {}
  for (const game of games) {
    const handCounts = countByName(game.mulligan?.openingHand ?? [])
    const sentCounts = countByName(game.mulligan?.sentBack ?? [])
    for (const [key, inHand] of Object.entries(handCounts)) {
      if (inHand < 2) continue
      if (!map[key]) {
        map[key] = {
          fullName: key, games: 0,
          keptAll: 0, keptAllWins: 0,
          split: 0, splitWins: 0,
          sentAll: 0, sentAllWins: 0,
        }
      }
      const sent = sentCounts[key] ?? 0
      const bucket = sent === 0 ? 'keptAll' : sent === inHand ? 'sentAll' : 'split'
      map[key].games++
      map[key][bucket]++
      if (game.won) map[key][`${bucket}Wins`]++
    }
  }
  return Object.values(map)
}

