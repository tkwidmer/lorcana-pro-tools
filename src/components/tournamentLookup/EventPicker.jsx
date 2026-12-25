import { Button } from '../ui/Button'
import { Input } from '../ui/Field'
import { LiveMajorsDetails, LiveMajorsList, LiveStatus } from '../LiveMajorsList'
import { rphEventUrl } from '../../lib/tournamentStructure'

// How Tournament Lookup picks its event: the majors on now as one button
// each, the Play Hub link box, the majors still to start (collapsed) and the
// recently viewed events. `onLoad(url)` loads an event by its Play Hub URL.
export function EventPicker({ eventUrl, onUrlChange, onLoad, loading, currentEventId, majorsNow, majorsUpcoming, recents, onRemoveRecent }) {
  return (
    <>
      {majorsNow.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">On now</p>
          <div className="flex flex-wrap gap-2">
            {majorsNow.map((e) => (
              <button key={e.eventId} type="button" disabled={loading}
                onClick={() => onLoad(rphEventUrl(e.eventId))}
                className={`text-left rounded-lg border px-4 py-2 transition-colors ${e.eventId === currentEventId ? 'border-forge bg-forge-soft' : 'border-gray-200 bg-white hover:border-gray-900'}`}>
                <span className="flex items-center gap-2">
                  <span className="font-display uppercase tracking-wide text-gray-900">{e.label}</span>
                  <LiveStatus event={e} />
                </span>
                <span className="block text-sm text-gray-900">{e.name}</span>
                <span className="block text-xs text-gray-500">{e.storeName ? `${e.storeName} · ` : ''}{e.playerCount} players</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); onLoad(eventUrl) }} className="mb-6 flex gap-3">
        <Input
          type="url"
          placeholder="https://tcg.ravensburgerplay.com/events/528227"
          value={eventUrl}
          onChange={(e) => onUrlChange(e.target.value)}
          className="flex-1"
        />
        <Button variant="primary" type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Load Standings'}
        </Button>
      </form>

      <LiveMajorsDetails title="Upcoming majors" events={majorsUpcoming} onOpen={() => {}} emptyLabel="No upcoming majors in the next 14 days." className="mb-6">
        <LiveMajorsList
          events={majorsUpcoming}
          renderAction={(e) => (
            <Button size="sm" variant={e.eventId === currentEventId ? 'primary' : 'quiet'} onClick={() => onLoad(rphEventUrl(e.eventId))}>
              {e.eventId === currentEventId ? 'Loaded' : 'Load →'}
            </Button>
          )}
        />
        <p className="text-xs text-gray-400 mt-2">
          From the Play Hub: DLC, Championship, LCQ, CCQ, ACQ, prize-pool and large side events starting within 14 days.
        </p>
      </LiveMajorsDetails>

      {recents.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Recent</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recents.map((t) => (
              <div
                key={t.eventId}
                className={`flex items-start justify-between gap-2 pl-3 pr-2 py-2 rounded-lg border text-sm transition-colors ${
                  t.eventId === currentEventId
                    ? 'border-forge bg-forge-soft text-forge-ink'
                    : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onLoad(t.url)}
                  className="font-medium text-left leading-snug"
                >
                  {t.eventName || `Event ${t.eventId}`}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveRecent(t.eventId)}
                  title="Remove from recents"
                  className="w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-100 leading-none"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
