import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { NOTE_MAX, flagKey, resolveFlags, shareText } from '../lib/reviewFlags'
import { loadSharedFlags, saveSharedComment } from '../lib/reviewFlagsStore'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Textarea } from '../components/ui/Field'
import { ReviewFlagList, CoachComment } from '../components/ReviewFlagList'

// A coach's view of someone's Review Queue, from the share link
// (/review/shared/:token). No sign-in: get_shared_review() returns the
// owner's flags for a live token and null once they stop sharing. The coach
// reads everything and writes one thing, a comment per game
// (set_shared_review_comment()).
export function ReviewSharedPage() {
  const { token } = useParams()
  const [flags, setFlags] = useState(undefined)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(null) // { key, comment }

  const fail = (err) => setError(err.message)
  const reload = useCallback(() => loadSharedFlags(token).then(setFlags).catch(fail), [token])
  useEffect(() => { reload() }, [reload])

  const saveComment = (flag) => saveSharedComment(token, flag, editing.comment.trim())
    .then(() => { setEditing(null); return reload() })
    .catch(fail)

  const renderComment = (f) => editing?.key === flagKey(f) ? (
    <div className="my-1 space-y-2">
      <Textarea rows={3} maxLength={NOTE_MAX} value={editing.comment} autoFocus aria-label="Your comment" className="w-full max-w-2xl"
        onChange={e => setEditing({ ...editing, comment: e.target.value })} />
      <div className="flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => saveComment(f)}>Save comment</Button>
        <Button size="sm" variant="quiet" onClick={() => setEditing(null)}>Cancel</Button>
        <span className="text-xs text-gray-500">{editing.comment.length}/{NOTE_MAX}</span>
      </div>
    </div>
  ) : (
    <CoachComment flag={f} />
  )

  const renderActions = (f) => editing?.key !== flagKey(f) && (
    <Button size="sm" variant="quiet" onClick={() => setEditing({ key: flagKey(f), comment: f.coach_comment })}>
      {f.coach_comment ? 'Edit comment' : 'Add comment'}
    </Button>
  )

  const resolved = useMemo(() => resolveFlags(flags ?? [], []), [flags])
  const active = resolved.filter(f => !f.archived_at)
  const archived = resolved.filter(f => f.archived_at)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Review Queue"
        description="Games a player flagged to go through with you, each with its duels.ink replay and their notes. Leave a comment on any game and they'll see it in their queue."
        actions={active.some(f => f.replayLink) && (
          <Button onClick={() => navigator.clipboard.writeText(shareText(active)).then(() => setCopied(true))}>
            {copied ? 'Copied' : 'Copy all replay links'}
          </Button>
        )}
      />
      {error && <p className="text-red-700 mb-4">{error}</p>}
      {flags === null && <p className="text-gray-600">This link isn't shared anymore. Ask the player for a new one.</p>}
      {flags && active.length === 0 && <p className="text-gray-600">Nothing flagged right now.</p>}
      {active.length > 0 && <ReviewFlagList flags={active} noReplay="Replay not available yet" renderComment={renderComment} renderActions={renderActions} />}
      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer font-display uppercase tracking-wide text-gray-900 mb-2">Archived ({archived.length})</summary>
          <ReviewFlagList flags={archived} noReplay="Replay not available yet" renderComment={renderComment} renderActions={renderActions} />
        </details>
      )}
    </div>
  )
}
