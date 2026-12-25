// Rows for the Analytics Card Stats and Challenge Stats tables, from enriched
// games (analyticsAggregation's enrichGame: myCards, mulligan, challenges with isMe).

import { aggregateMyCards, aggregateMulliganSentBack, aggregateMultiCopyMulligan } from './analyticsAggregation'

// What one of each effect is worth in a card's score.
const EFFECT_WEIGHTS = {
  effectDraws: 2, oppForcedDiscards: 1.5, extraInks: 1, effectRemovals: 2,
  exerts: 1.5, cardsRecovered: 1.5, statModifiers: 1,
}
const IMPACT_WEIGHTS = {
  loreGained: 1, ...EFFECT_WEIGHTS,
  sings: 1.5, oppRestrictions: 2, oppLoreLoss: 2, damageHealed: 0.5, infoGained: 0.5,
}
const KILL_WEIGHT = 2
const SURVIVED_WEIGHT = 0.5
const IMPACT_MIN_PLAYS = 3

const weighted = (card, weights) => Object.entries(weights).reduce((s, [stat, w]) => s + card[stat] * w, 0)

const top = (rows, stat, limit = 8) => rows.filter(r => r[stat] > 0).sort((a, b) => b[stat] - a[stat]).slice(0, limit)

// The top-8 lists of the Card Stats section, plus the ten cards most often
// opened with two or more copies.
export function cardStatLists(games) {
  const cards = aggregateMyCards(games)
  const mulligans = aggregateMulliganSentBack(games)
  return {
    topPlayed: top(cards, 'playedCount'),
    topInked: top(cards, 'inkedCount'),
    topLore: top(cards, 'loreGained'),
    topSentBack: top(mulligans, 'sentBackCount'),
    topKept: top(mulligans, 'keptCount'),
    multiCopyMulligan: aggregateMultiCopyMulligan(games).sort((a, b) => b.games - a.games).slice(0, 10),
  }
}

// The ten cards with the most effect value (draws, discards, ink, removal,
// exerts, recovery, stat changes), highest first.
export function effectRows(games) {
  return aggregateMyCards(games)
    .filter(c => Object.keys(EFFECT_WEIGHTS).reduce((n, stat) => n + c[stat], 0) > 0)
    .sort((a, b) => weighted(b, EFFECT_WEIGHTS) - weighted(a, EFFECT_WEIGHTS))
    .slice(0, 10)
}

// Kills and survived challenges per attacker of mine.
function challengeRecord(games) {
  const byAttacker = {}
  for (const c of games.flatMap(g => (g.challenges ?? []).filter(c => c.isMe && c.attackerName))) {
    byAttacker[c.attackerName] ??= { kills: 0, survived: 0 }
    if (c.defenderBanished) byAttacker[c.attackerName].kills++
    if (!c.attackerBanished) byAttacker[c.attackerName].survived++
  }
  return byAttacker
}

// Cards played at least three times, scored by everything they did (lore,
// effects, kills, survived challenges). order 'desc' gives the eight highest,
// 'asc' the eight lowest; ties go to the card played more. Each row carries
// `impactScore` and `ch` ({ kills, survived }).
export function impactRows(games, order) {
  const record = challengeRecord(games)
  const direction = order === 'asc' ? 1 : -1
  return aggregateMyCards(games)
    .filter(c => c.playedCount >= IMPACT_MIN_PLAYS)
    .map(c => {
      const ch = record[c.fullName] ?? { kills: 0, survived: 0 }
      return { ...c, ch, impactScore: weighted(c, IMPACT_WEIGHTS) + ch.kills * KILL_WEIGHT + ch.survived * SURVIVED_WEIGHT }
    })
    .sort((a, b) => direction * (a.impactScore - b.impactScore) || b.playedCount - a.playedCount)
    .slice(0, 8)
}

const IMPACT_TAGS = [
  ['loreGained', 'lore'], ['effectDraws', 'draw'], ['oppForcedDiscards', 'discard'], ['extraInks', '+ink'],
  ['effectRemovals', 'remove'], ['exerts', 'exert'], ['cardsRecovered', 'recover'], ['statModifiers', 'stat mod'],
  ['kills', 'kills'], ['sings', 'sings'], ['oppRestrictions', 'lock'], ['oppLoreLoss', 'opp lore loss'],
  ['damageHealed', 'dmg healed'], ['infoGained', 'info gained'],
]

// "3 lore", "2 draw", … for every non-zero stat of an impactRows() row.
export function impactTags(row) {
  const stats = { ...row, kills: row.ch.kills }
  return IMPACT_TAGS.filter(([stat]) => stats[stat] > 0).map(([stat, label]) => `${stats[stat]} ${label}`)
}

// My attackers with two or more challenges: how often each survived, traded
// (both banished) or was banished without a kill. Most challenges first.
export function challengerRows(games) {
  const byName = {}
  for (const c of games.flatMap(g => (g.challenges ?? []).filter(c => c.isMe))) {
    if (!c.attackerName) continue
    const row = byName[c.attackerName] ??= { name: c.attackerName, challenged: 0, survived: 0, traded: 0, banishedNoKill: 0 }
    row.challenged++
    if (!c.attackerBanished) row.survived++
    else if (c.defenderBanished) row.traded++
    else row.banishedNoKill++
  }
  return Object.values(byName).filter(r => r.challenged >= 2).sort((a, b) => b.challenged - a.challenged)
}

// My characters challenged two or more times: hits survived, and whether a
// banish took one challenge or several. The hit count runs on across games
// and restarts after each banish. Most targeted first.
export function defenderRows(games) {
  const byName = {}
  const hits = {}
  for (const c of games.flatMap(g => (g.challenges ?? []).filter(c => !c.isMe))) {
    const name = c.defenderName
    if (!name) continue
    const row = byName[name] ??= { name, timesTargeted: 0, tanked: 0, killedInOne: 0, killedMultiple: 0 }
    row.timesTargeted++
    hits[name] = (hits[name] ?? 0) + 1
    if (!c.defenderBanished) row.tanked++
    else {
      if (hits[name] === 1) row.killedInOne++
      else row.killedMultiple++
      hits[name] = 0
    }
  }
  return Object.values(byName).filter(r => r.timesTargeted >= 2).sort((a, b) => b.timesTargeted - a.timesTargeted)
}
