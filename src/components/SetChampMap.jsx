import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { playHubEventUrl } from '../lib/setChampionships'

// Canvas colors do not follow the theme: forge gold and ink, as in index.css.
const COLORS = { lq: '#b5832a', regular: '#17171a' }

// What a marker's popup says. Store and event names come from Play Hub, so
// they go in as text, never as HTML.
function popup(event, formatStart) {
  const box = document.createElement('div')
  const line = (text, bold) => {
    const el = box.appendChild(document.createElement('div'))
    el.textContent = text
    if (bold) el.style.fontWeight = '600'
  }
  line(event.store, true)
  line(event.name)
  line(formatStart(event.start, event.timezone))
  line([event.city, event.state].filter(Boolean).join(', '))
  line(`${event.registered} / ${event.capacity} signed up${event.kind === 'lq' ? ' · Local Qualifier' : ''}`)
  const link = box.appendChild(document.createElement('a'))
  link.href = playHubEventUrl(event.id)
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.textContent = 'View on Play Hub ↗'
  return box
}

// The page's filtered events on an OpenStreetMap map, one dot each (gold for
// a Local Qualifier), with the postal code's origin as a ring. The view fits
// the dots whenever the filters change.
// ponytail: one canvas dot per event, no clustering; stores that share a
// street address overlap. Add leaflet.markercluster if that hides events.
export default function SetChampMap({ rows, origin, formatStart }) {
  const container = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)

  useEffect(() => {
    map.current = L.map(container.current, { preferCanvas: true, worldCopyJump: true }).setView([20, 0], 2)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current)
    layer.current = L.featureGroup().addTo(map.current)
    return () => map.current.remove()
  }, [])

  useEffect(() => {
    layer.current.clearLayers()
    // Local Qualifiers last, so they draw on top of a regular event at the same store.
    for (const event of [...rows].sort((a, b) => (a.kind === 'lq') - (b.kind === 'lq'))) {
      L.circleMarker([event.lat, event.lon], { radius: 6, color: '#ffffff', weight: 1, fillColor: COLORS[event.kind], fillOpacity: 0.9 })
        .bindPopup(() => popup(event, formatStart))
        .addTo(layer.current)
    }
    if (origin) L.circleMarker([origin.lat, origin.lon], { radius: 10, color: '#dc2626', weight: 3, fill: false, interactive: false }).addTo(layer.current)
    if (layer.current.getLayers().length) map.current.fitBounds(layer.current.getBounds(), { padding: [30, 30], maxZoom: 12 })
  }, [rows, origin, formatStart])

  // `isolate` keeps Leaflet's z-indexed panes under the nav's dropdowns.
  return <div ref={container} className="isolate h-[70vh] w-full border border-gray-200" role="application" aria-label="Map of Set Championships" />
}
