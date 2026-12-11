import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchSetChamps } from '../lib/tournamentApi'
import { filterSetChamps, playHubEventUrl } from '../lib/setChampionships'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input, Select } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'

const KINDS = [['lq', 'Local Qualifiers'], ['regular', 'Regular Set Championships']]
const RADII = [25, 50, 100, 250]
const ZIP_RE = /^\d{5}$/

// A US ZIP code's coordinates and place name. Every Local Qualifier is in the
// US, so a US-only lookup covers the list.
async function lookupZip(zip) {
  const response = await fetch(`https://api.zippopotam.us/us/${zip}`)
  if (response.status === 404) throw new Error(`No US ZIP code ${zip}`)
  if (!response.ok) throw new Error(`ZIP lookup failed (${response.status})`)
  const place = (await response.json()).places[0]
  return { lat: Number(place.latitude), lon: Number(place.longitude), label: `${place['place name']}, ${place['state abbreviation']}` }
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
  const [params, setParams] = useSearchParams()
  const zip = params.get('zip') ?? ''
  const state = params.get('state') ?? ''
  const radius = Number(params.get('miles')) || 50
  // Nearest first once a ZIP code gives an origin, unless ?sort=date.
  const sort = params.get('sort') === 'date' ? 'date' : 'distance'

  // Which kinds to show: Local Qualifiers unless switched off (?lq=0),
  // regular Set Championships when switched on (?regular=1).
  const shown = { lq: params.get('lq') !== '0', regular: params.get('regular') === '1' }

  // Each kind's rows, fetched the first time its box is checked.
  const [loaded, setLoaded] = useState({})
  const [error, setError] = useState(null)
  // The last ZIP lookup; it counts only while the field still holds that ZIP.
  const [lookup, setLookup] = useState({})
  const origin = lookup.zip === zip ? lookup.origin : null
  const zipError = lookup.zip === zip ? lookup.error : null

  useEffect(() => {
    if (!shown.lq) return
    fetchSetChamps('lq').then((rows) => setLoaded((l) => ({ ...l, lq: rows })), (err) => setError(err.message))
  }, [shown.lq])

  useEffect(() => {
    if (!shown.regular) return
    fetchSetChamps('regular').then((rows) => setLoaded((l) => ({ ...l, regular: rows })), (err) => setError(err.message))
  }, [shown.regular])

  useEffect(() => {
    if (!ZIP_RE.test(zip)) return
    lookupZip(zip).then((origin) => setLookup({ zip, origin }), (err) => setLookup({ zip, error: err.message }))
  }, [zip])

  const setParam = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const kinds = KINDS.map(([kind]) => kind).filter((kind) => shown[kind])
  const events = kinds.every((kind) => loaded[kind]) ? kinds.flatMap((kind) => loaded[kind]) : null
  const states = events ? [...new Set(events.map((e) => e.state))].sort() : []
  const rows = events ? filterSetChamps(events, { state, origin, radius, sort }) : []

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Set Championships"
        description="Upcoming US Set Championships on Ravensburger Play Hub: Local Qualifiers, regular ones, or both. Enter a ZIP code to see the ones near you."
      />

      <div className="flex flex-wrap items-end gap-4 mb-6">
        <label className="text-sm text-gray-600">
          <span className="block mb-1">ZIP code</span>
          <Input
            className="w-28"
            inputMode="numeric"
            maxLength={5}
            placeholder="94612"
            value={zip}
            onChange={(e) => setParam('zip', e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <label className="text-sm text-gray-600">
          <span className="block mb-1">Within</span>
          <Select value={radius} onChange={(e) => setParam('miles', e.target.value)} disabled={!origin}>
            {RADII.map((r) => <option key={r} value={r}>{r} miles</option>)}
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
          <span className="block mb-1">State</span>
          <Select value={state} onChange={(e) => setParam('state', e.target.value)}>
            <option value="">All states</option>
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
                onChange={(e) => setParam(kind, kind === 'lq' ? (e.target.checked ? '' : '0') : (e.target.checked ? '1' : ''))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {events && (
          <p className="text-sm text-gray-500 pb-2" aria-live="polite">
            {rows.length} of {events.length} events{origin && `, within ${radius} miles of ${origin.label}`}
          </p>
        )}
      </div>

      {zipError && <p className="text-sm text-red-600 mb-4">{zipError}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!events && !error && <p className="text-sm text-gray-500">Loading events from Play Hub…</p>}
      {kinds.length === 0 && <p className="text-sm text-gray-500">Check at least one event type.</p>}
      {kinds.length > 0 && events && rows.length === 0 && <p className="text-sm text-gray-500">No events match. Try a wider radius or another state.</p>}

      {rows.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
                <th className="px-4 py-2 font-semibold">Date</th>
                <th className="px-4 py-2 font-semibold">Store</th>
                <th className="px-4 py-2 font-semibold">City</th>
                {origin && <th className="px-4 py-2 font-semibold text-right">Miles</th>}
                <th className="px-4 py-2 font-semibold text-right">Entry</th>
                <th className="px-4 py-2 font-semibold text-right">Signed up</th>
                <th className="px-4 py-2 font-semibold">Registration</th>
                <th className="px-4 py-2 font-semibold"><span className="sr-only">Play Hub event</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2 whitespace-nowrap text-gray-900">{formatStart(e.start, e.timezone)}</td>
                  <td className="px-4 py-2">
                    <span className="font-semibold text-gray-900">{e.store}</span>
                    {e.kind === 'lq' && <Badge className="ml-2">Local Qualifier</Badge>}
                    <div className="text-xs text-gray-500">{e.name}</div>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-gray-600">{e.city}, {e.state}</td>
                  {origin && <td className="px-4 py-2 text-right text-gray-900">{Math.round(e.miles)}</td>}
                  <td className="px-4 py-2 text-right text-gray-600">{formatFee(e.costCents, e.currency)}</td>
                  <td className="px-4 py-2 text-right text-gray-600">{e.registered} / {e.capacity}</td>
                  <td className={`px-4 py-2 whitespace-nowrap ${e.registrationOpen ? 'text-emerald-700' : 'text-gray-400'}`}>
                    {e.registrationOpen ? (e.registered >= e.capacity ? 'Full' : 'Open') : 'Closed'}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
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
