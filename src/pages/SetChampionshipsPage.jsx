import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchSetChamps } from '../lib/tournamentApi'
import { KM_PER_MILE, usesMiles, postalLookupCode, filterSetChamps, playHubEventUrl } from '../lib/setChampionships'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input, Select } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { STACK_TABLE, STACK_ROW, STACK_MAIN } from '../components/ui/stackedTable'
import { Tabs, Tab } from '../components/ui/Tabs'

// Leaflet loads only when the map is opened.
const SetChampMap = lazy(() => import('../components/SetChampMap'))

const KINDS = [['lq', 'Local Qualifiers'], ['regular', 'Regular Set Championships']]
const RADII = [25, 50, 100, 250]
// The visitor's last filters, as a query string.
const STORAGE_KEY = 'lorcana_set_championships'
const countryName = new Intl.DisplayNames('en', { type: 'region' })

// A postal code's coordinates and place name in `country` (ISO code), from
// GeoNames through /api/postal.
async function lookupPostal(country, postal) {
  const response = await fetch(`/api/postal?country=${country}&code=${encodeURIComponent(postalLookupCode(country, postal))}`)
  if (response.status === 404) throw new Error(`No postal code ${postal} found in ${countryName.of(country)}`)
  if (!response.ok) throw new Error(`Postal code lookup failed (${response.status})`)
  return response.json()
}

// "Sat, Jan 9, 12:00 PM PST" in the event's own timezone.
function formatStart(start, timeZone) {
  return new Date(start).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short',
  })
}

const formatFee = (cents, currency) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency, minimumFractionDigits: cents % 100 ? 2 : 0 })

