// Coaching Log (/coaching-log): pure rules over `coaching_sessions` rows
// (migration 042). A session is `{ id, session_at, title, coach, notes,
// takeaways: string[], action_items: [{ text, done }], games }`; `games` are
// review flag rows copied onto the session. The form holds the same shape,
// with `session_at` as a datetime-local string.

export const TITLE_MAX = 120
export const COACH_MAX = 80
export const NOTES_MAX = 20000

const pad = (n) => String(n).padStart(2, '0')

// A Date as the browser-local `YYYY-MM-DDTHH:mm` an <input type="datetime-local"> holds.
export function toLocalInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function emptyForm(now) {
  return { title: '', session_at: toLocalInput(now), coach: '', notes: '', takeaways: [], action_items: [], games: [] }
}

export function formFromSession(session) {
  const { title, coach, notes, takeaways, action_items, games } = session
  return { title, coach, notes, takeaways, action_items, games, session_at: toLocalInput(new Date(session.session_at)) }
}

// The row to save: trimmed, with blank list entries dropped. Throws on a form
// the Save button should not have let through.
export function rowFromForm(form) {
  const title = form.title.trim()
  if (!title) throw new Error('A session needs a title')
  const at = new Date(form.session_at)
  if (Number.isNaN(at.getTime())) throw new Error('A session needs a date and time')
  return {
    title,
    session_at: at.toISOString(),
    coach: form.coach.trim(),
    notes: form.notes.trim(),
    takeaways: form.takeaways.map(t => t.trim()).filter(Boolean),
    action_items: form.action_items.map(a => ({ text: a.text.trim(), done: a.done })).filter(a => a.text),
    games: form.games,
  }
}

export function sortSessions(sessions) {
  return [...sessions].sort((a, b) => b.session_at.localeCompare(a.session_at))
}

// Sessions containing every word of `query`, in the title, coach, notes,
// takeaways or action items; case ignored.
export function filterSessions(sessions, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return sessions
  return sessions.filter(s => {
    const hay = [s.title, s.coach, s.notes, ...s.takeaways, ...s.action_items.map(a => a.text)].join('\n').toLowerCase()
    return words.every(w => hay.includes(w))
  })
}

export function openCount(session) {
  return session.action_items.filter(a => !a.done).length
}

// Unticked action items by session: [{ session, items: [{ index, text }] }],
// `index` being the item's place in the session's action_items.
export function openActionItems(sessions) {
  return sessions
    .map(session => ({
      session,
      items: session.action_items.map((a, index) => ({ index, text: a.text, done: a.done })).filter(a => !a.done),
    }))
    .filter(g => g.items.length > 0)
}

// The session's action_items with the item at `index` ticked or unticked.
export function toggleActionItem(session, index) {
  return session.action_items.map((a, i) => (i === index ? { ...a, done: !a.done } : a))
}

// A review flag can be attached once its replay is known.
export function canAttach(flag) {
  return flag.kind === 'replay' || !!flag.replay_id
}

// The copy of a review flag kept on a session.
export function gameFromFlag({ kind, duels_id, note, created_at, replay_id, result, opp_name, opp_colors, decklist }) {
  return { kind, duels_id, note, created_at, replay_id, result, opp_name, opp_colors, decklist }
}
