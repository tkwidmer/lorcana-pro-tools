import { useEffect, useState } from 'react'
import { fetchDisqualifiedPlayers } from '../lib/tournamentHistoryApi'

// The ids of every player marked disqualified from an archived event: one
// public read per page load, shared by every DqBadge. Empty until it loads,
// and if it fails (the tag is best-effort, like the pairing badges).
let ids = null
let request = null

export function useDisqualifiedPlayers() {
  const [set, setSet] = useState(ids)
  useEffect(() => {
    if (ids) return
    request ??= fetchDisqualifiedPlayers().then((r) => (ids = new Set(r.playerIds)))
    let live = true
    request.then((s) => { if (live) setSet(s) }).catch((err) => console.error('Failed to load disqualified players:', err))
    return () => { live = false }
  }, [])
  return set
}
