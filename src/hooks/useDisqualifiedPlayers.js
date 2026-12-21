import { useEffect, useState } from 'react'
import { fetchDisqualifiedPlayers, SHOW_DISQUALIFICATIONS } from '../lib/tournamentHistoryApi'

// A Map of player id to the Play Hub ids of the archived events they were
// marked disqualified from: one public read per page load, shared by every DqBadge
// and the caster notes. null until it loads,
// and if it fails (the tag is best-effort, like the pairing badges).
let players = null
let request = null

export function useDisqualifiedPlayers() {
  const [map, setMap] = useState(players)
  useEffect(() => {
    if (!SHOW_DISQUALIFICATIONS || players) return
    request ??= fetchDisqualifiedPlayers().then((r) => (players = new Map(Object.entries(r.players))))
    let live = true
    request.then((s) => { if (live) setMap(s) }).catch((err) => console.error('Failed to load disqualified players:', err))
    return () => { live = false }
  }, [])
  return map
}
