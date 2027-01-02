import { VercelRequest, VercelResponse } from '@vercel/node'
import { requireSession } from './requireAdmin.js'
import { firstValue } from './request.js'
import { FIRST_SEASON_START, OFF_ARCHIVE, championshipOf, qualifierOf, qualificationsOf, tiedLineOf, type Championship, type Qualifier } from './qualifications.js'
import { eliminationPhaseName } from './tournamentImport.js'
import {
  getPlayerHistory,
  getHeadToHead,
  searchPlayers,
  getPairingBadges,
  listEvents,
  getWinners,
  getEventByRphId,
  getEventStandings,
  getEventMatches,
  getEventAllMatches,
  getEventPlayerMatches,
  getPlayerMatches,
  listDisqualifications,
  listEventsSince,
  listStandingsThrough,
  listStandingsLevelWith,
  listEventPlayers,
  getMajorParents,
} from './tournamentHistorySupabase.js'
import { getTopRatings, searchRatings, getPlayerRating, listRatingHistories } from './tournamentHistoryRatings.js'
import { ratingBefore } from './glicko.js'
import { listTeams, listAllMembers, listTeamsForPlayer } from './teamsSupabase.js'
import { teamsAtArchivedEvent } from './teams.js'
import { PUBLIC_CACHE, SEARCH_CACHE, SEARCH_MIN_CHARS, PLAYER_CACHE_TAG, TEAMS_CACHE_TAG, eventCacheTag, fail } from './tournamentHistoryHttp.js'
import {
  ID_RE,
  parseCsv,
  eventShape,
  matchShape,
  standingShape,
  playerEventShape,
  playerHistoryEventShape,
  playerHistoryTotals,
  headToHeadMatchShape,
  metRecordOf,
  ratingRow,
  disqualifiedEventsByPlayer,
} from './tournamentHistoryShapes.js'

// The archive reads of api/tournament-history.ts. All public and edge-cached
// (the data only changes on an admin write, which purges by tag), except
// `pairing-badges`, which needs a session.

export async function handlePlayerHistory(req: VercelRequest, res: VercelResponse) {
  const playerId = firstValue(req.query.playerId)
  if (!playerId) return res.status(400).json({ error: 'Missing playerId' })

  try {
    const [rows, parents, rating] = await Promise.all([
      getPlayerHistory(playerId),
      getMajorParents(),
      getPlayerRating(playerId),
    ])
    const events = rows.map((r: any) => playerHistoryEventShape(r, parents))
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({
      playerId,
      playerName: rows[0]?.player_name ?? null,
      events,
      ...playerHistoryTotals(events),
      rating,
    })
  } catch (err) {
    return fail(res, 'player-history', err, 'Failed to load player history')
  }
}

export async function handleHeadToHead(req: VercelRequest, res: VercelResponse) {
  const playerA = firstValue(req.query.playerA)
  const playerB = firstValue(req.query.playerB)
  if (!playerA || !playerB) return res.status(400).json({ error: 'playerA and playerB are required' })

  try {
    const matches = (await getHeadToHead(playerA, playerB)).map(headToHeadMatchShape)
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({ playerAId: playerA, playerBId: playerB, matches, metRecord: metRecordOf(matches, playerA, playerB) })
  } catch (err) {
    return fail(res, 'head-to-head', err, 'Failed to load head-to-head history')
  }
}

export async function handleSearchPlayers(req: VercelRequest, res: VercelResponse) {
  const q = firstValue(req.query.q)
  if (!q || q.trim().length < SEARCH_MIN_CHARS) return res.status(200).json({ players: [] })

  try {
    const players = await searchPlayers(q.trim())
    res.setHeader('Cache-Control', SEARCH_CACHE)
    return res.status(200).json({ players })
  } catch (err) {
    return fail(res, 'search-players', err, 'Failed to search players')
  }
}

export async function handleEvents(_req: VercelRequest, res: VercelResponse) {
  try {
    const [rows, winners] = await Promise.all([listEvents(), getWinners()])
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({
      events: rows.map((r: any) => ({ ...eventShape(r), winner: winners.get(r.id) ?? null })),
    })
  } catch (err) {
    return fail(res, 'events', err, 'Failed to load events')
  }
}

