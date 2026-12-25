// Tournament Lookup's recently viewed events (localStorage
// `lorcana_tournament_recents`): { eventId, url, eventName, lastViewedAt }
// bookmarks, enough to reload an event and label it, most recent first.
const RECENTS_KEY = 'lorcana_tournament_recents'
const MAX_RECENTS = 8

export function getRecents() {
  try { return JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]') } catch { return [] }
}

export function saveRecent(entry) {
  const next = [entry, ...getRecents().filter((t) => t.eventId !== entry.eventId)].slice(0, MAX_RECENTS)
  localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  return next
}

export function removeRecent(eventId) {
  const next = getRecents().filter((t) => t.eventId !== eventId)
  localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  return next
}
