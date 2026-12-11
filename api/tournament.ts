import { VercelRequest, VercelResponse } from '@vercel/node'

const RAVEN_BASE = 'https://api.ravensburgerplay.com/api/v2'
// A Cloudflare-fronted cache of the same API; the Play Hub reads match lists
// through it (RAVEN_BASE serves them too, as of Nov 2026).
const HYDRA_BASE = 'https://api.cloudflare.ravensburgerplay.com/hydraproxy/api/v2'

function str(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0]
  return v
}

// Tournament/round IDs are short alphanumeric tokens (numeric or UUID-style).
// Reject anything else so they can't traverse paths or inject into the upstream
// query string.
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

// The events list endpoint takes the store's internal numeric id (distinct
// from the game-stores UUID used for the `store` type above).
const NUMERIC_ID_RE = /^[0-9]{1,10}$/

const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Signed Google Storage image URLs (~1 KB each, one per player per row) are
// over half of a standings or matches payload and nothing on the site shows
// them; so are the ink `symbols` (signed icon URLs) on each match's
// deck_descriptor_label, whose `parts[].value` is all the site reads. A
// JSON.parse reviver returning undefined drops the key.
const IMAGE_URL_KEYS = new Set(['full_profile_picture_url', 'game_user_profile_picture_url', 'full_header_image_url', 'symbols'])
const dropImageUrls = (key: string, value: unknown) => (IMAGE_URL_KEYS.has(key) ? undefined : value)

// A finished event's standings won't change either. The standings carry no
// status, so the proxy reads the event (display_status is 'complete' only
// once every round is, not when the estimated end time passes) and checks the
// round is the event's, so a mismatched eventId can't cache a live round.
async function eventFinishedWith(eventId: string | undefined, roundId: string | undefined): Promise<boolean> {
  if (!eventId) return false
  const response = await fetch(`${RAVEN_BASE}/events/${encodeURIComponent(eventId)}/`)
  if (!response.ok) return false
  const event = await response.json()
  return event.display_status === 'complete' &&
    event.tournament_phases.some((p: any) => (p.rounds ?? []).some((r: any) => String(r.id) === roundId))
}

// A page of matches that are all COMPLETE won't change (barring a judge's
// correction before the next round pairs), so Vercel's CDN keeps it a week,
// shared by every visitor since the URL is per event and round, not per user;
// the browser keeps it a day. A finished round is fetched from upstream
// (7–20 s a page) once per region, not on every load and refresh. The ink
// pairs on those matches come along with it.
function matchesSettled(type: string, data: any): boolean {
  if (type !== 'matches') return false
  const matches = data?.results ?? data?.matches
  return Array.isArray(matches) && matches.length > 0 && matches.every((m: any) => m.status === 'COMPLETE')
}