export function SetChampionshipsPage() {
  // Filters live in the URL; a visit with a bare URL starts from the ones
  // this browser used last, so a link's own filters always win.
  const [urlParams, setParams] = useSearchParams()
  const [stored] = useState(() => localStorage.getItem(STORAGE_KEY) ?? '')
  const params = urlParams.size ? urlParams : new URLSearchParams(stored)
  useEffect(() => {
    if (!urlParams.size && stored) setParams(stored, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  // ?country= is an ISO code, 'all' for every country; the US by default.
  const country = params.get('country') ?? 'US'
  const postal = params.get('postal') ?? ''
  const state = params.get('state') ?? ''
  const radius = Number(params.get('within')) || 50
  const unit = usesMiles(country) ? 'miles' : 'km'
  // Nearest first once a postal code gives an origin, unless ?sort=date.
  const sort = params.get('sort') === 'date' ? 'date' : 'distance'
  const view = params.get('view') === 'map' ? 'map' : 'list'

  // Which kinds to show: both unless switched off (?lq=0, ?regular=0).
  const shown = { lq: params.get('lq') !== '0', regular: params.get('regular') !== '0' }

  const [all, setAll] = useState(null)
  const [error, setError] = useState(null)
  // The last postal lookup; it counts only while the fields still hold it.
  const [lookup, setLookup] = useState({})
  const lookupKey = `${country}:${postal}`
  const origin = lookup.key === lookupKey ? lookup.origin : null
  const postalError = lookup.key === lookupKey ? lookup.error : null

  useEffect(() => {
    fetchSetChamps().then(setAll, (err) => setError(err.message))
  }, [])

  // Looked up once typing pauses: postal codes vary in length by country.
  useEffect(() => {
    if (country === 'all' || postal.trim().length < 3) return
    const key = `${country}:${postal}`
    const timer = setTimeout(() => {
      lookupPostal(country, postal).then((origin) => setLookup({ key, origin }), (err) => setLookup({ key, error: err.message }))
    }, 400)
    return () => clearTimeout(timer)
  }, [country, postal])

  const setParamValues = (changes) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    localStorage.setItem(STORAGE_KEY, next.toString())
    setParams(next, { replace: true })
  }
  const setParam = (key, value) => setParamValues({ [key]: value })

  const kinds = KINDS.map(([kind]) => kind).filter((kind) => shown[kind])
  // Memoized so the map redraws when the filters change, not on every render.
  const events = useMemo(() => all && all.filter((e) => (e.kind === 'lq' ? shown.lq : shown.regular)), [all, shown.lq, shown.regular])
  const inCountry = useMemo(() => (events ?? []).filter((e) => country === 'all' || e.country === country), [events, country])
  const countries = [...new Set([...(events ?? []).map((e) => e.country), ...(country === 'all' ? [] : [country])])]
    .sort((a, b) => countryName.of(a).localeCompare(countryName.of(b)))
  const states = [...new Set(inCountry.map((e) => e.state).filter(Boolean))].sort()
  const radiusMiles = unit === 'km' ? radius / KM_PER_MILE : radius
  const rows = useMemo(() => filterSetChamps(inCountry, { state, origin, radius: radiusMiles, sort }), [inCountry, state, origin, radiusMiles, sort])

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Set Championships"
        description="Upcoming Set Championships on Ravensburger Play Hub, worldwide: Local Qualifiers, regular ones, or both. Pick a country and enter a postal code to see the ones near you."
      />

      <div className="flex flex-wrap items-end gap-4 mb-6">
        <label className="text-sm text-gray-600">
          <span className="block mb-1">Country</span>
          <Select value={country} onChange={(e) => setParamValues({ country: e.target.value === 'US' ? '' : e.target.value, postal: '', state: '' })}>
            <option value="all">All countries</option>
            {countries.map((c) => <option key={c} value={c}>{countryName.of(c)}</option>)}
          </Select>
        </label>
        <label className="text-sm text-gray-600">
          <span className="block mb-1">{country === 'US' ? 'ZIP code' : 'Postal code'}</span>
          <Input
            className="w-28"
            maxLength={10}
            placeholder={country === 'US' ? '94612' : ''}
            value={postal}
            onChange={(e) => setParam('postal', e.target.value)}
            disabled={country === 'all'}
          />
        </label>
        <label className="text-sm text-gray-600">
          <span className="block mb-1">Within</span>
          <Select value={radius} onChange={(e) => setParam('within', e.target.value)} disabled={!origin}>
            {RADII.map((r) => <option key={r} value={r}>{r} {unit}</option>)}
          </Select>
        </label>
        <label className="text-sm text-gray-600">
          <span className="block mb-1">Sort by</span>
          <Select value={origin ? sort : 'date'} onChange={(e) => setParam('sort', e.target.value === 'date' ? 'date' : '')} disabled={!origin}>
            <option value="distance">Distance, nearest first</option>
            <option value="date">Date, soonest first</option>
          </Select>
        </label>
        <label className="text-sm text-gray-600">
          <span className="block mb-1">{country === 'US' ? 'State' : 'Region'}</span>
          <Select value={state} onChange={(e) => setParam('state', e.target.value)}>
            <option value="">{country === 'US' ? 'All states' : 'All regions'}</option>
            {states.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </label>
        <fieldset className="flex flex-col gap-1 text-sm text-gray-900">
          <legend className="sr-only">Event types</legend>
          {KINDS.map(([kind, label]) => (
            <label key={kind} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-gray-900"
                checked={shown[kind]}
                onChange={(e) => setParam(kind, e.target.checked ? '' : '0')}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {events && (
          <p className="text-sm text-gray-500 pb-2" aria-live="polite">
            {rows.length} of {events.length} events{origin && `, within ${radius} ${unit} of ${origin.label}`}
          </p>
        )}
      </div>

      {postalError && <p className="text-sm text-red-600 mb-4">{postalError}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!events && !error && <p className="text-sm text-gray-500">Loading events from Play Hub…</p>}
      {kinds.length === 0 && <p className="text-sm text-gray-500">Check at least one event type.</p>}
      {kinds.length > 0 && events && rows.length === 0 && <p className="text-sm text-gray-500">No events match. Try a wider radius or another region.</p>}

      {rows.length > 0 && (
        <Tabs className="mb-4">
          <Tab active={view === 'list'} onClick={() => setParam('view', '')}>List</Tab>
          <Tab active={view === 'map'} onClick={() => setParam('view', 'map')}>Map</Tab>
        </Tabs>
      )}

      {rows.length > 0 && view === 'map' && (
        <Suspense fallback={<p className="text-sm text-gray-500">Loading map…</p>}>
          <SetChampMap rows={rows} origin={origin} formatStart={formatStart} />
          <p className="mt-2 text-xs text-gray-500">Gold dots are Local Qualifiers, dark dots regular Set Championships{origin && ', the red ring is your postal code'}. Select a dot for the event.</p>
        </Suspense>
      )}

      {rows.length > 0 && view === 'list' && (
        <Card className="overflow-x-auto max-sm:px-3">
          <table className={`w-full text-sm ${STACK_TABLE}`}>
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
                <th className="px-4 py-2 font-semibold">Date</th>
                <th className="px-4 py-2 font-semibold">Store</th>
                <th className="px-4 py-2 font-semibold">City</th>
                {origin && <th className="px-4 py-2 font-semibold text-right capitalize">{unit}</th>}
                <th className="px-4 py-2 font-semibold text-right">Entry</th>
                <th className="px-4 py-2 font-semibold text-right">Signed up</th>
                <th className="px-4 py-2 font-semibold">Registration</th>
                <th className="px-4 py-2 font-semibold"><span className="sr-only">Play Hub event</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className={`border-b border-gray-100 last:border-0 ${STACK_ROW}`}>
                  <td className="px-4 py-2 whitespace-nowrap text-gray-900">{formatStart(e.start, e.timezone)}</td>
                  <td className={`px-4 py-2 ${STACK_MAIN}`}>
                    <span className="font-semibold text-gray-900">{e.store}</span>
                    {e.kind === 'lq' && <Badge className="ml-2">Local Qualifier</Badge>}
                    <div className="text-xs text-gray-500">{e.name}</div>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-gray-600">{[e.city, e.state, country === 'all' && e.country].filter(Boolean).join(', ')}</td>
                  {origin && <td className="px-4 py-2 text-right text-gray-900">{Math.round(unit === 'km' ? e.miles * KM_PER_MILE : e.miles)}<span className="sm:hidden"> {unit}</span></td>}
                  <td className="px-4 py-2 text-right text-gray-600">{formatFee(e.costCents, e.currency)}</td>
                  <td className="px-4 py-2 text-right text-gray-600">{e.registered} / {e.capacity}<span className="sm:hidden"> signed up</span></td>
                  <td className={`px-4 py-2 whitespace-nowrap ${e.registrationOpen ? 'text-emerald-700' : 'text-gray-400'}`}>
                    {e.registrationOpen ? (e.registered >= e.capacity ? 'Full' : 'Open') : 'Closed'}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap max-sm:ml-auto">
                    <Button href={playHubEventUrl(e.id)} target="_blank" rel="noreferrer" size="sm" aria-label={`${e.store} event on Play Hub`}>
                      View on Play Hub ↗
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
