// The Scouting Library's pure helpers: the Players tab's filter and the
// history list's "3h ago" stamps.
import { resolveColors } from './inkColors'

// The inks of a player's deck key ("amber+steel", as listPlayers() builds it).
export const deckKeyInks = (key) => resolveColors(key.split('+'))

// Players whose name contains `search` (any case) and who have played every
// ink in `inks`, across all their decks rather than in one.
export function filterPlayers(players, { search = '', inks = [] } = {}) {
  const term = search.trim().toLowerCase()
  return players.filter(p => {
    if (term && !p.name.toLowerCase().includes(term)) return false
    if (!inks.length) return true
    const played = new Set(p.deckKeys.flatMap(deckKeyInks))
    return inks.every(c => played.has(c))
  })
}

// "just now", "5m ago", "3h ago", "12d ago", then the date from 30 days on.
export function formatRelativeTime(ts, now = Date.now()) {
  const diff = now - ts
  const m = Math.floor(diff / 60000)
  const h = Math.floor(diff / 3600000)
  const d = Math.floor(diff / 86400000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  if (h < 24) return `${h}h ago`
  if (d < 30) return `${d}d ago`
  return new Date(ts).toLocaleDateString()
}
