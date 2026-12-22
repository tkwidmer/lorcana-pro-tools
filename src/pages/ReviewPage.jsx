import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getToken, subscribeTokens, fetchAllMatchHistory, fetchReplay } from '../lib/duelsApi'
import { NOTE_MAX, flagKey, flagsFromLinks, detailsFromReplay, historyFrom, resolveFlags, detailsToSave, shareText } from '../lib/reviewFlags'
import { loadFlags, addFlags, updateFlag, removeFlag, loadShareToken, createShareToken, deleteShareToken } from '../lib/reviewFlagsStore'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Input, Textarea } from '../components/ui/Field'
import { ReviewFlagList } from '../components/ReviewFlagList'
import { ShareWithCoach } from '../components/ShareWithCoach'
import { trackUsage } from '../lib/usage'

// Games flagged from the extension popup, or pasted here as duels.ink links
// (flagsFromLinks). The extension queues flags in
// chrome.storage; bridge.js answers this page's `lorcana_review_request` with
// `lorcana_review_queue`, and this page saves them to the account, then acks
// so the extension drops them. A share link shows the same list to a coach
// (ReviewSharedPage). Archive takes a game out of the queue without deleting
// it; the coach still sees it under Archived.
export function ReviewPage() {
  const { user } = useAuth()
  const userId = user?.id
  const hasToken = !!useSyncExternalStore(subscribeTokens, getToken)
  const [flags, setFlags] = useState(null)
  const [rows, setRows] = useState([])
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(null)
  const [editing, setEditing] = useState(null) // { key, note }
  const [shareToken, setShareToken] = useState(null)
  const [links, setLinks] = useState('')

  const fail = (err) => setError(err.message)
  const reload = useCallback(() => loadFlags().then(setFlags).catch(fail), [])

  useEffect(() => {
    if (!userId) return
    reload()
    loadShareToken().then(setShareToken).catch(fail)
    const onMessage = (e) => {
      if (e.source !== window || e.data?.type !== 'lorcana_review_queue' || e.data.flags.length === 0) return
      const queued = e.data.flags
      addFlags(userId, queued)
        .then(() => {
          trackUsage('tool_used', { tool: '/review', action: 'flag_saved' })
          window.postMessage({ type: 'lorcana_review_ack', keys: queued.map(flagKey) }, '*')
          return reload()
        })
        .catch(fail)
    }
    window.addEventListener('message', onMessage)
    window.postMessage({ type: 'lorcana_review_request' }, '*')
    return () => window.removeEventListener('message', onMessage)
  }, [userId, reload])

  // Archived flags already carry what history resolved, so only the active
  // ones set how far back to fetch.
  const from = flags ? historyFrom(flags.filter(f => !f.archived_at)) : null
  useEffect(() => {
    if (!hasToken || !from) return
    fetchAllMatchHistory({ limit: 250, maxPages: Infinity, from })
      .then(setRows)
      .catch(err => setError(`Couldn't load match history (${err.message})`))
  }, [hasToken, from])

  const resolved = useMemo(() => resolveFlags(flags ?? [], rows), [flags, rows])
  const active = resolved.filter(f => !f.archived_at)
  const archived = resolved.filter(f => f.archived_at)

  // Save what history resolved onto the flags, so the coach's view has it.
  useEffect(() => {
    const pending = detailsToSave(resolved)
    if (pending.length === 0) return
    Promise.all(pending.map(({ flag, details }) => updateFlag(userId, flag, details))).then(reload).catch(fail)
  }, [resolved, userId, reload])

  const addLinks = (e) => {
    e.preventDefault()
    const pasted = flagsFromLinks(links)
    if (pasted.length === 0) return setError('No duels.ink replay link found. Paste a replay link (https://duels.ink/replay/…), not a /game/ link.')
    setError(null)
    addFlags(userId, pasted).then(() => {
      trackUsage('tool_used', { tool: '/review', action: 'flag_saved' })
      setLinks('')
      return reload()
    }).catch(fail)
  }
  // A replay flag resolves from its own replay file: no token, any age.
  useEffect(() => {
    const pending = (flags ?? []).filter(f => f.kind === 'replay' && f.opp_name == null)
    if (pending.length === 0) return
    Promise.all(pending.map(f => fetchReplay(f.duels_id).then(replay => updateFlag(userId, f, detailsFromReplay(replay)))))
      .then(reload).catch(fail)
  }, [flags, userId, reload])

  const copy = (text, key) => navigator.clipboard.writeText(text).then(() => setCopied(key))
  const setArchived = (flag, archived) => updateFlag(userId, flag, { archived_at: archived ? new Date().toISOString() : null })
    .then(reload).catch(fail)
  const remove = (flag) => {
    if (!window.confirm('Delete this game from your review queue for good? Your coach will no longer see it.')) return
    removeFlag(userId, flag).then(reload).catch(fail)
  }
  const saveNote = (flag) => updateFlag(userId, flag, { note: editing.note.trim() })
    .then(() => { setEditing(null); return reload() })
    .catch(fail)
  const share = () => createShareToken(userId).then(setShareToken).catch(fail)
  const stopSharing = () => deleteShareToken(userId).then(() => setShareToken(null)).catch(fail)
  const shareUrl = shareToken && `${window.location.origin}/review/shared/${shareToken}`

  const renderNote = (f) => editing?.key === flagKey(f) ? (
    <div className="my-1 space-y-2">
      <Textarea rows={3} maxLength={NOTE_MAX} value={editing.note} autoFocus className="w-full max-w-2xl"
        onChange={e => setEditing({ ...editing, note: e.target.value })} />
      <div className="flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => saveNote(f)}>Save note</Button>
        <Button size="sm" variant="quiet" onClick={() => setEditing(null)}>Cancel</Button>
        <span className="text-xs text-gray-500">{editing.note.length}/{NOTE_MAX}</span>
      </div>
    </div>
  ) : (
    f.note && <p className="text-sm text-gray-700 whitespace-pre-line">{f.note}</p>
  )

  const noReplay = hasToken ? 'Replay not in your history yet' : 'Replay needs your duels.ink token'

  const renderActions = (f) => (
    <>
      {editing?.key !== flagKey(f) && (
        <Button size="sm" variant="quiet" onClick={() => setEditing({ key: flagKey(f), note: f.note })}>
          {f.note ? 'Edit note' : 'Add note'}
        </Button>
      )}
      {f.archived_at ? (
        <>
          <Button size="sm" variant="quiet" onClick={() => setArchived(f, false)}>Restore</Button>
          <Button size="sm" variant="danger" onClick={() => remove(f)}>Delete</Button>
        </>
      ) : (
        <Button size="sm" onClick={() => setArchived(f, true)}>Archive</Button>
      )}
    </>
  )

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Review Queue"
        description="Games you flagged in the InkbornForge extension or pasted as replay links, with their duels.ink replays, ready to go through with a coach."
        actions={active.some(f => f.replayLink) && (
          <Button onClick={() => copy(shareText(active), 'all')}>
            {copied === 'all' ? 'Copied' : 'Copy all replay links'}
          </Button>
        )}
      />

      {error && <p className="text-red-700 mb-4">{error}</p>}
      {!hasToken && flags?.length > 0 && (
        <p className="text-gray-600 mb-4">
          Add your duels.ink API token in <Link to="/settings" className="underline">Settings</Link> to see each game's opponent and the replay of games flagged while playing.
        </p>
      )}

      {flags && (
        <ShareWithCoach
          className="mb-6"
          url={shareUrl}
          sharedText="Anyone with this link sees your queue as it is now, notes and archived games included, and can leave a comment on each game, without signing in."
          onCreate={share}
          onStop={stopSharing}
        />
      )}

      {flags && (
        <form onSubmit={addLinks} className="flex flex-wrap items-center gap-2 mb-6">
          <Input value={links} onChange={e => setLinks(e.target.value)} aria-label="duels.ink replay links"
            placeholder="Paste duels.ink replay links" className="flex-1 min-w-64 max-w-2xl" />
          <Button type="submit" variant="primary" disabled={!links.trim()}>Add to queue</Button>
        </form>
      )}

      {flags && active.length === 0 && (
        <p className="text-gray-600 mb-6">
          Nothing in your queue. Paste a duels.ink replay link above (not a game link), or on a duels.ink game or replay open the <Link to="/extension" className="underline">InkbornForge extension</Link> and press Flag for review.
        </p>
      )}

      {active.length > 0 && <ReviewFlagList flags={active} noReplay={noReplay} renderNote={renderNote} renderActions={renderActions} />}

      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer font-display uppercase tracking-wide text-gray-900 mb-2">Archived ({archived.length})</summary>
          <ReviewFlagList flags={archived} noReplay={noReplay} renderNote={renderNote} renderActions={renderActions} />
        </details>
      )}
    </div>
  )
}
