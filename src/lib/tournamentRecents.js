// Tournament Lookup's recently viewed events (localStorage
// `lorcana_tournament_recents`): { eventId, url, eventName, lastViewedAt }
// bookmarks, enough to reload an event and label it, most recent first.
import { readJson, writeJson } from './localJson'

const RECENTS_KEY = 'lorcana_tournament_recents'
const MAX_RECENTS = 8

export function getRecents() {
  return readJson(RECENTS_KEY, [])
}

export function saveRecent(entry) {
  const next = [entry, ...getRecents().filter((t) => t.eventId !== entry.eventId)].slice(0, MAX_RECENTS)
  writeJson(RECENTS_KEY, next)
  return next
}

export function removeRecent(eventId) {
  const next = getRecents().filter((t) => t.eventId !== eventId)
  writeJson(RECENTS_KEY, next)
  return next
}
