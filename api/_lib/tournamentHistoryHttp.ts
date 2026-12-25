import { VercelRequest, VercelResponse } from '@vercel/node'

// What the api/tournament-history.ts endpoints share: the edge-cache headers
// and tags, and the error answer.

export type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>

export const PUBLIC_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600'
export const SEARCH_CACHE = 'public, s-maxage=60, stale-while-revalidate=300'
export const SEARCH_MIN_CHARS = 3

// Tags the edge-cached `event` read so an admin write can purge it.
export const eventCacheTag = (eventId: string) => `event-${eventId}`
export const TEAMS_CACHE_TAG = 'teams'
// Tags every `player` read: a Best Of toggle changes the counts of everyone at the event.
export const PLAYER_CACHE_TAG = 'player'

// Logs the cause server-side and answers with a fixed message, so the
// response never carries the underlying error.
export function fail(res: VercelResponse, endpoint: string, err: unknown, message: string, status = 500) {
  console.error(`tournament-history ${endpoint} failed:`, err instanceof Error ? err.message : err)
  return res.status(status).json({ error: message })
}
