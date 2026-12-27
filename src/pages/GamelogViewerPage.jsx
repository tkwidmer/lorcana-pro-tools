import { useState, useEffect, useSyncExternalStore } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { fetchGamelogBuffer, getToken, subscribeTokens } from '../lib/duelsApi'
import { decompressGzip } from '../lib/parseGamelog'
import { summarizeGamelog } from '../lib/gamelogSummary'
import { toSeat } from '../lib/gamelogEntries'
import { PageHeader } from '../components/ui/PageHeader'
import { MulliganHands, CardCountsTable } from '../components/gamelog/PlayerCards'
import { RawStructureInspector } from '../components/gamelog/RawStructureInspector'

function PlayerSection({ name, data, isWinner }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <h2 className="font-display text-lg font-medium uppercase tracking-wide text-gray-900">{name}</h2>
        {isWinner && <span className="text-xs font-semibold px-2 py-0.5 rounded bg-green-100 text-green-800">Winner</span>}
      </div>
      <MulliganHands data={data} />
      <CardCountsTable cardList={data.cardList} />
    </div>
  )
}

export function GamelogViewerPage() {
  const [searchParams] = useSearchParams()
  const gameId = searchParams.get('id')
  // Tokens load after sign-in resolves, so on a direct visit there is none at first render.
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [parsed, setParsed] = useState(null)
  const [rawLogs, setRawLogs] = useState(null)

  useEffect(() => {
    if (!gameId || !hasToken) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus('loading')
    fetchGamelogBuffer(gameId)
      .then(buf => decompressGzip(buf))
      .then(text => {
        const logs = JSON.parse(text)
        setRawLogs(logs)
        setParsed(summarizeGamelog(logs))
        setStatus('done')
      })
      .catch(e => {
        setError(e.message)
        setStatus('error')
      })
  }, [gameId, hasToken])

  if (!hasToken) {
    return (
      <div className="w-full px-6 py-12 text-sm text-gray-600">
        Add your duels.ink API token in <Link to="/settings" className="underline">Settings</Link> first.
      </div>
    )
  }

  if (!gameId) {
    return (
      <div className="w-full px-6 py-12 text-sm text-gray-600">No game ID specified.</div>
    )
  }

  return (
    <div className="w-full px-6 py-8">
      <Link to="/match-history" className="inline-block text-sm font-medium text-forge-ink hover:underline mb-3">← Match History</Link>
      <PageHeader title="Gamelog" description={<span className="text-xs font-mono">{gameId}</span>} />

      {status === 'loading' && <p className="text-sm text-gray-500">Fetching gamelog…</p>}

      {status === 'error' && (
        <div className="border border-red-200 bg-red-50 rounded-lg p-4 text-sm text-red-700">{error}</div>
      )}

      {status === 'done' && parsed && (
        <div className="space-y-10">
          <div className="text-sm text-gray-500">
            {parsed.turnCount} turns · {rawLogs?.length ?? 0} events
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <PlayerSection name={parsed.p1Name} data={parsed.p1} isWinner={toSeat(parsed.winner) === 1} />
            <PlayerSection name={parsed.p2Name} data={parsed.p2} isWinner={toSeat(parsed.winner) === 2} />
          </div>

          <RawStructureInspector rawLogs={rawLogs} />
        </div>
      )}
    </div>
  )
}
