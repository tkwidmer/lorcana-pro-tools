// Set Championships, regular and Local Qualifier (LQ). Play Hub marks them by
// the event template they were created from, not by name (stores choose
// names), and gives each season new templates. Its "Drivable Set
// Championships" quick filter lists the current ones, so the list follows a
// new season by itself; which template is the LQ one is not published, so
// this id is updated by hand each season (until then LQs show as regular).
export const LQ_TEMPLATE = '5cefb083-2816-423d-826a-f1657cc7024a'

// The current Set Championship template ids, from Play Hub's quick filters.
export function setChampTemplateIds(quickFilters) {
  const filter = quickFilters.find((f) => /set champ/i.test(f.name))
  const ids = filter?.filter_config.eventConfigurationTemplateIds
  if (!ids?.length) throw new Error('Play Hub lists no Set Championship templates')
  return ids
}

// Countries that measure road distance in miles; the rest see kilometres.
export const KM_PER_MILE = 1.609344
export const usesMiles = (country) => country === 'US' || country === 'GB'

// The postal code to look up for a typed one. The lookup service knows only
// the outward half of UK codes and the first three characters of Canadian ones.
export function postalLookupCode(country, postal) {
  const code = postal.trim()
  const compact = code.replace(/\s/g, '')
  if (country === 'CA') return compact.slice(0, 3)
  if (country === 'GB') return compact.length > 4 ? compact.slice(0, -3) : compact
  return code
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

// Events in `country` and `state` (when given) and within `radius` miles of
// `origin` (when given), each with its `miles` from the origin. `sort` is
// 'distance' (nearest first, needs an origin) or 'date' (soonest first);
// without an origin the order is always by date.
export function filterSetChamps(events, { country = '', state = '', origin = null, radius = Infinity, sort = 'distance' } = {}) {
  if (sort !== 'distance' && sort !== 'date') throw new Error(`Unknown sort: ${sort}`)
  const rows = events
    .filter((e) => (!country || e.country === country) && (!state || e.state === state))
    .map((e) => ({ ...e, miles: origin ? milesBetween(origin, e) : null }))
    .filter((e) => e.miles === null || e.miles <= radius)
  return rows.sort((a, b) => (origin && sort === 'distance' ? a.miles - b.miles : 0) || a.start.localeCompare(b.start))
}
