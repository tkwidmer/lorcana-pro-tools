import { openCount } from '../../lib/coachingLog'
import { Input } from '../ui/Field'
import { Badge } from '../ui/Badge'

// The log's left pane: a search box over `sessions` (already filtered by the
// page) and one row per session, the selected one marked.
export function SessionList({ sessions, selectedId, onSelect, query, onQuery, empty }) {
  return (
    <>
      <div className="p-3 border-b border-gray-200">
        <Input type="search" aria-label="Search sessions" placeholder="Search notes, titles or a coach" value={query} onChange={e => onQuery(e.target.value)} className="w-full" />
      </div>
      {sessions.length === 0 && <p className="px-4 py-3 text-sm text-gray-600">{empty}</p>}
      <ul className="divide-y divide-gray-200">
        {sessions.map(s => {
          const open = openCount(s)
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-current={s.id === selectedId}
                onClick={() => onSelect(s.id)}
                className={`w-full text-left px-4 py-3 border-l-[3px] transition-colors ${s.id === selectedId ? 'bg-forge-soft border-forge' : 'border-transparent hover:bg-gray-50'}`}
              >
                <span className="flex items-center justify-between gap-2 text-xs text-gray-500 tabular-nums">
                  {new Date(s.session_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                  {s.action_items.length > 0 && <Badge tone={open ? 'forge' : 'neutral'}>{open ? `${open} open` : 'All done'}</Badge>}
                </span>
                <span className="block font-semibold text-gray-900">{s.title}</span>
                {s.coach && <span className="block text-sm text-gray-500">with {s.coach}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
