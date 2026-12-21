import { useEffect, useState } from 'react'
import { fetchDisqualifiedPlayers } from '../lib/tournamentHistoryApi'

// A Map of player id to the number of archived events they were marked
// disqualified from: one public read per page load, shared by every DqBadge
// and the caster notes. null until it loads,
// and if it fails (the tag is best-effort, like the pairing badges).
let counts = null
let request = null

export function useDisqualifiedPlayers() {
  const [map, setMap] = useState(counts)
  useEffect(() => {
    if (counts) return
    request ??= fetchDisqualifiedPlayers().then((r) => (counts = new Map(Object.entries(r.counts))))
    let live = true
    request.then((s) => { if (live) setMap(s) }).catch((err) => console.error('Failed to load disqualified players:', err))
    return () => { live = false }
  }, [])
  return map
}
