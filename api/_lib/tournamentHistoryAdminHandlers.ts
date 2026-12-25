import { VercelRequest, VercelResponse } from '@vercel/node'
import { dangerouslyDeleteByTag } from '@vercel/functions'
import { isCronRequest, requireAdmin } from './requireAdmin.js'
import {
  fetchEventDetailsServer,
  deriveTournamentStructure,
  deriveEventTier,
  fetchFinalStandings,
  fetchAllRoundMatchesServer,
  eventDateOf,
  dayTwoPlayerIds,
  standingRowsOf,
  inkRowsOf,
  matchRowsOf,
} from './tournamentImport.js'
import { pairLastRounds, bestOfWinnerIds } from './bestOf.js'
import { matchDeckInks } from './deckInks.js'
import { discoverCandidateEvents, filterRealCandidates } from './tournamentDiscovery.js'
import { listRecentImports, getAllImportedEventIds, getEventByRphId, getEventStandings, getEventAllMatches } from './tournamentHistorySupabase.js'
import {
  upsertEvent,
  upsertStandings,
  upsertMatches,
  setBestOfWinners,
  setBestOfPrizing,
  setStandingDisqualified,
  setStandingInks,
} from './tournamentHistoryWrites.js'
import { recomputeRatings } from './tournamentHistoryRatings.js'
import { PLAYER_CACHE_TAG, eventCacheTag, fail } from './tournamentHistoryHttp.js'
import { ID_RE, extractEventId } from './tournamentHistoryShapes.js'

// The admin side of api/tournament-history.ts: the import, the marks on an
// archived event and the import page's lists. Each handler runs requireAdmin
// before it reads the request; `recompute-ratings` also takes the
// CRON_SECRET bearer.

// Stores the event's Best Of winners from what the archive holds (ink pairs,
// matches) and Play Hub's standings of each round a pair went out in.
async function refreshBestOf(eventDbId: string, eventDetails: any) {
  const [standings, matches] = await Promise.all([getEventStandings(eventDbId), getEventAllMatches(eventDbId)])
  const lastRounds = pairLastRounds(standings, matches)
  const roundIds = new Map<number, string>(
    (eventDetails?.tournament_phases ?? []).flatMap((p: any) => (p.rounds ?? []).map((r: any) => [r.round_number, String(r.id)]))
  )
  const roundStandings = new Map<number, any[]>()
  await Promise.all([...new Set(lastRounds.values())].map(async (n) => roundStandings.set(n, await fetchFinalStandings(roundIds.get(n)!))))
  await setBestOfWinners(eventDbId, bestOfWinnerIds(standings, lastRounds, roundStandings))
}

export async function handleImport(req: VercelRequest, res: VercelResponse) {
  const userId = await requireAdmin(req, res)
  if (!userId) return

  const { eventUrl, eventId: eventIdInput } = req.body ?? {}
  const rawInput = eventUrl ?? eventIdInput
  if (!rawInput || typeof rawInput !== 'string') {
    return res.status(400).json({ error: 'eventUrl (or eventId) is required' })
  }
  const eventId = extractEventId(rawInput)
  if (!eventId || !ID_RE.test(eventId)) {
    return res.status(400).json({ error: 'Invalid event URL. Format: https://tcg.ravensburgerplay.com/events/12345' })
  }

  let eventDetails: any
  try {
    eventDetails = await fetchEventDetailsServer(eventId)
  } catch (err) {
    console.error('tournament-history import: event fetch failed:', err instanceof Error ? err.message : err)
    return res.status(502).json({ error: 'Failed to fetch event from Ravensburger Play Hub' })
  }

  const structure = deriveTournamentStructure(eventDetails)
  if (!structure.finalRoundId) {
    return res.status(400).json({ error: 'This event has no completed round with generated standings yet' })
  }
  const { templateId, tier } = deriveEventTier(eventDetails)

  try {
    const [standingsRaw, matches] = await Promise.all([
      fetchFinalStandings(structure.finalRoundId),
      fetchAllRoundMatchesServer(eventDetails),
    ])

    const dbEventId = await upsertEvent({
      rphEventId: eventId,
      eventName: structure.eventName,
      eventUrl: rawInput.startsWith('http') ? rawInput : `https://tcg.ravensburgerplay.com/events/${eventId}`,
      storeName: structure.storeName,
      gameplayFormat: structure.gameplayFormat,
      topCutSize: structure.topCutSize,
      totalSwissRounds: structure.totalSwissRounds,
      hasElimination: structure.hasElimination,
      startingPlayerCount: structure.startingPlayerCount,
      eventDate: eventDateOf(eventDetails),
      rawEventDetails: eventDetails,
      importedBy: userId,
      eventConfigurationTemplate: templateId,
      eventTier: tier,
    })

    const dayTwoPlayers = dayTwoPlayerIds(eventDetails, matches, structure.startingPlayerCount)
    const standingsImported = await upsertStandings(dbEventId, standingRowsOf(standingsRaw, structure, dayTwoPlayers))
    const inkRows = inkRowsOf(standingsRaw, matches)
    await setStandingInks(dbEventId, inkRows)
    const matchesImported = await upsertMatches(dbEventId, matchRowsOf(matches))
    await refreshBestOf(dbEventId, eventDetails)

    return res.status(200).json({
      ok: true,
      eventId,
      eventName: structure.eventName,
      eventTier: tier,
      standingsImported,
      matchesImported,
      inksImported: inkRows.length,
      roundsImported: new Set(matches.map((m: any) => m.round_number)).size,
    })
  } catch (err) {
    return fail(res, 'import', err, 'Failed to store imported tournament data')
  }
}

