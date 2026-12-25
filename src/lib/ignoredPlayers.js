// The players hidden from the Scouting Library's Players tab: a list of names
// in localStorage.
const IGNORED_KEY = 'lorcana_ignored_players'

export function getIgnored() {
  try { return JSON.parse(localStorage.getItem(IGNORED_KEY) ?? '[]') } catch { return [] }
}
function setIgnored(list) {
  localStorage.setItem(IGNORED_KEY, JSON.stringify(list))
}
export function ignorePlayer(name) { setIgnored([...new Set([...getIgnored(), name])]) }
export function unignorePlayer(name) { setIgnored(getIgnored().filter(n => n !== name)) }
