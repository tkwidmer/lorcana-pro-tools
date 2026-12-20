import { formatTiebreakers } from '../lib/tournamentApi'
import { useRphLink } from '../hooks/useRphLink'
import { CutOutlook } from './CutOutlook'
import { Button } from './ui/Button'
import { Card } from './ui/Card'

// The linked Play Hub player's standing, tiebreakers and cut outlook, shown
// above an event's tabs when they are in it (Settings → Play Hub account).
// `standings` are the same rows as the page's table, so it moves with it.
export function MyStanding({ standings, matches, structure, onOpen }) {
  const { link } = useRphLink()
  const me = link && standings?.find((e) => String(e.player.id) === link.playerId)
  if (!me || !structure) return null
  const t = formatTiebreakers(me, structure.tiebreakers)
  return (
    <div className="space-y-3 mb-4">
      <Card className="p-5 border-forge">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <p className="text-xs font-display uppercase tracking-wide text-forge-ink">Your standing</p>
            <p className="text-lg font-bold text-gray-900">{me.user_event_status.best_identifier}</p>
            <p className="text-sm text-gray-500">{me.rank == null ? 'Not ranked yet' : `Rank #${me.rank} of ${standings.length}`}</p>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {[['Record', me.match_record], ['Pts', me.match_points], ...(me.rank == null ? [] : t.ordered.map((o) => [o.label, `${o.value}%`]))].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd className="font-mono font-semibold text-gray-900">{value ?? '—'}</dd>
              </div>
            ))}
          </dl>
          {onOpen && <Button size="sm" variant="secondary" onClick={() => onOpen(me)}>Matches</Button>}
        </div>
      </Card>
      <CutOutlook standings={standings} matches={matches} structure={structure} playerId={me.player.id} />
    </div>
  )
}
