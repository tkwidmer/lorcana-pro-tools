import { TITLE_MAX, COACH_MAX } from '../../lib/coachingLog'
import { Button } from '../ui/Button'
import { Input } from '../ui/Field'
import { NoteEditor } from './NoteEditor'
import { ListEditor } from './ListEditor'
import { GamePicker } from './GamePicker'

const LABEL = 'font-display text-sm uppercase tracking-wider text-gray-600 mb-2'
const FIELD_LABEL = 'flex flex-col gap-1 text-sm text-gray-600 min-w-0'

// New session and Edit: the whole session as one form (coachingLog.js
// emptyForm / formFromSession). The page keeps the form in localStorage as it
// changes, so `onChange` gets every edit.
export function SessionForm({ form, onChange, onSave, onCancel, saving }) {
  const set = (fields) => onChange({ ...form, ...fields })

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-[2fr_1.2fr_1fr] gap-3">
        <label className={FIELD_LABEL}>
          Title
          <Input value={form.title} maxLength={TITLE_MAX} autoFocus placeholder="What the session was about" onChange={e => set({ title: e.target.value })} />
        </label>
        <label className={FIELD_LABEL}>
          Date and time
          <Input type="datetime-local" value={form.session_at} onChange={e => set({ session_at: e.target.value })} />
        </label>
        <label className={FIELD_LABEL}>
          Coach (optional)
          <Input value={form.coach} maxLength={COACH_MAX} onChange={e => set({ coach: e.target.value })} />
        </label>
      </div>

      <div>
        <h3 className={LABEL}>Notes</h3>
        <NoteEditor value={form.notes} onChange={notes => set({ notes })} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div>
          <h3 className={LABEL}>Key takeaways</h3>
          <ListEditor
            label="Takeaway"
            placeholder="Add a takeaway"
            items={form.takeaways}
            onChange={takeaways => set({ takeaways })}
            text={t => t}
            withText={(_, value) => value}
          />
        </div>
        <div>
          <h3 className={LABEL}>Action items</h3>
          <ListEditor
            label="Action item"
            placeholder="Add an action item"
            items={form.action_items}
            onChange={action_items => set({ action_items })}
            text={a => a.text}
            withText={(a, value) => ({ done: false, ...a, text: value })}
            lead={(a, i) => (
              <input
                type="checkbox"
                aria-label={`Action item ${i + 1} done`}
                checked={a.done}
                onChange={() => set({ action_items: form.action_items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
                className="h-4 w-4 shrink-0 accent-forge"
              />
            )}
          />
        </div>
      </div>

      <div>
        <h3 className={LABEL}>Games reviewed</h3>
        <GamePicker games={form.games} onChange={games => set({ games })} />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-4">
        <Button variant="primary" disabled={saving || !form.title.trim() || !form.session_at} onClick={onSave}>Save session</Button>
        <Button variant="quiet" onClick={onCancel}>Cancel</Button>
        <span className="ml-auto text-xs text-gray-500">Draft kept on this device until you save</span>
      </div>
    </div>
  )
}
