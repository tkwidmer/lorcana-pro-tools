import { useEffect, useState } from 'react'
import { formatAgo, formatTime } from '../../lib/tournamentLookup'

// Ticks its own "Xs ago" text every second, so the parent doesn't need a
// page-wide re-render just to keep this one label current.
function LastLiveUpdate({ at }) {
  const [label, setLabel] = useState(null)
  useEffect(() => {
    if (!at) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLabel(null)
      return
    }
    setLabel(formatAgo(at))
    const id = setInterval(() => setLabel(formatAgo(at)), 1000)
    return () => clearInterval(id)
  }, [at])

  if (!label) return null
  return <span className="text-gray-400 text-xs">Updated {label}</span>
}

// The round clock, while Play Hub's timer runs.
function RoundClock({ end, running }) {
  const [timeRemaining, setTimeRemaining] = useState(null)
  useEffect(() => {
    if (!end || !running) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimeRemaining(null)
      return
    }
    function tick() {
      setTimeRemaining(Math.max(0, Math.floor((new Date(end) - Date.now()) / 1000)))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [end, running])

  if (timeRemaining === null) return null
  return (
    <span className={`font-mono font-medium ${timeRemaining === 0 ? 'text-red-600' : timeRemaining < 300 ? 'text-red-600' : timeRemaining < 900 ? 'text-amber-600' : 'text-gray-700'}`}>
      {timeRemaining === 0 ? 'Time expired' : `${formatTime(timeRemaining)} left`}
    </span>
  )
}

// The strip under the event picker: where the event is (round, rounds left,
// the cut, players), the Live badge while the Play Hub channel is connected,
// the round clock and what the next phase takes. `playerCount` is null
// before the standings or roster load.
export function EventInfoStrip({ structure, playerCount, liveStatus, lastLiveUpdateAt }) {
  return (
    <div className="flex flex-wrap gap-4 text-sm text-gray-600 mb-6 p-3 bg-gray-50 rounded-lg border border-gray-200">
      {!structure.currentRoundId && (
        <span className="text-amber-700 font-medium">
          {structure.activeRoundId ? `Round ${structure.activeRoundNumber} in progress · standings once it finishes` : 'Not started yet'}
        </span>
      )}
      {structure.currentRoundId && (structure.isElimination ? (
        <span>
          <strong className="text-gray-900">{structure.currentPhaseName || 'Elimination'}</strong>{' '}
          · Round {structure.currentRoundNumber}
        </span>
      ) : (
        <span>
          <strong className="text-gray-900">Round</strong>{' '}
          {structure.currentRoundNumber}
          {structure.totalSwissRounds > 0 && ` of ${structure.totalSwissRounds}`}
        </span>
      ))}
      {structure.currentRoundId && !structure.isElimination && structure.swissRoundsRemaining > 0 && (
        <span>
          <strong className="text-gray-900">{structure.swissRoundsRemaining}</strong> round{structure.swissRoundsRemaining !== 1 ? 's' : ''} remaining
        </span>
      )}
      {structure.topCutSize && (
        <span>
          Top <strong className="text-gray-900">{structure.topCutSize}</strong> cut
        </span>
      )}
      {playerCount !== null && (
        <span>
          <strong className="text-gray-900">{playerCount}</strong>
          {structure.startingPlayerCount && structure.startingPlayerCount !== playerCount && (
            <span className="text-gray-400"> / {structure.startingPlayerCount}</span>
          )}
          {' '}players
        </span>
      )}
      {liveStatus === 'connected' && (
        <span className="ml-auto flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-green-700 font-medium" title="Standings/matches refresh automatically as they change">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            Live
          </span>
          <LastLiveUpdate at={lastLiveUpdateAt} />
        </span>
      )}
      <RoundClock end={structure.timerEndDatetime} running={structure.timerIsRunning} />
      {structure.advancementRequirement && (
        <span className="text-amber-700">
          {structure.advancementRequirement.type === 'points' ? (
            <>Need <strong className="text-amber-900">{structure.advancementRequirement.value} pts</strong> → {structure.advancementRequirement.nextPhaseName}</>
          ) : (
            <>Need top <strong className="text-amber-900">{structure.advancementRequirement.value}</strong> → {structure.advancementRequirement.nextPhaseName}</>
          )}
        </span>
      )}
    </div>
  )
}

// The event's name, organizer, venue, format and rules enforcement level.
export function EventDetailsCard({ structure }) {
  return (
    <div className="border border-gray-200 rounded-lg p-4 mb-6 bg-white">
      <p className="text-sm font-semibold text-gray-900 mb-3 leading-snug">{structure.eventName}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-sm">
        {structure.eventStore && (
          <div>
            <p className="text-xs text-gray-400 mb-0.5">Organizer</p>
            <p className="text-gray-900 font-medium">{structure.eventStore.name}</p>
          </div>
        )}
        {structure.eventStore?.address && (
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-gray-400 mb-0.5">Venue</p>
            <p className="text-gray-700 text-xs leading-relaxed">{structure.eventStore.address}</p>
          </div>
        )}
        {structure.gameplayFormat && (
          <div>
            <p className="text-xs text-gray-400 mb-0.5">Format</p>
            <p className="text-gray-900">{structure.gameplayFormat}</p>
          </div>
        )}
        {structure.rulesEnforcementLevel && (
          <div>
            <p className="text-xs text-gray-400 mb-0.5">REL</p>
            <p className="text-gray-900">
              {structure.rulesEnforcementLevel.charAt(0).toUpperCase() +
                structure.rulesEnforcementLevel.slice(1).toLowerCase()}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
