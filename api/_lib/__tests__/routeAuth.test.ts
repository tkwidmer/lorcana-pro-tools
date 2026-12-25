import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Every server-side gate, at the request level: the session check, the admin
// tier check and the CRON_SECRET bearer each answer before the route reads or
// writes anything.

const db = vi.hoisted(() => {
  const state = { user: null as any, userError: null as any, tier: null as string | null, profileError: null as any }
  const profile = {
    select: () => profile,
    eq: () => profile,
    maybeSingle: async () => ({ data: state.profileError ? null : { supporter_tier: state.tier }, error: state.profileError }),
  }
  const supabase = {
    auth: { getUser: vi.fn(async (_jwt: string) => ({ data: { user: state.user }, error: state.userError })) },
    from: vi.fn((_table: string) => profile),
    rpc: vi.fn(async () => ({ data: [], error: null })),
  }
  return { state, supabase }
})

vi.mock('../discordSupabase.js', () => ({ getSupabaseServiceClient: () => db.supabase }))

const work = vi.hoisted(() => ({
  listAllLinks: vi.fn(async () => [] as any[]),
  listActiveSubscribers: vi.fn(async () => [] as any[]),
  upsertMetafyLink: vi.fn(async () => {}),
  applyMetafyStateToProfile: vi.fn(async () => {}),
  findLinkByUserId: vi.fn(async () => null as any),
  deleteLinkForUser: vi.fn(async () => {}),
  listAllActiveFavorites: vi.fn(async () => [] as any[]),
  recomputeRatings: vi.fn(async () => 7),
  listRecentImports: vi.fn(async () => [] as any[]),
  getPairingBadges: vi.fn(async () => ({ pedigree: {}, rivalry: {} })),
  listTeamsManagedBy: vi.fn(async () => [] as any[]),
}))

vi.mock('../metafySupabase.js', () => ({
  listAllLinks: work.listAllLinks,
  upsertMetafyLink: work.upsertMetafyLink,
  applyMetafyStateToProfile: work.applyMetafyStateToProfile,
  findLinkByUserId: work.findLinkByUserId,
  deleteLinkForUser: work.deleteLinkForUser,
}))
vi.mock('../metafyApi.js', () => ({
  listActiveSubscribers: work.listActiveSubscribers,
  exchangeCodeForTokens: vi.fn(),
  fetchProfile: vi.fn(),
  checkCommunityAccess: vi.fn(),
}))
vi.mock('../discordFavorites.js', () => ({
  listAllActiveFavorites: work.listAllActiveFavorites,
  updateFavoriteSnapshot: vi.fn(),
  deactivateFavoritesForEvent: vi.fn(),
}))
vi.mock('../tournamentHistoryRatings.js', async (original) => ({
  ...(await original<object>()),
  recomputeRatings: work.recomputeRatings,
}))
vi.mock('../tournamentHistorySupabase.js', async (original) => ({
  ...(await original<object>()),
  listRecentImports: work.listRecentImports,
  getPairingBadges: work.getPairingBadges,
}))
vi.mock('../teamsSupabase.js', async (original) => ({
  ...(await original<object>()),
  listTeamsManagedBy: work.listTeamsManagedBy,
}))

import { isCronRequest, requireAdmin, requireSession, requireUser, requireUserWithTier } from '../requireAdmin'
import metafy from '../../metafy'
import discordTick from '../../discord-tournament-tick'
import duelsTokens from '../../duels-tokens'
import substack from '../../subscribe-substack'
import tournamentHistory from '../../tournament-history'

type Out = { status?: number; json?: any; sent?: any; headers: Record<string, string> }

function fakeRes() {
  const out: Out = { headers: {} }
  const res: any = {
    status(code: number) { out.status = code; return res },
    json(payload: any) { out.json = payload; return res },
    send(payload: any) { out.sent = payload; return res },
    setHeader(k: string, v: string) { out.headers[k] = v; return res },
  }
  return { out, res }
}

async function call(handler: (req: any, res: any) => unknown, req: { method?: string; query?: any; body?: any; authorization?: string }) {
  const { out, res } = fakeRes()
  await handler({ method: req.method ?? 'GET', query: req.query ?? {}, body: req.body, headers: req.authorization ? { authorization: req.authorization } : {} }, res)
  return out
}

