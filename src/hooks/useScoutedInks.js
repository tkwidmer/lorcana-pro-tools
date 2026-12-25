import { useEffect, useMemo, useState } from 'react'
import { resolveScouted } from '../lib/scoutedInks'
import { loadScouted, saveScouted, loadScoutingTeam } from '../lib/scoutedInksStore'

const NO_ROWS = []

// Ink scouting for one event: the signed-in user's and their scouting team's
// inks for its players (`scouted`, from resolveScouted()), reloaded every 60
// seconds, and `scout`, what the scouting pickers take: { signedIn, save }.
// Load and save failures go to `onError` as a message.
export function useScoutedInks(userId, eventId, onError) {
  const [data, setData] = useState({ eventId: null, rows: [] })
  const rows = data.eventId === eventId ? data.rows : NO_ROWS
  const [names, setNames] = useState({})
  const scouted = useMemo(() => resolveScouted(rows, userId, names), [rows, userId, names])
  useEffect(() => {
    if (!userId || !eventId) return
    const fail = (err) => onError(`Failed to load scouted inks: ${err.message}`)
    const load = () => loadScouted(eventId).then((loaded) => setData({ eventId, rows: loaded })).catch(fail)
    load()
    loadScoutingTeam().then((team) => setNames(Object.fromEntries((team?.members ?? []).map((m) => [m.id, m.name])))).catch(fail)
    // Teammates' scouting arrives on the same 60s beat as the matches.
    const id = setInterval(load, 60000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, eventId])
  const scout = {
    signedIn: Boolean(userId),
    save: (playerId, inks) => {
      const mine = (r) => r.user_id === userId && r.player_id === String(playerId)
      setData({ eventId, rows: [...rows.filter((r) => !mine(r)), ...(inks.length ? [{ user_id: userId, player_id: String(playerId), inks, updated_at: new Date().toISOString() }] : [])] })
      saveScouted(userId, eventId, playerId, inks).catch((err) => onError(`Failed to save scouted inks: ${err.message}`))
    },
  }
  return { scouted, scout }
}