export async function handleEvent(req: VercelRequest, res: VercelResponse) {
  const eventId = firstValue(req.query.eventId)
  if (!eventId || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    const phase = eliminationPhaseName(row.raw_event_details)
    const [standings, bracketRows, teams, members] = await Promise.all([
      getEventStandings(row.id),
      phase ? getEventMatches(row.id, phase) : Promise.resolve([]),
      listTeams(),
      listAllMembers(),
    ])
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    // Purged by an ink-pair upload for this event and by any team write.
    res.setHeader('Vercel-Cache-Tag', `${eventCacheTag(eventId)},${TEAMS_CACHE_TAG}`)
    return res.status(200).json({
      event: { ...eventShape(row), tiedLine: tiedLineOf({ ...row, timezone: row.raw_event_details?.timezone ?? null }) },
      teams: teamsAtArchivedEvent(teams, members, standings, row.event_date),
      standings: standings.map(standingShape),
      bracket: bracketRows.map((m: any) => matchShape(m, eventId)),
    })
  } catch (err) {
    return fail(res, 'event', err, 'Failed to load event')
  }
}

export async function handleEventMatches(req: VercelRequest, res: VercelResponse) {
  const eventId = firstValue(req.query.eventId)
  if (!eventId || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    const rows = await getEventAllMatches(row.id)
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    res.setHeader('Vercel-Cache-Tag', eventCacheTag(eventId))
    return res.status(200).json({ matches: rows.map((m: any) => matchShape(m, eventId)) })
  } catch (err) {
    return fail(res, 'event-matches', err, 'Failed to load event matches')
  }
}

