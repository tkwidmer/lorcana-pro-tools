// Filters for /set-championships; api/_lib/setChamps.ts builds its rows.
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
