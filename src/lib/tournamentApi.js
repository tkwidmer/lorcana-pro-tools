// Play Hub (Ravensburger) tournament data through /api/tournament: the fetch
// functions. What is derived from the responses is in tournamentStructure.js
// (the event's phases, rounds and cuts), tournamentStandings.js (results,
// live standings, tiebreakers) and cutAnalysis.js (the top-cut outlook),
// re-exported here for the modules that read them from this one.
import { withPhasePoints } from './tournamentStructure'

export * from './tournamentStructure'
export * from './tournamentStandings'
export * from './cutAnalysis'

// RPH keeps a phase's points cutoff (a DLC's 18 for Day 2) on the event's
// configuration template, not on the event's own phases. The templates are
// shared by every event, so they're fetched once per page load.
let templatesPromise = null
function fetchPhaseTemplates() {
  templatesPromise ??= fetch('/api/tournament?type=templates')
    .then(async (response) => {
      if (!response.ok) throw new Error(`Failed to fetch event templates (HTTP ${response.status})`)
      return response.json()
    })
    .catch((err) => {
      templatesPromise = null
      throw err
    })
  return templatesPromise
}

export async function fetchEventDetails(eventId) {
  try {
    const [response, templates] = await Promise.all([
      fetch(`/api/tournament?type=event&eventId=${eventId}`),
      fetchPhaseTemplates(),
    ])

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`${error.detail || error.error || 'Failed to fetch event details'} (HTTP ${response.status})`)
    }

    return withPhasePoints(await response.json(), templates)
  } catch (err) {
    console.error('Event details fetch error:', err)
    throw err
  }
}

export async function fetchGameStore(storeId) {
  try {
    const response = await fetch(`/api/tournament?type=store&storeId=${encodeURIComponent(storeId)}`)

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.detail || error.error || `Failed to fetch store ${storeId}`)
    }

    return await response.json()
  } catch (err) {
    console.error('Game store fetch error:', err)
    throw err
  }
}

// Fetches every Disney Lorcana event ever run at a store, paginating until
// exhausted. `numericStoreId` is the store's internal integer id
// (`store.store.id` from fetchGameStore), not the store-page UUID.
export async function fetchAllStoreEvents(numericStoreId) {
  const allResults = []
  let page = 1
  let hasMore = true

  while (hasMore) {
    const response = await fetch(
      `/api/tournament?type=storeEvents&storeNumericId=${encodeURIComponent(numericStoreId)}&page=${page}&pageSize=100`
    )
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.detail || error.error || `Failed to fetch events for store ${numericStoreId}`)
    }
    const data = await response.json()
    allResults.push(...(data.results ?? []))
    hasMore = data.next_page_number !== null && data.next_page_number !== undefined
    page = data.next_page_number || page + 1
  }

  return allResults
}

// Every upcoming Set Championship worldwide, as page rows (`kind` is 'lq'
// or 'regular'); api/_lib/setChamps.ts builds the list.
export async function fetchSetChamps() {
  const response = await fetch('/api/tournament?type=setChamps')
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.detail || error.error || 'Failed to fetch Set Championships')
  }
  return response.json()
}

// Runs `fn` over `items` with at most `limit` calls in flight at once.
export async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  let index = 0

  async function worker() {
    while (index < items.length) {
      const i = index++
      results[i] = await fn(items[i], i)
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

// Fetches registrations for each event and returns the count of distinct
// registered users across all of them — a store's "unique fans" for a period,
// as opposed to raw ticket count which double-counts repeat attendees.
export async function fetchUniqueFanCount(events, concurrency = 5) {
  const userIds = new Set()

  await mapWithConcurrency(events, concurrency, async (event) => {
    try {
      const regs = await fetchAllRegistrations(event.id)
      for (const reg of regs) {
        if (reg.user?.id != null) userIds.add(reg.user.id)
      }
    } catch {
      // Skip events whose registrations fail to load; don't block the rest
    }
  })

  return userIds.size
}

export async function fetchEventMatches(eventId, roundId, page = 1, pageSize = 100) {
  try {
    const params = new URLSearchParams({
      eventId: String(eventId),
      roundId: String(roundId),
      page: String(page),
      pageSize: String(pageSize),
    })
    const response = await fetch(`/api/tournament?type=matches&${params}`)
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`${error.detail || error.error || 'Failed to fetch matches'} (HTTP ${response.status})`)
    }
    return await response.json()
  } catch (err) {
    console.error('Tournament matches fetch error:', err)
    throw err
  }
}

