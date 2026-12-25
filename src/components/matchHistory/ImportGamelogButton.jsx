import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { importGamelog } from '../../lib/gamelogImport'
import { canImportGamelog, gamelogMeta } from '../../lib/matchHistory'
import { readDeckNames, readMyName } from '../../lib/matchHistoryStore'
import { trackUsage } from '../../lib/usage'

// A row's "↗ Gamelog": imports that one game into Analytics and goes there.
export function ImportGamelogButton({ game }) {
  const navigate = useNavigate()
  const [status, setStatus] = useState(null) // null | 'loading' | 'error'

  if (!canImportGamelog(game)) return null

  async function handleImport() {
    setStatus('loading')
    try {
      await importGamelog(game.gamelog_id, gamelogMeta(game, { myName: readMyName(), deckNames: readDeckNames() }))
      trackUsage('tool_used', { tool: '/match-history', action: 'gamelogs_imported' })
      navigate('/analytics')
    } catch {
      setStatus('error')
      setTimeout(() => setStatus(null), 3000)
    }
  }

  return (
    <button
      onClick={handleImport}
      disabled={status === 'loading'}
      className="text-xs text-gray-400 hover:text-gray-900 transition-colors disabled:opacity-40 whitespace-nowrap"
      title="Import gamelog into Analytics"
    >
      {status === 'loading' ? 'Importing…' : status === 'error' ? 'Failed' : '↗ Gamelog'}
    </button>
  )
}
