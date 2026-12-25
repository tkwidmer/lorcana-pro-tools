import { aggregateArchetypes, metaShare, topSignatureCards } from './metaSynthesis'
import { matchupKey, resolveColors } from './inkColors'
import { shrinkWR, wilsonInterval } from './practiceSim'
import { computeCardImpact } from './cardImpact'
import { enrichGame, aggregateMulliganWinRates } from './analyticsAggregation'
import { MIN_MATCHUP_GAMES } from './deckDoctor'

// Pure helpers behind /matchup-playbook: one sheet per opposing ink pair for
// one of the player's decks. Nothing here is a new statistic; it joins what
// Winrate Matrix, Practice Plan, Meta Synthesis and Analytics already
// compute. Sheets key on ink pairs (what a gamelog knows about an opponent)
// and list the duels.ink archetypes inside each pair.

// An ink pair under this share of the field gets no sheet unless the player
// has MIN_MATCHUP_GAMES against it.
export const MIN_FIELD_SHARE = 3

// The deck's record against each opposing ink pair from match-history rows,
// split by who went first. Draws and abandoned games are left out.
export function personalRecords(games) {
  const out = new Map()
  for (const g of games) {
    if (g.result !== 'win' && g.result !== 'loss') continue
    const opp = g.opp_deck_colors ? resolveColors([g.opp_deck_colors]) : []
    if (opp.length !== 2) continue
    const k = matchupKey(opp)
    const r = out.get(k) ?? { games: 0, wins: 0, play: { games: 0, wins: 0 }, draw: { games: 0, wins: 0 } }
    const won = g.result === 'win'
    r.games += 1
    if (won) r.wins += 1
    const side = g.went_first === true ? r.play : g.went_first === false ? r.draw : null
    if (side) { side.games += 1; if (won) side.wins += 1 }
    out.set(k, r)
  }
  return out
}

// Each two-ink pair's share of decks in the field, in percent.
export function fieldShares(stats) {
  const pairs = (stats?.colorPairs ?? []).filter((cp) => cp.colors?.length === 2)
  const total = pairs.reduce((s, cp) => s + (cp.games ?? 0), 0)
  return new Map(pairs.map((cp) => [matchupKey(cp.colors), total > 0 ? ((cp.games ?? 0) / total) * 100 : 0]))
}

// The most-played archetypes of one ink pair, each with the cards that lift
// its win rate most (topSignatureCards): what to expect across the table.
export function opposingArchetypes(stats, oppKey, { limit = 2, cards = 4, resolveName } = {}) {
  return aggregateArchetypes(stats?.profiles)
    .filter((a) => matchupKey(a.colors) === oppKey)
    .sort((a, b) => b.gamesPlayed - a.gamesPlayed)
    .slice(0, limit)
    .map((a) => ({
      key: a.key,
      name: a.name,
      winRate: a.winRate,
      share: metaShare(a.gamesPlayed, stats?.activity?.totalGames ?? 0),
      threats: topSignatureCards(stats, a.key, { limit: cards, resolveName }),
    }))
}

// The player's best and worst cards by WAR in one matchup's imported
// gamelogs, each with its record when kept in the opening hand and when sent
// back. `lowSample` is computeCardImpact's own flag (under 5 games with or
// without the card).
export function keyCards(gamelogs, { deckVersions = null, limit = 3 } = {}) {
  const games = gamelogs.flatMap((g) => enrichGame(g) ?? [])
  const mulligan = new Map(aggregateMulliganWinRates(games).map((m) => [m.fullName, m]))
  const rows = computeCardImpact(games, { deckVersions }).results
    .filter((c) => c.war != null)
    .map((c) => {
      const m = mulligan.get(c.name)
      return {
        name: c.name, war: c.war, winRateWith: c.winRateWith, gamesWith: c.gamesWith, lowSample: c.lowSample,
        kept: { wins: m?.keptWins ?? 0, losses: m?.keptLosses ?? 0 },
        sent: { wins: m?.sentWins ?? 0, losses: m?.sentLosses ?? 0 },
      }
    })
  return {
    games: games.length,
    best: rows.filter((c) => c.war > 0).slice(0, limit),
    worst: rows.filter((c) => c.war < 0).slice(-limit).reverse(),
  }
}

// One sheet per opposing ink pair, most common first. `field` is the public
// record of the player's archetype (or ink pair) against each opposing pair,
// as deckDoctor's archetypeVsColorPairs()/colorPairField() return it;
// `deckGames` are the deck's match-history rows and `gamelogs` its imported
// gamelogs. `estimate` is the player's win rate shrunk toward the field's,
// `range` the Wilson 95% interval of their own record; both are null without
// games of their own, and `thin` marks a record too small to lean on.
export function buildPlaybook({ stats, field, deckGames = [], gamelogs = [], deckVersions = null, resolveName } = {}) {
  const shares = fieldShares(stats)
  const records = personalRecords(deckGames)
  const logsByOpp = new Map()
  for (const g of gamelogs) {
    const k = matchupKey(g.oppInkCombo ?? [])
    logsByOpp.set(k, [...(logsByOpp.get(k) ?? []), g])
  }
  return [...new Set([...shares.keys(), ...records.keys()])]
    .map((oppKey) => {
      const record = records.get(oppKey) ?? null
      const pub = field?.get(oppKey) ?? null
      const publicWinRate = pub?.winRate ?? null
      const share = shares.get(oppKey) ?? 0
      const n = record?.games ?? 0
      return {
        oppKey,
        oppColors: oppKey.split('+'),
        share,
        common: share >= MIN_FIELD_SHARE || n >= MIN_MATCHUP_GAMES,
        publicWinRate,
        publicGames: pub?.games ?? null,
        record,
        estimate: n > 0 ? shrinkWR(record.wins, n, publicWinRate) * 100 : null,
        range: n > 0 ? wilsonInterval(record.wins, n).map((x) => x * 100) : null,
        thin: n < MIN_MATCHUP_GAMES,
        archetypes: opposingArchetypes(stats, oppKey, { resolveName }),
        cards: keyCards(logsByOpp.get(oppKey) ?? [], { deckVersions }),
      }
    })
    .sort((a, b) => b.share - a.share || (b.record?.games ?? 0) - (a.record?.games ?? 0))
}

// Game-plan notes, one per deck and opposing ink pair (`matchup_playbook_notes`).
export const NOTE_MAX = 4000
export const noteKey = (deckKey, oppKey) => `${deckKey}|${oppKey}`
export function notesByKey(rows) {
  return Object.fromEntries(rows.map((r) => [noteKey(r.deck_key, r.opp_key), r.note]))
}
