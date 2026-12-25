// Meta Synthesis's trend charts: the play rate and win rate, week by week,
// of the archetypes most played in the latest week.

import { aggregateArchetypes, metaShare, topPlayedArchetypes } from './metaSynthesis'

// `weekStats` is an oldest-first array of /api/stats/meta responses, one per
// week. Returns one series per tracked archetype for each chart, or null
// when the latest week has no archetypes.
export function archetypeTrendSeries(weekStats, { limit = 3 } = {}) {
  const trackedKeys = topPlayedArchetypes(weekStats[weekStats.length - 1], { limit }).map(a => a.key)
  if (trackedKeys.length === 0) return null

  const byWeek = weekStats.map(ws => new Map(aggregateArchetypes(ws?.profiles).map(a => [a.key, a])))
  // An archetype is named as in the latest week it appears.
  const nameOf = key => byWeek.findLast(week => week.has(key))?.get(key).name ?? key

  const metaShareSeries = trackedKeys.map(key => ({
    key,
    name: nameOf(key),
    values: weekStats.map((ws, i) => {
      const found = byWeek[i].get(key)
      return found ? metaShare(found.gamesPlayed, ws?.activity?.totalGames ?? 0) : 0
    }),
  }))

  // A week where the archetype wasn't played has no win rate: carry the
  // last known value forward (50 before its first week) instead of dropping
  // to 0%, which would read as "lost every game that week".
  const winRateSeries = trackedKeys.map(key => {
    let lastKnown = null
    const values = byWeek.map(week => {
      const found = week.get(key)
      if (found) lastKnown = found.winRate
      return lastKnown ?? 50
    })
    return { key, name: nameOf(key), values }
  })

  return { metaShareSeries, winRateSeries }
}
