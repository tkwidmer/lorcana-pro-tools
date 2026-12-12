import { useMemo } from 'react'
import { resolveFlags } from '../../lib/reviewFlags'
import { ReviewFlagList } from '../ReviewFlagList'
import { NoteText } from './NoteText'

const LABEL = 'font-display text-sm uppercase tracking-wider text-gray-600 mb-2'

// One coaching session, read. `onToggle(index)` ticks an action item; without
// it (the coach's view) the checkboxes are read-only. `actions` are the
// owner's Edit and Delete.
export function SessionView({ session, onToggle, actions }) {
  const games = useMemo(() => resolveFlags(session.games, []), [session.games])
  const done = session.action_items.filter(a => a.done).length
  const when = new Date(session.session_at).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })

  return (
    <article className="bg-white border border-gray-200 rounded-lg p-5 space-y-6">
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500 tabular-nums">{when}{session.coach && ` · with ${session.coach}`}</p>
          <h2 className="font-display text-2xl font-medium uppercase tracking-wide text-gray-900">{session.title}</h2>
        </div>
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </header>

      {(session.takeaways.length > 0 || session.action_items.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {session.takeaways.length > 0 && (
            <section>
              <h3 className={LABEL}>Key takeaways</h3>
              <ul className="space-y-1.5">
                {session.takeaways.map((t, i) => <li key={i} className="border-l-[3px] border-forge pl-3 text-gray-800">{t}</li>)}
              </ul>
            </section>
          )}
          {session.action_items.length > 0 && (
            <section>
              <h3 className={LABEL}>Action items · {done} of {session.action_items.length} done</h3>
              <ActionItems items={session.action_items.map((a, index) => ({ ...a, index }))} onToggle={onToggle} />
            </section>
          )}
        </div>
      )}

      {games.length > 0 && (
        <details>
          <summary className={`${LABEL} cursor-pointer`}>Games reviewed · {games.length}</summary>
          <ReviewFlagList flags={games} />
        </details>
      )}

      {session.notes && (
        <section>
          <h3 className={LABEL}>Notes</h3>
          <NoteText text={session.notes} />
        </section>
      )}
    </article>
  )
}

// A checklist of `{ index, text, done }`; `index` is what onToggle gets.
export function ActionItems({ items, onToggle }) {
  return (
    <ul className="space-y-1.5">
      {items.map(a => (
        <li key={a.index}>
          <label className={`flex items-start gap-2.5 ${onToggle ? 'cursor-pointer' : ''}`}>
            <input type="checkbox" checked={a.done} disabled={!onToggle} onChange={() => onToggle(a.index)} className="mt-1 h-4 w-4 shrink-0 accent-forge" />
            <span className={a.done ? 'text-gray-500 line-through' : 'text-gray-800'}>{a.text}</span>
          </label>
        </li>
      ))}
    </ul>
  )
}