function clampInt(v: string | undefined, def: number, max: number): number {
  const n = parseInt(v ?? '', 10)
  if (!Number.isFinite(n) || n < 1) return def
  return Math.min(n, max)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const type = str(req.query.type)
  const eventId = str(req.query.eventId)
  const roundId = str(req.query.roundId)
  const storeId = str(req.query.storeId)
  const storeNumericId = str(req.query.storeNumericId)
  const deckId = str(req.query.deckId)
  const page = clampInt(str(req.query.page), 1, 10000)
  const pageSize = clampInt(str(req.query.pageSize), 10, 500)

  let url: string

  switch (type) {
    case 'event':
      if (!eventId) return res.status(400).json({ error: 'Missing eventId' })
      if (!ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
      url = `${RAVEN_BASE}/events/${encodeURIComponent(eventId)}/`
      break
    case 'registrations':
      if (!eventId) return res.status(400).json({ error: 'Missing eventId' })
      if (!ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
      url = `${RAVEN_BASE}/events/${encodeURIComponent(eventId)}/registrations/?page=${page}&page_size=${pageSize}`
      break
    case 'standings':
      if (!roundId) return res.status(400).json({ error: 'Missing roundId' })
      if (!ID_RE.test(roundId)) return res.status(400).json({ error: 'Invalid roundId' })
      if (eventId && !ID_RE.test(eventId)) return res.status(400).json({ error: 'Invalid eventId' })
      url = `${RAVEN_BASE}/tournament-rounds/${encodeURIComponent(roundId)}/standings/`
      break
    case 'matches':
      if (!roundId) return res.status(400).json({ error: 'Missing roundId' })
      if (!ID_RE.test(roundId)) return res.status(400).json({ error: 'Invalid roundId' })
      url = `${HYDRA_BASE}/tournament-rounds/${encodeURIComponent(roundId)}/matches/paginated/?page=${page}&page_size=${pageSize}&avoid_cache=false`
      break
    case 'store':
      if (!storeId) return res.status(400).json({ error: 'Missing storeId' })
      if (!ID_RE.test(storeId)) return res.status(400).json({ error: 'Invalid storeId' })
      url = `${HYDRA_BASE}/game-stores/${encodeURIComponent(storeId)}/`
      break
    case 'deck':
      // A submitted decklist, public once the event publishes decklists
      // (Worlds 2026: registrations carry each player's deck_id).
      if (!deckId) return res.status(400).json({ error: 'Missing deckId' })
      if (!ID_RE.test(deckId)) return res.status(400).json({ error: 'Invalid deckId' })
      url = `${HYDRA_BASE}/deckbuilder/decks/${encodeURIComponent(deckId)}/`
      break
    case 'templates':
      // Event configuration templates: the only place RPH keeps a phase's
      // points cutoff (points_required_to_enter_phase, a DLC's 18 for Day 2).
      url = `${HYDRA_BASE}/event-configuration-templates/?game_slug=disney-lorcana`
      break
    case 'storeEvents':
      if (!storeNumericId) return res.status(400).json({ error: 'Missing storeNumericId' })
      if (!NUMERIC_ID_RE.test(storeNumericId)) return res.status(400).json({ error: 'Invalid storeNumericId' })
      url = `${RAVEN_BASE}/events/?store=${encodeURIComponent(storeNumericId)}&game_slug=disney-lorcana&page=${page}&page_size=${pageSize}`
      break
    case 'setChamps': {
      // Upcoming events made from one event template: Play Hub marks Set
      // Championships by template (ids from `setChampTemplates` below).
      // `at` narrows the list to events starting at that instant (both
      // upstream date bounds are inclusive).
      const template = str(req.query.template)
      if (!template || !UUID_RE.test(template)) return res.status(400).json({ error: 'Missing or invalid template' })
      const at = str(req.query.at)
      if (at && !ISO_INSTANT_RE.test(at)) return res.status(400).json({ error: 'Invalid at' })
      url = `${HYDRA_BASE}/events/?game_slug=disney-lorcana&display_statuses=upcoming&event_configuration_template_id=${template}&page=${page}&page_size=${pageSize}` +
        (at ? `&start_date_after=${at}&start_date_before=${at}` : '')
      break
    }
    case 'setChampTemplates':
      // Play Hub's quick filters; "Drivable Set Championships" lists the
      // current season's Set Championship template ids.
      url = `${HYDRA_BASE}/events/quick-filters/?game_slug=disney-lorcana`
      break
    default:
      return res.status(400).json({ error: 'Missing or invalid type param' })
  }

  try {
    const finishedPromise = type === 'standings' ? eventFinishedWith(eventId, roundId).catch(() => false) : Promise.resolve(false)
    const response = await fetch(url)
    const contentType = response.headers.get('content-type') ?? ''
    const body = await response.text()

    if (!response.ok) {
      if (response.status === 404 && type === 'matches') {
        return res.status(200).setHeader('Cache-Control', 'max-age=30, s-maxage=30').json({ matches: [], results: [], next_page_number: null })
      }
      console.error('tournament upstream error', type, response.status, url)
      return res.status(response.status).json({ error: 'Tournament API error', status: response.status })
    }

    if (!body || body.trim().length === 0) {
      return res.status(502).json({ error: 'Empty response from tournament API' })
    }

    if (!contentType.includes('application/json')) {
      return res.status(502).json({ error: 'Non-JSON response from tournament API' })
    }

    let data: unknown
    try { data = JSON.parse(body, dropImageUrls) } catch {
      return res.status(502).json({ error: 'Invalid JSON from tournament API' })
    }

    // A published decklist doesn't change; an hour at the CDN keeps a page of
    // 100+ decks from hitting upstream on every load.
    // The Set Championship lists are the same for every visitor and only
    // their sign-up counts move: ten minutes.
    const cacheControl = type === 'deck'
      ? 'public, max-age=3600, s-maxage=3600'
      : type === 'setChamps' || type === 'setChampTemplates' ? 'public, max-age=600, s-maxage=600'
      : matchesSettled(type, data) || (await finishedPromise) ? 'public, max-age=86400, s-maxage=604800' : 'max-age=30, s-maxage=30'
    res.status(200)
      .setHeader('Cache-Control', cacheControl)
      .json(data)
  } catch (e) {
    console.error('tournament upstream unreachable', type, url, e)
    res.status(502).json({ error: 'Failed to reach tournament API', detail: String(e) })
  }
}