// Rebuilds every rating. The nightly workflow (.github/workflows/
// ratings-recompute.yml) sends the CRON_SECRET bearer; the admin import
// page sends an admin session.
export async function handleRecomputeRatings(req: VercelRequest, res: VercelResponse) {
  if (!isCronRequest(req) && !(await requireAdmin(req, res))) return

  const started = Date.now()
  try {
    const players = await recomputeRatings()
    return res.status(200).json({ players, elapsedMs: Date.now() - started })
  } catch (err) {
    return fail(res, 'recompute-ratings', err, 'Failed to recompute ratings')
  }
}

// Admin upload of an inkdecks.com decklist export for one archived event:
// each deck's author is matched to a standing by exact name (deckInks.ts) and
// that standing's ink pair is set. Returns what was set and what was not, so
// the admin can see which authors need a second look.
export async function handleInkPairs(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return
  const { eventId, decks } = req.body ?? {}
  if (typeof eventId !== 'string' || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  if (!Array.isArray(decks) || decks.length === 0) return res.status(400).json({ error: 'decks must be a non-empty array' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    const match = matchDeckInks(await getEventStandings(row.id), decks)
    await setStandingInks(row.id, match.updates)
    await refreshBestOf(row.id, row.raw_event_details)
    // Delete, not invalidate: invalidate would serve the stale copy once more.
    await dangerouslyDeleteByTag([eventCacheTag(eventId), PLAYER_CACHE_TAG])
    return res.status(200).json(match)
  } catch (err) {
    return fail(res, 'ink-pairs', err, 'Failed to save ink pairs')
  }
}

export async function handleBestOfPrizing(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return
  const { eventId, on } = req.body ?? {}
  if (typeof eventId !== 'string' || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  if (typeof on !== 'boolean') return res.status(400).json({ error: 'on must be a boolean' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    await setBestOfPrizing(row.id, on)
    await dangerouslyDeleteByTag([eventCacheTag(eventId), PLAYER_CACHE_TAG])
    return res.status(200).json({ bestOfPrizing: on })
  } catch (err) {
    return fail(res, 'best-of-prizing', err, 'Failed to save Best Of prizing')
  }
}

// Mark or unmark a player as disqualified from an archived event.
export async function handleDisqualify(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return
  const { eventId, playerId, on } = req.body ?? {}
  if (typeof eventId !== 'string' || !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
  if (typeof playerId !== 'string' || !ID_RE.test(playerId)) return res.status(400).json({ error: 'Invalid playerId' })
  if (typeof on !== 'boolean') return res.status(400).json({ error: 'on must be a boolean' })
  try {
    const row = await getEventByRphId(eventId)
    if (!row) return res.status(404).json({ error: 'Event not found' })
    if (!(await setStandingDisqualified(row.id, playerId, on))) return res.status(404).json({ error: 'Player not in this event' })
    await dangerouslyDeleteByTag([eventCacheTag(eventId), PLAYER_CACHE_TAG])
    return res.status(200).json({ disqualified: on })
  } catch (err) {
    return fail(res, 'disqualify', err, 'Failed to save disqualification')
  }
}

export async function handleRecentImports(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return

  try {
    const rows = await listRecentImports(20)
    return res.status(200).json({
      events: rows.map((r: any) => ({
        eventId: r.rph_event_id,
        eventName: r.event_name,
        eventDate: r.event_date,
        storeName: r.store_name,
        importedAt: r.imported_at,
        updatedAt: r.updated_at,
      })),
    })
  } catch (err) {
    return fail(res, 'recent-imports', err, 'Failed to load recent imports')
  }
}

export async function handleSuggestedImports(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return

  try {
    const [candidates, importedIds] = await Promise.all([discoverCandidateEvents(), getAllImportedEventIds()])

    const suggestions = filterRealCandidates(candidates)
      .filter((e) => !importedIds.has(String(e.id)))
      .sort((a, b) => new Date(b.start_datetime ?? 0).getTime() - new Date(a.start_datetime ?? 0).getTime())
      .map((e) => ({
        eventId: String(e.id),
        eventName: e.name,
        label: e.label,
        eventUrl: `https://tcg.ravensburgerplay.com/events/${e.id}`,
        storeName: e.store?.name ?? null,
        startDatetime: e.start_datetime,
        startingPlayerCount: e.starting_player_count,
      }))

    // Cached briefly at the edge — this fans out to ~18 Ravensburger requests
    // per call, no need to re-run that on every page focus.
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900')
    return res.status(200).json({ suggestions })
  } catch (err) {
    return fail(res, 'suggested-imports', err, 'Failed to discover suggested events from Ravensburger Play Hub', 502)
  }
}