// Normalise the two possible response shapes:
// - Paginated: { results: [...], next_page_number: N|null }
// - Round object: { id, matches: [...], round_number, ... }
function extractMatches(data) {
  if (Array.isArray(data.results)) return { matches: data.results, nextPage: data.next_page_number ?? null }
  if (Array.isArray(data.matches)) return { matches: data.matches, nextPage: null }
  return { matches: [], nextPage: null }
}

// Every page of one round's matches. Each page costs the upstream 7–20 s, so
// the pages a field of `players` needs (half as many matches, 500 a page) are
// fetched in parallel; a page past that estimate, if any, follows in turn.
export async function fetchRoundMatches(eventId, roundId, players = 0) {
  const estimate = Math.max(1, Math.ceil(players / 2 / 500))
  const pages = await Promise.all(
    Array.from({ length: estimate }, (_, i) => fetchEventMatches(eventId, roundId, i + 1, 500).then(extractMatches))
  )
  const all = pages.flatMap((p) => p.matches)
  let next = pages.at(-1).nextPage
  while (next !== null) {
    const { matches, nextPage } = extractMatches(await fetchEventMatches(eventId, roundId, next, 500))
    all.push(...matches)
    next = nextPage
  }
  return all
}

// Fetches all matches for every round in the event, in parallel, with pagination.
// Returns flat array of match objects with `round_number` and `phase_name` injected.
export async function fetchAllRoundMatches(eventId, eventDetails) {
  if (!eventDetails?.tournament_phases) return []

  const rounds = []
  for (const phase of eventDetails.tournament_phases) {
    if (!phase.rounds) continue
    for (const round of phase.rounds) {
      // Skip only rounds that haven't started — an IN_PROGRESS round can
      // already have reported/partial match results worth showing, even
      // before its standings are regenerated.
      if (round.status === 'UPCOMING') continue
      rounds.push({ roundId: round.id, roundNumber: round.round_number, phaseName: phase.phase_name })
    }
  }

  const allMatches = []

  await Promise.all(
    rounds.map(async ({ roundId, roundNumber, phaseName }) => {
      try {
        for (const match of await fetchRoundMatches(eventId, roundId, eventDetails.starting_player_count)) {
          allMatches.push({ ...match, round_number: roundNumber, phase_name: phaseName })
        }
      } catch {
        // Skip rounds that fail; don't block the rest
      }
    })
  )

  allMatches.sort((a, b) => a.round_number - b.round_number)
  return allMatches
}

export async function fetchAllRegistrations(eventId) {
  const allResults = []
  let page = 1
  let hasMore = true

  while (hasMore) {
    const response = await fetch(
      `/api/tournament?type=registrations&eventId=${eventId}&page=${page}&pageSize=250`
    )
    if (!response.ok) break
    const data = await response.json()
    allResults.push(...data.results)
    hasMore = data.next_page_number !== null
    page = data.next_page_number || page + 1
  }

  return allResults
}

// One submitted decklist by the deck_id a registration carries (public once
// the event publishes decklists; see the ravensburger-tournament-api skill).
export async function fetchDeck(deckId) {
  const response = await fetch(`/api/tournament?type=deck&deckId=${deckId}`)
  if (!response.ok) throw new Error(`Failed to fetch deck ${deckId} (HTTP ${response.status})`)
  return response.json()
}

// A round's full standings in one call ({ standings, round_number }), with
// match_points normalized to the current total — the standings snapshot
// field is stale mid-event. With `eventId`, the proxy caches a finished
// event's standings for a week.
export async function fetchAllStandings(roundId, eventId = '') {
  const response = await fetch(`/api/tournament?type=standings&roundId=${roundId}&eventId=${eventId}`)
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(`${error.detail || error.error || 'Failed to fetch standings'} (HTTP ${response.status})`)
  }
  const { standings } = await response.json()
  return standings
}