const USER = { id: 'user-1', email: 'u@example.com' }
const SESSION = 'Bearer session-jwt'

beforeEach(() => {
  Object.assign(db.state, { user: null, userError: null, tier: null, profileError: null })
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  process.env.CRON_SECRET = 'cron-secret'
  process.env.METAFY_SUPPORTER_TIER_ID = 'forge'
  process.env.DUELS_TOKEN_ENCRYPTION_KEY = 'key'
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('requireUser', () => {
  it('returns the whole verified user, or writes 401', async () => {
    let r = fakeRes()
    expect(await requireUser({ headers: {} } as any, r.res)).toBeNull()
    expect(r.out).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    db.state.user = USER
    r = fakeRes()
    expect(await requireUser({ headers: { authorization: SESSION } } as any, r.res)).toBe(USER)
    expect(r.out.status).toBeUndefined()
  })
  it('names the route in the log when asked to, and never logs the token', async () => {
    const log = vi.mocked(console.error)
    await requireUser({ headers: { authorization: SESSION } } as any, fakeRes().res)
    expect(log).not.toHaveBeenCalled()
    db.state.userError = { message: 'expired' }
    await requireUser({ headers: { authorization: SESSION } } as any, fakeRes().res, 'duels-tokens')
    expect(log).toHaveBeenCalledWith('duels-tokens getUser rejected token:', 'expired')
    expect(JSON.stringify(log.mock.calls)).not.toContain('session-jwt')
  })
})

describe('isCronRequest', () => {
  const req = (authorization?: string | string[]) => ({ headers: { authorization } }) as any
  it('is true only for the exact CRON_SECRET bearer', () => {
    expect(isCronRequest(req('Bearer cron-secret'))).toBe(true)
    for (const header of [undefined, '', 'cron-secret', 'Bearer cron-secret ', 'Bearer  cron-secret', 'bearer cron-secret', 'Bearer cron-secre', 'Basic cron-secret']) {
      expect(isCronRequest(req(header)), String(header)).toBe(false)
    }
  })
  it('is never true while CRON_SECRET is unset or empty', () => {
    delete process.env.CRON_SECRET
    for (const header of [undefined, 'Bearer undefined', 'Bearer ', 'Bearer']) expect(isCronRequest(req(header)), String(header)).toBe(false)
    process.env.CRON_SECRET = ''
    expect(isCronRequest(req('Bearer '))).toBe(false)
  })
})

describe('requireSession', () => {
  it('answers 401 without a Bearer header and never asks Supabase', async () => {
    const { out, res } = fakeRes()
    expect(await requireSession({ headers: {} } as any, res)).toBeNull()
    expect(out).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    expect(db.supabase.auth.getUser).not.toHaveBeenCalled()
  })
  it('refuses any other scheme without asking Supabase', async () => {
    db.state.user = USER
    for (const authorization of ['Basic abc', 'session-jwt', 'bearer session-jwt']) {
      const { out, res } = fakeRes()
      expect(await requireSession({ headers: { authorization } } as any, res), authorization).toBeNull()
      expect(out).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    }
    expect(db.supabase.auth.getUser).not.toHaveBeenCalled()
  })
  it('answers 401 when Supabase rejects the token or returns no user', async () => {
    db.state.userError = { message: 'expired' }
    let r = fakeRes()
    expect(await requireSession({ headers: { authorization: SESSION } } as any, r.res)).toBeNull()
    expect(r.out).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    db.state.userError = null
    r = fakeRes()
    expect(await requireSession({ headers: { authorization: SESSION } } as any, r.res)).toBeNull()
    expect(r.out.status).toBe(401)
  })
  it('returns the verified user id, having sent Supabase the bare token', async () => {
    db.state.user = USER
    const { out, res } = fakeRes()
    expect(await requireSession({ headers: { authorization: SESSION } } as any, res)).toBe('user-1')
    expect(db.supabase.auth.getUser).toHaveBeenCalledWith('session-jwt')
    expect(out.status).toBeUndefined()
  })
})

describe('requireAdmin', () => {
  const req = { headers: { authorization: SESSION } } as any
  it('answers 401 before reading the profile when there is no valid session', async () => {
    const { out, res } = fakeRes()
    expect(await requireAdmin(req, res)).toBeNull()
    expect(out).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    expect(db.supabase.from).not.toHaveBeenCalled()
  })
  it('answers 403 to a signed-in user who is not an admin', async () => {
    db.state.user = USER
    for (const tier of [null, 'supporter']) {
      db.state.tier = tier
      const { out, res } = fakeRes()
      expect(await requireAdmin(req, res)).toBeNull()
      expect(out).toMatchObject({ status: 403, json: { error: 'Admin access required' } })
    }
  })
  it('answers 403 when the profile read fails, even for an admin row', async () => {
    Object.assign(db.state, { user: USER, tier: 'admin', profileError: { message: 'down' } })
    const { out, res } = fakeRes()
    expect(await requireAdmin(req, res)).toBeNull()
    expect(out.status).toBe(403)
  })
  it('returns the admin id', async () => {
    Object.assign(db.state, { user: USER, tier: 'admin' })
    const { out, res } = fakeRes()
    expect(await requireAdmin(req, res)).toBe('user-1')
    expect(out.status).toBeUndefined()
  })
})

describe('requireUserWithTier', () => {
  it('answers 401 without a session', async () => {
    let r = fakeRes()
    expect(await requireUserWithTier({ headers: {} } as any, r.res)).toBeNull()
    expect(r.out).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    r = fakeRes()
    expect(await requireUserWithTier({ headers: { authorization: SESSION } } as any, r.res)).toBeNull()
    expect(r.out).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
  })
  it('reports the admin flag without deciding the outcome', async () => {
    db.state.user = USER
    const req = { headers: { authorization: SESSION } } as any
    expect(await requireUserWithTier(req, fakeRes().res)).toEqual({ id: 'user-1', isAdmin: false })
    db.state.tier = 'admin'
    expect(await requireUserWithTier(req, fakeRes().res)).toEqual({ id: 'user-1', isAdmin: true })
  })
})

describe('CRON_SECRET routes', () => {
  const ticks = [
    { name: 'metafy reconcile-tick', handler: metafy, query: { endpoint: 'reconcile-tick' }, reads: [work.listAllLinks, work.listActiveSubscribers] },
    { name: 'discord-tournament-tick', handler: discordTick, query: {}, reads: [work.listAllActiveFavorites] },
  ]
  for (const tick of ticks) {
    describe(tick.name, () => {
      it('answers 405 to anything but POST', async () => {
        const out = await call(tick.handler, { method: 'GET', query: tick.query, authorization: 'Bearer cron-secret' })
        expect(out).toMatchObject({ status: 405, sent: 'Method Not Allowed' })
      })
      it('answers 401 to a missing or wrong bearer and does no work', async () => {
        for (const authorization of [undefined, 'Bearer nope', 'cron-secret', 'bearer cron-secret']) {
          const out = await call(tick.handler, { method: 'POST', query: tick.query, authorization })
          expect(out, String(authorization)).toMatchObject({ status: 401, json: { error: 'Unauthorized' } })
        }
        for (const read of tick.reads) expect(read).not.toHaveBeenCalled()
      })
      it('answers 401 to everyone while CRON_SECRET is unset', async () => {
        delete process.env.CRON_SECRET
        for (const authorization of [undefined, 'Bearer undefined', 'Bearer ']) {
          const out = await call(tick.handler, { method: 'POST', query: tick.query, authorization })
          expect(out.status, String(authorization)).toBe(401)
        }
        for (const read of tick.reads) expect(read).not.toHaveBeenCalled()
      })
      it('runs for the right bearer', async () => {
        const out = await call(tick.handler, { method: 'POST', query: tick.query, authorization: 'Bearer cron-secret' })
        expect(out.status).toBe(200)
        for (const read of tick.reads) expect(read).toHaveBeenCalledTimes(1)
      })
    })
  }

  it('metafy reconcile-tick answers 500 with no tier configured, after the secret check', async () => {
    delete process.env.METAFY_SUPPORTER_TIER_ID
    const wrong = await call(metafy, { method: 'POST', query: { endpoint: 'reconcile-tick' }, authorization: 'Bearer nope' })
    expect(wrong.status).toBe(401)
    const right = await call(metafy, { method: 'POST', query: { endpoint: 'reconcile-tick' }, authorization: 'Bearer cron-secret' })
    expect(right).toMatchObject({ status: 500, json: { error: 'Missing METAFY_SUPPORTER_TIER_ID' } })
    expect(work.listAllLinks).not.toHaveBeenCalled()
  })

  it('metafy reconcile-tick grants, revokes and counts', async () => {
    work.listAllLinks.mockResolvedValueOnce([
      { id: 'a', user_id: 'ua', metafy_user_id: 'ma', has_access: false },
      { id: 'b', user_id: 'ub', metafy_user_id: 'mb', has_access: true },
      { id: 'c', user_id: 'uc', metafy_user_id: 'mc', has_access: true },
      { id: 'd', user_id: 'ud', metafy_user_id: 'md', has_access: false },
    ])
    work.listActiveSubscribers.mockResolvedValueOnce([
      { userId: 'ma', tierId: 'forge' },
      { userId: 'mb', tierId: 'guides' },
      { userId: 'mc', tierId: 'forge' },
    ])
    const out = await call(metafy, { method: 'POST', query: { endpoint: 'reconcile-tick' }, authorization: 'Bearer cron-secret' })
    expect(out).toMatchObject({ status: 200, json: { checked: 4, granted: 1, revoked: 1, unchanged: 2, errors: 0 } })
    expect(work.applyMetafyStateToProfile.mock.calls).toEqual([['ua', true], ['ub', false]])
    expect(work.upsertMetafyLink).toHaveBeenCalledTimes(4)
    expect(work.upsertMetafyLink).toHaveBeenCalledWith({ userId: 'ub', metafyUserId: 'mb', hasAccess: false, tierId: 'guides' })
  })

  describe('tournament-history recompute-ratings', () => {
    const query = { endpoint: 'recompute-ratings' }
    it('runs for the CRON_SECRET bearer without a session lookup', async () => {
      const out = await call(tournamentHistory, { method: 'POST', query, authorization: 'Bearer cron-secret' })
      expect(out).toMatchObject({ status: 200, json: { players: 7 } })
      expect(db.supabase.auth.getUser).not.toHaveBeenCalled()
    })
    it('falls back to the admin check for any other caller', async () => {
      expect((await call(tournamentHistory, { method: 'POST', query })).status).toBe(401)
      db.state.user = USER
      expect((await call(tournamentHistory, { method: 'POST', query, authorization: SESSION })).status).toBe(403)
      expect(work.recomputeRatings).not.toHaveBeenCalled()
      db.state.tier = 'admin'
      expect((await call(tournamentHistory, { method: 'POST', query, authorization: SESSION })).status).toBe(200)
      expect(work.recomputeRatings).toHaveBeenCalledTimes(1)
    })
    it('treats an unset CRON_SECRET as no cron access', async () => {
      delete process.env.CRON_SECRET
      const out = await call(tournamentHistory, { method: 'POST', query, authorization: 'Bearer undefined' })
      expect(out.status).toBe(401)
      expect(work.recomputeRatings).not.toHaveBeenCalled()
    })
  })
})

describe('tournament-history session and admin endpoints', () => {
  it('recent-imports is admin only', async () => {
    const query = { endpoint: 'recent-imports' }
    expect((await call(tournamentHistory, { query })).status).toBe(401)
    db.state.user = USER
    expect((await call(tournamentHistory, { query, authorization: SESSION })).status).toBe(403)
    expect(work.listRecentImports).not.toHaveBeenCalled()
    db.state.tier = 'admin'
    expect(await call(tournamentHistory, { query, authorization: SESSION })).toMatchObject({ status: 200, json: { events: [] } })
  })
  it('every admin POST answers 401 without a session', async () => {
    for (const endpoint of ['import', 'ink-pairs', 'best-of-prizing', 'disqualify']) {
      const out = await call(tournamentHistory, { method: 'POST', query: { endpoint }, body: { eventId: '1', eventUrl: '1', decks: [{}], on: true, playerId: '2' } })
      expect(out.status, endpoint).toBe(401)
    }
  })
  it('admin-teams and admin-profile-search are admin only', async () => {
    db.state.user = USER
    for (const endpoint of ['admin-teams', 'admin-profile-search']) {
      expect((await call(tournamentHistory, { query: { endpoint, q: 'someone' } })).status, endpoint).toBe(401)
      expect((await call(tournamentHistory, { query: { endpoint, q: 'someone' }, authorization: SESSION })).status, endpoint).toBe(403)
    }
  })
  it('pairing-badges needs a session before it validates or reads', async () => {
    const query = { endpoint: 'pairing-badges', playerIds: '1, 2,2', pairKeys: '1:2' }
    expect((await call(tournamentHistory, { query })).status).toBe(401)
    expect(work.getPairingBadges).not.toHaveBeenCalled()
    db.state.user = USER
    expect(await call(tournamentHistory, { query, authorization: SESSION })).toMatchObject({ status: 200, json: { pedigree: {}, rivalry: {} } })
    expect(work.getPairingBadges).toHaveBeenCalledWith(['1', '2'], ['1:2'], undefined)
    expect((await call(tournamentHistory, { query: { endpoint: 'pairing-badges' }, authorization: SESSION })).status).toBe(400)
  })
  it('my-teams needs a session and reports the admin flag', async () => {
    const query = { endpoint: 'my-teams' }
    expect((await call(tournamentHistory, { query })).status).toBe(401)
    db.state.user = USER
    expect(await call(tournamentHistory, { query, authorization: SESSION })).toMatchObject({ status: 200, json: { admin: false, teams: [] } })
    expect(work.listTeamsManagedBy).toHaveBeenCalledWith('user-1')
  })
})

describe('metafy status', () => {
  const query = { endpoint: 'status' }
  it('answers 401 without a valid session and reads nothing', async () => {
    expect(await call(metafy, { query })).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    expect(await call(metafy, { query, authorization: SESSION })).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    expect(await call(metafy, { method: 'DELETE', query, authorization: SESSION })).toMatchObject({ status: 401 })
    expect(work.findLinkByUserId).not.toHaveBeenCalled()
    expect(work.deleteLinkForUser).not.toHaveBeenCalled()
  })
  it('answers 500 when the session check itself throws', async () => {
    db.supabase.auth.getUser.mockRejectedValueOnce(new Error('no service key'))
    expect(await call(metafy, { query, authorization: SESSION })).toMatchObject({ status: 500, json: { error: 'Metafy status is temporarily unavailable' } })
  })
  it("reads and disconnects the verified user's own link", async () => {
    db.state.user = USER
    expect(await call(metafy, { query, authorization: SESSION })).toMatchObject({ status: 200, json: { connected: false } })
    expect(work.findLinkByUserId).toHaveBeenCalledWith('user-1')
    work.findLinkByUserId.mockResolvedValueOnce({ has_access: true, tier_id: 'forge', last_synced_at: 't' })
    expect((await call(metafy, { query, authorization: SESSION })).json).toEqual({ connected: true, hasAccess: true, tierId: 'forge', lastSyncedAt: 't' })
    expect(await call(metafy, { method: 'DELETE', query, authorization: SESSION })).toMatchObject({ status: 200, json: { ok: true } })
    expect(work.deleteLinkForUser).toHaveBeenCalledWith('user-1')
    expect(work.applyMetafyStateToProfile).toHaveBeenCalledWith('user-1', false)
    expect(await call(metafy, { method: 'POST', query, authorization: SESSION })).toMatchObject({ status: 405, headers: { Allow: 'GET, DELETE' } })
  })
  it('answers 400 to an unknown endpoint', async () => {
    expect(await call(metafy, { query: { endpoint: 'nope' } })).toMatchObject({ status: 400, json: { error: 'Unknown or missing ?endpoint=' } })
  })
})

describe('duels-tokens', () => {
  it('answers 401 without a valid session, for every method, and touches no token', async () => {
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
      expect((await call(duelsTokens, { method })).status, method).toBe(401)
      expect(await call(duelsTokens, { method, authorization: SESSION }), method).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    }
    expect(db.supabase.rpc).not.toHaveBeenCalled()
    expect(db.supabase.from).not.toHaveBeenCalled()
  })
  it('answers 500 when the session check itself throws', async () => {
    db.supabase.auth.getUser.mockRejectedValueOnce(new Error('no service key'))
    expect(await call(duelsTokens, { authorization: SESSION })).toMatchObject({ status: 500, json: { error: 'Token sync is temporarily unavailable' } })
  })
  it("lists the verified user's tokens through the decrypting function", async () => {
    db.state.user = USER
    expect(await call(duelsTokens, { authorization: SESSION })).toMatchObject({ status: 200, json: { tokens: [] } })
    expect(db.supabase.rpc).toHaveBeenCalledWith('get_duels_tokens', { p_user_id: 'user-1', p_key: 'key' })
  })
  it('validates ids after the session check', async () => {
    db.state.user = USER
    expect(await call(duelsTokens, { method: 'POST', authorization: SESSION, body: { id: 'x' } })).toMatchObject({ status: 400, json: { error: 'id and token are required' } })
    expect(await call(duelsTokens, { method: 'PATCH', authorization: SESSION, body: {} })).toMatchObject({ status: 400, json: { error: 'id is required' } })
    expect(await call(duelsTokens, { method: 'DELETE', authorization: SESSION })).toMatchObject({ status: 400, json: { error: 'id is required' } })
    expect(await call(duelsTokens, { method: 'PUT', authorization: SESSION })).toMatchObject({ status: 405, headers: { Allow: 'GET, POST, PATCH, DELETE' } })
  })
  it('answers 500 without the encryption key rather than storing a token', async () => {
    db.state.user = USER
    delete process.env.DUELS_TOKEN_ENCRYPTION_KEY
    expect(await call(duelsTokens, { authorization: SESSION })).toMatchObject({ status: 500, json: { error: 'Failed to sync tokens' } })
    expect(db.supabase.rpc).not.toHaveBeenCalled()
  })
})

describe('subscribe-substack', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => {
    fetchMock = vi.fn(async () => ({ ok: true, status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
  })
  it('answers 405 to anything but POST', async () => {
    expect(await call(substack, { method: 'GET', authorization: SESSION })).toMatchObject({ status: 405, headers: { Allow: 'POST' } })
  })
  it('answers 401 without a valid session, or one with no email, and never calls Substack', async () => {
    expect(await call(substack, { method: 'POST' })).toMatchObject({ status: 401, json: { error: 'Missing Bearer token' } })
    expect(await call(substack, { method: 'POST', authorization: SESSION })).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    db.state.user = { id: 'user-1' }
    expect(await call(substack, { method: 'POST', authorization: SESSION })).toMatchObject({ status: 401, json: { error: 'Invalid session' } })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('answers 500 when the session check itself throws', async () => {
    db.supabase.auth.getUser.mockRejectedValueOnce(new Error('no service key'))
    expect(await call(substack, { method: 'POST', authorization: SESSION })).toMatchObject({ status: 500, json: { error: 'Substack sync is temporarily unavailable' } })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("subscribes the verified session's email, never one from the body", async () => {
    db.state.user = USER
    const out = await call(substack, { method: 'POST', authorization: SESSION, body: { email: 'other@example.com' } })
    expect(out).toMatchObject({ status: 200, json: { ok: true } })
    expect(String(fetchMock.mock.calls[0][1].body)).toBe('email=u%40example.com')
  })
  it('reports a Substack failure as a soft 200', async () => {
    db.state.user = USER
    fetchMock.mockResolvedValueOnce({ ok: false, status: 429 })
    expect((await call(substack, { method: 'POST', authorization: SESSION })).json).toEqual({ ok: false, reason: 'substack_http_429' })
    fetchMock.mockRejectedValueOnce(new Error('down'))
    expect((await call(substack, { method: 'POST', authorization: SESSION })).json).toEqual({ ok: false, reason: 'network_error' })
  })
})
