import { useEffect, useState } from 'react'
import { fetchPublicTable, subscribeToTable, logStreamEvent } from '../lib/streamTables'

// A stream table as its sessionless surfaces (the OBS view, the controller,
// the caster notes) follow it: the public read, then every broadcast of the
// row. A failed first read is returned as `error` and logged for `surface`.
// `skip` leaves the table alone (the caster notes' archive-only mode).
export function usePublicStreamTable(tableId, surface, skip = false) {
  const [row, setRow] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    if (skip) return
    fetchPublicTable(tableId).then(setRow).catch(e => { setError(e.message); logStreamEvent(tableId, surface, 'load_failed', e.message) })
    return subscribeToTable(tableId, surface, setRow)
  }, [tableId, surface, skip])
  return { row, error, setError }
}