export async function handleEventPlayer(req: VercelRequest, res: VercelResponse) {
  const eventId = firstValue(req.query.eventId)
  const playerId = firstValue(req.query.playerId)
  if (!eventId || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  if (!playerId || !ID_RE.test(playerId)) return res.status(400).json({ error: 'Invalid playerId' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    const rows = await getEventPlayerMatches(row.id, playerId)
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({ matches: rows.map((m: any) => matchShape(m, eventId)) })
  } catch (err) {
    return fail(res, 'event-player', err, 'Failed to load player matches')
  }
}

export async function handlePlayer(req: VercelRequest, res: VercelResponse) {
  const playerId = firstValue(req.query.playerId)
  if (!playerId || !ID_RE.test(playerId)) return res.status(400).json({ error: 'Invalid playerId' })
  try {
    const [history, matchRows, rating, teamRows] = await Promise.all([
      getPlayerHistory(playerId),
      getPlayerMatches(playerId),
      getPlayerRating(playerId),
      listTeamsForPlayer(playerId),
    ])
    if (history.length === 0) return res.status(404).json({ error: 'Player not found' })
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    // Team badges: purged by every team write; Best Ofs: by a Best Of toggle.
    res.setHeader('Vercel-Cache-Tag', `${TEAMS_CACHE_TAG},${PLAYER_CACHE_TAG}`)
    return res.status(200).json({
      playerId,
      playerName: history[0].player_name, // getPlayerHistory sorts newest first
      // Play Hub names are per registration: every other name used, newest first.
      otherNames: [...new Set(history.map((r: any) => r.player_name))].slice(1),
      events: history.map(playerEventShape),
      matches: matchRows.map((m: any) => matchShape(m, m.event?.rph_event_id ?? null)),
      rating,
      teams: teamRows
        .filter((t) => t.team)
        .map((t) => ({
          slug: t.team!.slug,
          name: t.team!.name,
          joinedOn: t.joined_on,
          leftOn: t.left_on,
          disbandedOn: t.team!.disbanded_on,
        })),
    })
  } catch (err) {
    return fail(res, 'player', err, 'Failed to load player')
  }
}

// ponytail: supabase-js caps a request at 1,000 rows; page with .range() once
// established players near that (907 in Dec 2026).
const RATINGS_LIMIT = 1000

// The leaderboard: every established player, each with the change from their
// previous rated event. The page shows the top 100; `?q=` searches every rated
// player by name, provisional ones included, and the page takes the rank of
// an established one from the leaderboard.
export async function handleRatings(req: VercelRequest, res: VercelResponse) {
  const q = firstValue(req.query.q)?.trim()
  try {
    if (q !== undefined) {
      if (q.length < SEARCH_MIN_CHARS) return res.status(200).json({ players: [] })
      const rows = await searchRatings(q)
      res.setHeader('Cache-Control', SEARCH_CACHE)
      return res.status(200).json({ players: rows.map(ratingRow) })
    }
    const rows = await getTopRatings(RATINGS_LIMIT)
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({
      updatedAt: rows[0]?.updated_at ?? null,
      players: rows.map((r: any, i: number) => ({ rank: i + 1, ...ratingRow(r) })),
    })
  } catch (err) {
    return fail(res, 'ratings', err, 'Failed to load ratings')
  }
}

const MAX_RATING_IDS = 500

// { ratings: { [playerId]: { rating, rd } } }: each given player's rating as it
// stood going into an event on `date`. Players with no earlier event are left out.
export async function handleRatingsBefore(req: VercelRequest, res: VercelResponse) {
  const playerIds = parseCsv(firstValue(req.query.playerIds))
  const date = firstValue(req.query.date)
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return res.status(400).json({ error: 'date (YYYY-MM-DD) is required' })
  }
  if (!playerIds.length || playerIds.length > MAX_RATING_IDS || !playerIds.every((id) => ID_RE.test(id))) {
    return res.status(400).json({ error: `playerIds must be 1 to ${MAX_RATING_IDS} player ids` })
  }
  try {
    const rows = await listRatingHistories(playerIds)
    const ratings = Object.fromEntries(rows.map((r: any) => [r.player_id, ratingBefore(r.history, date)]).filter(([, r]) => r))
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    return res.status(200).json({ ratings })
  } catch (err) {
    return fail(res, 'ratings-before', err, 'Failed to load ratings')
  }
}

// Each disqualified player's id and the events they were disqualified from
// (`players`), for the DQ tag beside a player on the live pages, and every
// disqualification with its names (`list`), for /results/disqualifications.
// Purged by a mark through the `player` tag.
export async function handleDisqualifiedPlayers(_req: VercelRequest, res: VercelResponse) {
  try {
    const list = await listDisqualifications()
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    res.setHeader('Vercel-Cache-Tag', PLAYER_CACHE_TAG)
    return res.status(200).json({ players: disqualifiedEventsByPlayer(list), list })
  } catch (err) {
    return fail(res, 'disqualified-players', err, 'Failed to load disqualified players')
  }
}

// Every championship and Worlds invite the archive's events earned
// (api/_lib/qualifications.ts classifies each event, so an import adds its
// invites with no other step), for the badges beside a player and
// /results/qualifications; and `played`, everyone who played a region's
// championship the archive holds ({ playerId, eventId, region, year }), for
// the same badges. A disqualification mark purges it with the `player` tag.
export async function handleQualifications(_req: VercelRequest, res: VercelResponse) {
  try {
    const events = await listEventsSince(FIRST_SEASON_START)
    const qualifiers = events.map(qualifierOf).filter((q): q is Qualifier => q !== null)
    const top = qualifiers.length ? await listStandingsThrough(qualifiers.map((q) => q.eventId), Math.max(...qualifiers.map((q) => q.top))) : []
    const championships = new Map(events.map(championshipOf).filter((c): c is Championship => c !== null).map((c) => [c.eventId, c]))
    const players = championships.size ? await listEventPlayers([...championships.keys()]) : []
    const played = players.map((p) => ({ playerId: p.rph_player_id, ...championships.get(p.event.rph_event_id)! }))
    const earned = await Promise.all(qualifiers.map(async (q) => {
      const standings = top.filter((s) => s.event.rph_event_id === q.eventId)
      const line = q.ties ? standings.find((s) => s.rank === q.top)?.match_points : undefined
      const level = line === undefined ? [] : await listStandingsLevelWith(q.eventId, q.top, line)
      return qualificationsOf(q, [...standings, ...level])
    }))
    const archived = new Set(events.map((e) => e.rph_event_id))
    const offArchive = OFF_ARCHIVE.filter((q) => !q.until || !archived.has(q.until)).map(({ until: _until, ...q }) => q)
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    res.setHeader('Vercel-Cache-Tag', PLAYER_CACHE_TAG)
    return res.status(200).json({ qualifications: [...earned.flat(), ...offArchive], played })
  } catch (err) {
    return fail(res, 'qualifications', err, 'Failed to load qualifications')
  }
}

const MAX_BADGE_LIST_SIZE = 500

export async function handlePairingBadges(req: VercelRequest, res: VercelResponse) {
  const userId = await requireSession(req, res)
  if (!userId) return

  const playerIds = [...new Set(parseCsv(firstValue(req.query.playerIds)))]
  const pairKeys = [...new Set(parseCsv(firstValue(req.query.pairKeys)))]
  const excludeEventId = firstValue(req.query.excludeEventId) || undefined

  if (playerIds.length === 0 && pairKeys.length === 0) {
    return res.status(400).json({ error: 'playerIds or pairKeys is required' })
  }
  if (playerIds.length > MAX_BADGE_LIST_SIZE || pairKeys.length > MAX_BADGE_LIST_SIZE) {
    return res.status(400).json({ error: `Too many ids/keys — max ${MAX_BADGE_LIST_SIZE} each` })
  }

  try {
    const badges = await getPairingBadges(playerIds, pairKeys, excludeEventId)
    return res.status(200).json(badges)
  } catch (err) {
    return fail(res, 'pairing-badges', err, 'Failed to load pairing badges')
  }
}
