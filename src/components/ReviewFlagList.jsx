import { useState } from 'react'
import { flagKey } from '../lib/reviewFlags'
import { Button } from './ui/Button'
import { InkIcons } from './InkIcons'

// Resolved review flags (reviewFlags.js resolveFlags), shared by the owner's
// Review Queue and a coach's shared view. `renderNote` and `renderActions`
// let the owner edit and remove; `noReplay` says why a flag has no link.
export function ReviewFlagList({ flags, noReplay, renderNote, renderActions }) {
  const [copied, setCopied] = useState(null)
  const copy = (f) => navigator.clipboard.writeText(f.replayLink).then(() => setCopied(flagKey(f)))

  return (
    <ul className="divide-y divide-gray-200 border border-gray-200 rounded bg-white">
      {flags.map(f => (
        <li key={flagKey(f)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold text-gray-900">
              {f.oppName ? (
                <>
                  <span className={f.result === 'win' ? 'text-green-700' : 'text-red-700'}>{f.result}</span>
                  <span>vs {f.oppName}</span>
                  <InkIcons colors={f.oppColors} size={16} />
                </>
              ) : (
                <span>{f.kind === 'game' ? 'Game' : 'Replay'}</span>
              )}
            </div>
            {renderNote ? renderNote(f) : f.note && <p className="text-sm text-gray-700 whitespace-pre-line">{f.note}</p>}
            <p className="text-xs text-gray-500">Flagged {new Date(f.created_at).toLocaleString()}</p>
          </div>
          {f.replayLink ? (
            <>
              <Button size="sm" href={f.replayLink} target="_blank" rel="noreferrer">Open replay</Button>
              <Button size="sm" variant="quiet" onClick={() => copy(f)}>{copied === flagKey(f) ? 'Copied' : 'Copy link'}</Button>
            </>
          ) : (
            <span className="text-xs text-gray-500">{noReplay}</span>
          )}
          {f.deckLink && <Button size="sm" variant="quiet" href={f.deckLink} target="_blank" rel="noreferrer">Decklist</Button>}
          {renderActions?.(f)}
        </li>
      ))}
    </ul>
  )
}
