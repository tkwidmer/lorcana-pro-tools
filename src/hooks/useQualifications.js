import { useEffect, useState } from 'react'
import { fetchQualifications } from '../lib/tournamentHistoryApi'
import { qualificationsByPlayer } from '../lib/resultsArchive'

// Every championship and Worlds invite earned at the season's DLCs and CCQs, as
// { list, byPlayer } (a Map of player id to that player's invites): one
// public read per page load, shared by every QualBadges. null until it
// loads, and if it fails (the tag is best-effort, like the DQ mark).
let loaded = null
let request = null

export function useQualifications() {
  const [data, setData] = useState(loaded)
  useEffect(() => {
    if (loaded) return
    request ??= fetchQualifications().then((r) => (loaded = { list: r.qualifications, byPlayer: qualificationsByPlayer(r.qualifications) }))
    let live = true
    request.then((d) => { if (live) setData(d) }).catch((err) => console.error('Failed to load qualifications:', err))
    return () => { live = false }
  }, [])
  return data
}
