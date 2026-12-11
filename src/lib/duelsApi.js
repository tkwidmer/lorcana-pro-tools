import { supabase } from './supabaseClient'
import { tcgplayerSnapshot } from './cardPrices'
import { decompressGzip } from './parseGamelog'

// duels.ink API tokens are stored server-side in Supabase (api/duels-tokens.ts
// + supabase/migrations/004_duels_api_tokens.sql, 005_duels_api_tokens_crypto_functions.sql),
// encrypted at rest. Every duels.ink-dependent feature already requires being
// logged in (SupporterRoute), so this module keeps an in-memory cache backed
// by that API rather than localStorage — initTokenSync(userId) must be called
// (from AuthProvider) whenever the auth user changes, and one-time migrates
// any pre-existing localStorage tokens up on first sync, then clears them.

const LEGACY_OLD_TOKEN_KEY = 'duels_api_token'
const LEGACY_TOKENS_KEY = 'duels_api_tokens'
const LEGACY_ACTIVE_ID_KEY = 'duels_api_active_token_id'

let cachedTokens = [] // [{ id, label, token, username, userId, isActive }]
let currentUserId = null
let readyPromise = Promise.resolve()

function readLegacyLocalTokens() {
  try {
    const old = localStorage.getItem(LEGACY_OLD_TOKEN_KEY)
    let tokens = JSON.parse(localStorage.getItem(LEGACY_TOKENS_KEY) ?? '[]')
    if (old && tokens.length === 0) {
      tokens = [{ id: String(Date.now()), label: 'My Account', token: old.trim() }]
    }
    const activeId = localStorage.getItem(LEGACY_ACTIVE_ID_KEY) ?? null
    return { tokens, activeId }
  } catch {
    return { tokens: [], activeId: null }
  }
}

function clearLegacyLocalTokens() {
  localStorage.removeItem(LEGACY_OLD_TOKEN_KEY)
  localStorage.removeItem(LEGACY_TOKENS_KEY)
  localStorage.removeItem(LEGACY_ACTIVE_ID_KEY)
}

function normalizeRemote(rows) {
  return (rows ?? []).map(r => ({
    id: r.id,
    label: r.label ?? 'Account',
    token: r.token,
    username: r.username ?? '',
    userId: r.duels_user_id ?? undefined,
    isActive: r.is_active,
  }))
}

async function authHeaders() {
  const { data } = await supabase.auth.getSession()
  const accessToken = data.session?.access_token
  if (!accessToken) throw new Error('Not signed in')
  return { Authorization: `Bearer ${accessToken}` }
}

async function apiFetch(query, opts = {}) {
  const headers = { ...(await authHeaders()), ...(opts.headers ?? {}) }
  const res = await fetch(`/api/duels-tokens${query}`, { ...opts, headers })
  if (!res.ok) throw new Error(`Token sync failed (${res.status})`)
  return res.json()
}

