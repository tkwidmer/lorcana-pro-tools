// Set Championships, regular and Local Qualifier (LQ). Play Hub marks them by
// the event template they were created from, not by name (stores choose
// names): its "Drivable Set Championships" quick filter lists these two
// template ids. api/tournament.ts holds the same ids for its upstream query.
export const SET_CHAMP_TEMPLATES = {
  lq: '5cefb083-2816-423d-826a-f1657cc7024a',
  regular: 'b6f02bc3-b546-4672-94e3-d1e7d5d075a3',
}

export const playHubEventUrl = (id) => `https://tcg.ravensburgerplay.com/events/${id}`

// The row the page shows, from a Play Hub events-list result of `kind`
// ('lq' or 'regular').
export function normalizeSetChamp(raw, kind) {
  return {
    id: raw.id,
    kind,
    name: raw.name,
    store: raw.store.name,
    city: raw.store.city,
    state: raw.store.state,
    country: raw.store.country,
    start: raw.start_datetime,
    timezone: raw.timezone,
    costCents: raw.cost_in_cents,
    currency: raw.currency,
    registered: raw.registered_user_count,
    capacity: raw.capacity,
    registrationOpen: raw.settings.event_lifecycle_status === 'REGISTRATION_OPEN',
    lat: raw.latitude,
    lon: raw.longitude,
  }
}

// Great-circle distance in miles (haversine).
export function milesBetween(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

// Events in `state` (when given) and within `radius` miles of `origin` (when
// given), each with its `miles` from the origin. `sort` is 'distance'
// (nearest first, needs an origin) or 'date' (soonest first); without an
// origin the order is always by date.
export function filterSetChamps(events, { state = '', origin = null, radius = Infinity, sort = 'distance' } = {}) {
  if (sort !== 'distance' && sort !== 'date') throw new Error(`Unknown sort: ${sort}`)
  const rows = events
    .filter((e) => !state || e.state === state)
    .map((e) => ({ ...e, miles: origin ? milesBetween(origin, e) : null }))
    .filter((e) => e.miles === null || e.miles <= radius)
  return rows.sort((a, b) => (origin && sort === 'distance' ? a.miles - b.miles : 0) || a.start.localeCompare(b.start))
}
