import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { resolveFlags, shareText } from '../lib/reviewFlags'
import { loadSharedFlags } from '../lib/reviewFlagsStore'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { ReviewFlagList } from '../components/ReviewFlagList'

// A coach's read-only view of someone's Review Queue, from the share link
// (/review/shared/:token). No sign-in: get_shared_review() returns the
// owner's flags for a live token and null once they stop sharing.
export function ReviewSharedPage() {
  const { token } = useParams()
  const [flags, setFlags] = useState(undefined)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    loadSharedFlags(token).then(setFlags).catch(err => setError(err.message))
  }, [token])

  const resolved = useMemo(() => resolveFlags(flags ?? [], []), [flags])
  const active = resolved.filter(f => !f.archived_at)
  const archived = resolved.filter(f => f.archived_at)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Review Queue"
        description="Games a player flagged to go through with you, each with its duels.ink replay and their notes."
        actions={active.some(f => f.replayLink) && (
          <Button onClick={() => navigator.clipboard.writeText(shareText(active)).then(() => setCopied(true))}>
            {copied ? 'Copied' : 'Copy all replay links'}
          </Button>
        )}
      />
      {error && <p className="text-red-700">{error}</p>}
      {flags === null && <p className="text-gray-600">This link isn't shared anymore. Ask the player for a new one.</p>}
      {flags && active.length === 0 && <p className="text-gray-600">Nothing flagged right now.</p>}
      {active.length > 0 && <ReviewFlagList flags={active} noReplay="Replay not available yet" />}
      {archived.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer font-display uppercase tracking-wide text-gray-900 mb-2">Archived ({archived.length})</summary>
          <ReviewFlagList flags={archived} noReplay="Replay not available yet" />
        </details>
      )}
    </div>
  )
}
