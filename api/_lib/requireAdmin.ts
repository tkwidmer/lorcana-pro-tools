import { VercelRequest, VercelResponse } from '@vercel/node'
import type { User } from '@supabase/supabase-js'
import { getSupabaseServiceClient } from './discordSupabase.js'
import { firstValue } from './request.js'

// The server-side gates of the api/ routes: a verified Supabase session, the
// admin tier on top of one, and the CRON_SECRET bearer of the scheduled
// workflows. The tables these routes write have zero RLS policies (see
// supabase/migrations/008_tournament_history.sql), so only these checks stand
// between an arbitrary caller and the data.

// Verifies the caller's Supabase session JWT and returns its user. Writes 401
// and returns null without a Bearer header or when Supabase rejects the token.
// `logAs` names the route in the server log, so a bad
// SUPABASE_SERVICE_ROLE_KEY (wrong project, malformed value) can be told from
// an expired session; the token itself is never logged.
export async function requireUser(req: VercelRequest, res: VercelResponse, logAs?: string): Promise<User | null> {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer token' })
    return null
  }
  const { data, error } = await getSupabaseServiceClient().auth.getUser(auth.slice('Bearer '.length))
  if (error || !data.user) {
    if (logAs) console.error(`${logAs} getUser rejected token:`, error?.message ?? 'no user returned')
    res.status(401).json({ error: 'Invalid session' })
    return null
  }
  return data.user
}

// Any signed-in user: the id of the verified session. Used where a route
// only ever touches that user's own rows (duels-tokens, the Metafy status),
// and as abuse/cost control on `pairing-badges`.
export async function requireSession(req: VercelRequest, res: VercelResponse, logAs = 'requireSession'): Promise<string | null> {
  return (await requireUser(req, res, logAs))?.id ?? null
}

function readTier(userId: string) {
  return getSupabaseServiceClient().from('profiles').select('supporter_tier').eq('user_id', userId).maybeSingle()
}

// A signed-in user whose `profiles.supporter_tier` is 'admin'; 403 otherwise,
// a failed profile read included. The bootstrap admin-email fallback in
// supabase/migrations/002_admin.sql doesn't need to be replicated here — it
// only exists so the very first admin could grant themselves admin tier
// before any row had supporter_tier = 'admin'; by the time this route is
// used, that row already has the tier set, so the plain check covers them.
export async function requireAdmin(req: VercelRequest, res: VercelResponse): Promise<string | null> {
  const user = await requireUser(req, res, 'requireAdmin')
  if (!user) return null

  const { data: profile, error } = await readTier(user.id)
  if (error || profile?.supporter_tier !== 'admin') {
    res.status(403).json({ error: 'Admin access required' })
    return null
  }
  return user.id
}

// Resolves the caller's session and admin flag without deciding the outcome:
// the team endpoints choose between 401/403/409 themselves (canEditTeam in
// api/_lib/teams.ts). Writes 401 and returns null when there is no valid
// session.
export async function requireUserWithTier(
  req: VercelRequest,
  res: VercelResponse
): Promise<{ id: string; isAdmin: boolean } | null> {
  const user = await requireUser(req, res)
  if (!user) return null
  const { data: profile } = await readTier(user.id)
  return { id: user.id, isAdmin: profile?.supporter_tier === 'admin' }
}

// True when the request carries the CRON_SECRET bearer the scheduled GitHub
// workflows send. Never true while CRON_SECRET is unset.
export function isCronRequest(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET
  return Boolean(secret) && firstValue(req.headers.authorization) === `Bearer ${secret}`
}