// Pushes any local-only tokens (matched against `existingRemote` by token
// *value*, not id — ids are per-browser generated and never match across
// devices/sessions) up to Supabase. Must not assume "remote already has
// some tokens" means "nothing local is left to migrate" — the remote set
// could easily be non-empty from another device/session while this browser
// still has its own not-yet-synced tokens. Only clears localStorage once
// every local token is confirmed present remotely (by value).
async function migrateLegacyTokens(existingRemote) {
  const { tokens: legacy, activeId } = readLegacyLocalTokens()
  if (legacy.length === 0) {
    clearLegacyLocalTokens()
    return false
  }

  const existingValues = new Set((existingRemote ?? []).map(t => t.token))
  const toPush = legacy.filter(t => !existingValues.has(t.token))

  if (toPush.length === 0) {
    clearLegacyLocalTokens()
    return false
  }

  for (const t of toPush) {
    await apiFetch('', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: t.id, label: t.label, token: t.token, username: t.username, duelsUserId: t.userId }),
    })
  }

  // Only claim the active slot from local state if nothing is already
  // active remotely — a real remote session's choice should win.
  const hasRemoteActive = (existingRemote ?? []).some(t => t.is_active)
  if (!hasRemoteActive) {
    const activeLocal = toPush.find(t => t.id === activeId) ?? toPush[0]
    await apiFetch(`?id=${encodeURIComponent(activeLocal.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: true }),
    })
  }

  clearLegacyLocalTokens()
  return true
}

const listeners = new Set()
function notify() {
  for (const fn of listeners) fn()
}

// Subscribe to be notified whenever the in-memory token cache changes
// (initial sync completing, or any mutator succeeding). Returns an
// unsubscribe function. Needed because initTokenSync() runs asynchronously
// and may finish well after a component that already called
// waitForTokenSync() once at mount has moved on.
export function subscribeTokens(callback) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

// Call whenever the authenticated user changes (from AuthProvider). Loads
// this user's tokens from Supabase into the in-memory cache, migrating any
// pre-existing localStorage tokens up.
export function initTokenSync(userId) {
  currentUserId = userId

  readyPromise = (async () => {
    if (!userId) {
      cachedTokens = []
      notify()
      return
    }
    try {
      const { tokens: remote } = await apiFetch('', { method: 'GET' })
      const migrated = await migrateLegacyTokens(remote)
      const finalTokens = migrated ? (await apiFetch('', { method: 'GET' })).tokens : remote
      cachedTokens = normalizeRemote(finalTokens)
    } catch (err) {
      console.error('Failed to load duels.ink tokens:', err)
      cachedTokens = []
    }
    notify()
  })()

  return readyPromise
}

// Resolves once the current initTokenSync() call has finished loading.
export function waitForTokenSync() {
  return readyPromise
}

export function getTokens() {
  return cachedTokens
}

export function getActiveTokenId() {
  return cachedTokens.find(t => t.isActive)?.id ?? null
}

export function getToken() {
  if (cachedTokens.length === 0) return ''
  const active = cachedTokens.find(t => t.isActive) ?? cachedTokens[0]
  return active?.token ?? ''
}

export async function addToken(label, token) {
  if (!currentUserId) throw new Error('Not signed in')
  const id = String(Date.now())
  const trimmedLabel = label.trim() || 'Account'
  const trimmedToken = token.trim()
  const isFirst = cachedTokens.length === 0
  const prev = cachedTokens
  cachedTokens = [...prev, { id, label: trimmedLabel, token: trimmedToken, username: '', isActive: isFirst }]
  try {
    await apiFetch('', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, label: trimmedLabel, token: trimmedToken }),
    })
  } catch (err) {
    cachedTokens = prev
    throw err
  }
  notify()
  return id
}

export async function removeToken(id) {
  const prev = cachedTokens
  const wasActive = prev.find(t => t.id === id)?.isActive
  let next = prev.filter(t => t.id !== id)
  if (wasActive && next.length > 0) next = next.map((t, i) => ({ ...t, isActive: i === 0 }))
  cachedTokens = next
  try {
    await apiFetch(`?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
  } catch (err) {
    cachedTokens = prev
    throw err
  }
  notify()
}

export async function setActiveToken(id) {
  const prev = cachedTokens
  cachedTokens = prev.map(t => ({ ...t, isActive: t.id === id }))
  try {
    await apiFetch(`?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: true }),
    })
  } catch (err) {
    cachedTokens = prev
    throw err
  }
  notify()
}

export async function updateTokenLabel(id, label) {
  const prev = cachedTokens
  const trimmed = label.trim() || 'Account'
  cachedTokens = prev.map(t => (t.id === id ? { ...t, label: trimmed } : t))
  try {
    await apiFetch(`?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: trimmed }),
    })
  } catch (err) {
    cachedTokens = prev
    throw err
  }
  notify()
}

export async function updateTokenUsername(id, username) {
  const prev = cachedTokens
  const trimmed = username.trim()
  cachedTokens = prev.map(t => (t.id === id ? { ...t, username: trimmed } : t))
  try {
    await apiFetch(`?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: trimmed }),
    })
  } catch (err) {
    cachedTokens = prev
    throw err
  }
  notify()
}

export async function setTokenUserId(id, userId) {
  const prev = cachedTokens
  const token = prev.find(t => t.id === id)
  if (!token || token.userId === userId) return
  cachedTokens = prev.map(t => (t.id === id ? { ...t, userId } : t))
  try {
    await apiFetch(`?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duelsUserId: userId }),
    })
  } catch {
    cachedTokens = prev
    // Best-effort — losing an attempted userId attribution isn't worth surfacing an error.
  }
  notify()
}

