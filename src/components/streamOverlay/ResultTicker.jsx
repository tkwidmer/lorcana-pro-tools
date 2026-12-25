import { useState } from 'react'
import { latestResult, resultLine } from '../../lib/streamSnapshots'

const RESULT_HOLD_MS = 20 * 1000

// The linked event's most recently reported result, bottom-center below the
// panels over the cam (they stop 40px above the frame's bottom edge). A new
// result slides it in for RESULT_HOLD_MS; one arriving while it's up swaps the
// text and restarts the hold. The panel writes results at most once per RPH
// poll (15 s), so in a big round the strip stays up and shows the newest one
// every poll, skipping those between. The result already on the row when the
// view loads counts as seen, so reloading the source doesn't replay it.
export function ResultTicker({ results, now }) {
  const m = latestResult(results)
  const key = m ? `${m.table}@${m.reportedAt}` : null
  const [arrival, setArrival] = useState({ key, at: null })
  if (arrival.key !== key) setArrival({ key, at: key ? now : null })
  const shown = arrival.at !== null && now - arrival.at < RESULT_HOLD_MS
  const line = m && resultLine(m)
  // Mounted while empty too, so the round's first result slides in.
  return (
    <div className={`absolute bottom-0 left-1/2 -translate-x-1/2 ${shown ? 'translate-y-0' : 'translate-y-full'} transition-transform duration-500 h-10 flex items-center gap-4 px-6 bg-(--fill) border-x-4 border-t-4 border-(--accent) rounded-t-lg text-xl uppercase tracking-wide whitespace-nowrap max-w-[1100px]`}>
      {m && (
        <>
          <span className="text-(--accent)">Latest result</span>
          <span className="text-(--on-fill)/70">{m.table != null ? `Table ${m.table}` : results.round}</span>
          <span className="flex items-baseline gap-3 min-w-0">
            <span className="truncate">{line.first}</span>
            <span className="normal-case tracking-normal text-lg text-(--on-fill)/60">{line.verb}</span>
            <span className={`truncate ${m.winner === null ? '' : 'text-(--on-fill)/70'}`}>{line.second}</span>
            {line.score && <span className="tabular-nums text-(--accent)">{line.score}</span>}
          </span>
        </>
      )}
    </div>
  )
}
