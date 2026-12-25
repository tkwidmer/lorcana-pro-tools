import { useState } from 'react'
import { startTimer, pauseTimer, resetTimer, timerRemainingMs, formatClock } from '../../lib/streamOverlay'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Field'

// The round clock: the operator's own start / pause / reset, or, while the
// table is linked to a Play Hub event, that event's clock and nothing to press.
export function TimerCard({ state, now, rph, write }) {
  const [minutes, setMinutes] = useState(50)
  const running = state.timerEndsAt !== null
  return (
    <Card title="Round timer" className="p-5">
      <div className="font-display text-6xl tabular-nums text-gray-900 mb-4">{formatClock(timerRemainingMs(state, now))}</div>
      {rph.eventId ? (
        <span className={`text-xs font-semibold uppercase tracking-widest ${rph.error ? 'text-red-600' : 'text-emerald-600'}`}>
          {rph.error ? 'RPH clock: last sync failed, retrying' : 'Following the RPH round clock'}
        </span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {running
            ? <Button variant="primary" onClick={() => write(pauseTimer(state))}>Pause</Button>
            : <Button variant="primary" onClick={() => write(startTimer(state))}>Start</Button>}
          <Input
            type="number" min="0" value={minutes} onChange={e => setMinutes(Number(e.target.value))}
            className="w-20" aria-label="Timer minutes"
          />
          <Button onClick={() => write(resetTimer(minutes))}>Reset to {minutes} min</Button>
        </div>
      )}
    </Card>
  )
}