export async function testToken(token) {
  const params = new URLSearchParams({ endpoint: 'match-history', format: 'json', limit: '1' })
  const res = await fetch(`/api/duels?${params}`, {
    headers: { Authorization: `Bearer ${token.trim()}` },
  })
  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

export async function fetchMatchHistory({ cursor, limit = 100, from, to, source, queue } = {}) {
  const token = getToken()
  if (!token) throw new Error('No API token configured')

  const params = new URLSearchParams({ endpoint: 'match-history', format: 'json', limit: String(limit) })
  if (cursor) params.set('cursor', cursor)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (source) params.set('source', source)
  if (queue) params.set('queue', queue)

  const res = await fetch(`/api/duels?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (!res.ok) throw new Error(`API error ${res.status}`)

  return res.json() // { games: MatchHistoryRow[], next_cursor: string | null }
}

// Every page of match history up to `maxPages` (20 × 100 ≈ 2,000 games),
// following next_cursor. PracticePlanPage, DeckDoctorPage and DeckLabPage need
// the whole history, not a page at a time; `onPage(gamesSoFar)` reports progress.
export async function fetchAllMatchHistory({ maxPages = 20, limit = 100, from, source, queue, onPage } = {}) {
  let cursor
  const all = []
  for (let i = 0; i < maxPages; i++) {
    const data = await fetchMatchHistory({ cursor, limit, from, source, queue })
    all.push(...(data.games ?? []))
    onPage?.(all.length)
    cursor = data.next_cursor
    if (!cursor) break
  }
  return all
}

export async function fetchGamelogBuffer(gameId) {
  const token = getToken()
  if (!token) throw new Error('No API token configured')

  const res = await fetch(`/api/duels?endpoint=gamelog&id=${encodeURIComponent(gameId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (!res.ok) throw new Error(`Failed to fetch gamelog: ${res.status}`)

  return res.arrayBuffer()
}

// A duels.ink replay file (public, no token): gameId, perspective, playerNames,
// winner, decklist, baseSnapshot, logs.
export async function fetchReplay(replayId) {
  const res = await fetch(`/api/duels?endpoint=replay&id=${encodeURIComponent(replayId)}`)
  if (!res.ok) throw new Error(`Failed to fetch replay: ${res.status}`)
  return JSON.parse(await decompressGzip(await res.arrayBuffer()))
}

export async function fetchDeck(id) {
  const token = getToken()
  if (!token) throw new Error('No API token configured')

  const res = await fetch(`/api/duels?endpoint=deck&id=${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (res.status === 404) { const e = new Error('Deck not found'); e.status = 404; throw e }
  if (!res.ok) throw new Error(`API error ${res.status}`)

  return res.json() // { deck: DeckDetail }
}

export async function fetchDecks() {
  const token = getToken()
  if (!token) throw new Error('No API token configured')

  const res = await fetch('/api/duels?endpoint=deck', {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (!res.ok) throw new Error(`API error ${res.status}`)

  return res.json() // { decks: Deck[] }
}

export async function fetchPersonalStats({ deckId, source }) {
  if (!deckId) throw new Error('deckId is required')
  const token = getToken()
  if (!token) throw new Error('No API token configured')

  const params = new URLSearchParams({ endpoint: 'deck', id: deckId, personalStats: '1' })
  if (source) params.set('source', source)

  const res = await fetch(`/api/duels?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.status === 401) throw new Error('Invalid or expired API token')
  if (!res.ok) throw new Error(`API error ${res.status}`)

  return res.json() // { activity, colorPairs, matchups, deckVersions, filters }
}

// Best-effort lookup of the signed-in user's current MMR in a queue, used to
// center the meta synthesis page on their own rank band. Reads it off the
// most recent ranked game's mmr_after rather than a dedicated endpoint —
// duels.ink doesn't expose "my current rating" directly, only match rows.
// Returns null if there's no token configured or no recent ranked game.
export async function fetchCurrentMmr(queue) {
  const token = getToken()
  if (!token) return null

  try {
    const { games } = await fetchMatchHistory({ limit: 10, queue, source: 'matchmaking' })
    const recentRanked = (games ?? []).find(g => g.mmr_after != null)
    return recentRanked?.mmr_after ?? null
  } catch {
    return null
  }
}

async function getStats(params) {
  const res = await fetch(`/api/duels?${new URLSearchParams({ endpoint: 'stats', ...params })}`)
  if (!res.ok) throw new Error(`Failed to fetch stats: ${res.status}`)
  return res.json()
}

// Current card-set era key per queue (e.g. core-bo1 → "set-13", infinity-bo1 →
// "set-13-infinity-constructed"), read from the documented meta.eras.currentEra
// of an unscoped response. Cached per queue for the page session; a failed
// lookup is evicted so the next call retries.
const eraKeyByQueue = new Map()

function currentEraKey(queue) {
  if (!eraKeyByQueue.has(queue)) {
    const lookup = getStats({ queue, period: 'all_time' }).then(data => {
      const key = data.meta?.eras?.currentEra?.key
      if (!key) throw new Error(`duels.ink reported no current era for queue ${queue}`)
      return key
    })
    lookup.catch(() => eraKeyByQueue.delete(queue))
    eraKeyByQueue.set(queue, lookup)
  }
  return eraKeyByQueue.get(queue)
}

// Community matchup stats, always scoped to the queue's current era.
export async function fetchStats({ queue, period, ranks }) {
  if (!queue) throw new Error('Queue is required')
  if (!period) throw new Error('Period is required')

  const params = { queue, period, era: await currentEraKey(queue) }
  if (ranks && ranks.length > 0) params.ranks = ranks.join(',')
  return getStats(params)
}

// All-time community stats for one specific card-set era, which stays
// fixed after the next set ships (unlike fetchStats, which follows the
// current era).
export function fetchEraStats({ queue, era }) {
  return getStats({ queue, period: 'all_time', era })
}

// TCGplayer market prices per printing, from duels.ink's nightly snapshot.
export async function fetchCardPrices() {
  const res = await fetch('/api/duels?endpoint=prices')
  if (!res.ok) throw new Error(`Failed to load card prices (HTTP ${res.status})`)
  return tcgplayerSnapshot(await res.json())
}
