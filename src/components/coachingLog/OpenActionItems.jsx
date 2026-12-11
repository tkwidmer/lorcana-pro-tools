import { ActionItems } from './SessionView'

// Every unticked action item, grouped by its session (coachingLog.js
// openActionItems). Ticking one updates its session; the title opens it.
export function OpenActionItems({ groups, onToggle, onOpen }) {
  if (groups.length === 0) {
    return <p className="bg-white border border-gray-200 rounded-lg p-5 text-gray-600">No open action items. Add some to a session and they collect here until you tick them off.</p>
  }
  return (
    <div className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-200">
      {groups.map(({ session, items }) => (
        <section key={session.id} className="px-5 py-4 space-y-2">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-gray-500">
            <button type="button" onClick={() => onOpen(session.id)} className="font-semibold text-gray-900 hover:underline text-left">{session.title}</button>
            <span>{new Date(session.session_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}{session.coach && ` · with ${session.coach}`}</span>
          </p>
          <ActionItems items={items} onToggle={index => onToggle(session, index)} />
        </section>
      ))}
    </div>
  )
}
