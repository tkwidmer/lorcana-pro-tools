import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getToken, subscribeTokens, fetchAllMatchHistory } from '../lib/duelsApi'
import { flagKey, historyFrom, resolveFlags, shareText } from '../lib/reviewFlags'
import { loadFlags, addFlags, removeFlag } from '../lib/reviewFlagsStore'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { InkIcons } from '../components/InkIcons'

// Games flagged from the extension popup. The extension queues flags in
// chrome.storage; bridge.js answers this page's `lorcana_review_request` with
// `lorcana_review_queue`, and this page saves them to the account, then acks
// so the extension drops them.
export function ReviewPage() {
  const { user, isLoading } = useAuth()
  const userId = user?.id
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const [flags, setFlags] = useState(null)
  const [rows, setRows] = useState([])
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(null)

  const reload = useCallback(() => loadFlags().then(setFlags).catch(err => setError(err.message)), [])

  useEffect(() => {
    if (!userId) return
    reload()
    const onMessage = (e) => {
      if (e.source !== window || e.data?.type !== 'lorcana_review_queue' || e.data.flags.length === 0) return
      const queued = e.data.flags
      addFlags(userId, queued)
        .then(() => {
          window.postMessage({ type: 'lorcana_review_ack', keys: queued.map(flagKey) }, '*')
          return reload()
        })
        .catch(err => setError(err.message))
    }
    window.addEventListener('message', onMessage)
    window.postMessage({ type: 'lorcana_review_request' }, '*')
    return () => window.removeEventListener('message', onMessage)
  }, [userId, reload])

  const from = flags ? historyFrom(flags) : null
  useEffect(() => {
    if (!hasToken || !from) return
    fetchAllMatchHistory({ limit: 250, maxPages: Infinity, from })
      .then(setRows)
      .catch(err => setError(`Couldn't load match history (${err.message})`))
  }, [hasToken, from])

  const resolved = useMemo(() => resolveFlags(flags ?? [], rows), [flags, rows])

  const copy = (text, key) => navigator.clipboard.writeText(text).then(() => setCopied(key))
  const remove = (flag) => removeFlag(userId, flag).then(reload).catch(err => setError(err.message))

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Review Queue"
        description="Games you flagged in the InkbornForge extension, with their duels.ink replays, ready to go through with a coach."
        actions={resolved.some(f => f.replayLink) && (
          <Button variant="primary" onClick={() => copy(shareText(resolved), 'all')}>
            {copied === 'all' ? 'Copied' : 'Copy all replay links'}
          </Button>
        )}
      />

      {!isLoading && !user && (
        <p className="text-gray-600"><Link to="/login" className="underline">Sign in</Link> to save and see your flagged games.</p>
      )}
      {error && <p className="text-red-700 mb-4">{error}</p>}
      {user && !hasToken && flags?.length > 0 && (
        <p className="text-gray-600 mb-4">
          Add your duels.ink API token in <Link to="/settings" className="underline">Settings</Link> to see each game's opponent and the replay of games flagged while playing.
        </p>
      )}

      {flags?.length === 0 && (
        <p className="text-gray-600">
          Nothing flagged yet. On a duels.ink game or replay, open the <Link to="/extension" className="underline">InkbornForge extension</Link> and press Flag for review.
        </p>
      )}

      {resolved.length > 0 && (
        <ul className="divide-y divide-gray-200 border border-gray-200 rounded bg-white">
          {resolved.map(f => (
            <li key={flagKey(f)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold text-gray-900">
                  {f.row ? (
                    <>
                      <span className={f.row.result === 'win' ? 'text-green-700' : 'text-red-700'}>{f.row.result}</span>
                      <span>vs {f.row.opp_display_name}</span>
                      <InkIcons colors={f.row.opp_deck_colors} size={16} />
                    </>
                  ) : (
                    <span>{f.kind === 'game' ? 'Game' : 'Replay'}</span>
                  )}
                </div>
                {f.note && <p className="text-sm text-gray-700 whitespace-pre-line">{f.note}</p>}
                <p className="text-xs text-gray-500">Flagged {new Date(f.created_at).toLocaleString()}</p>
              </div>
              {f.replayLink ? (
                <>
                  <Button size="sm" href={f.replayLink} target="_blank" rel="noreferrer">Open replay</Button>
                  <Button size="sm" variant="quiet" onClick={() => copy(f.replayLink, flagKey(f))}>
                    {copied === flagKey(f) ? 'Copied' : 'Copy link'}
                  </Button>
                </>
              ) : (
                <span className="text-xs text-gray-500">{hasToken ? 'Replay not in your history yet' : 'Replay needs your duels.ink token'}</span>
              )}
              <Button size="sm" variant="danger" onClick={() => remove(f)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
