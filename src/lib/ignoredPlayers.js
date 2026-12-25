// The players hidden from the Scouting Library's Players tab: a list of names
// in localStorage.
import { readJson, writeJson } from './localJson'

const IGNORED_KEY = 'lorcana_ignored_players'

export function getIgnored() {
  return readJson(IGNORED_KEY, [])
}
function setIgnored(list) {
  writeJson(IGNORED_KEY, list)
}
export function ignorePlayer(name) { setIgnored([...new Set([...getIgnored(), name])]) }
export function unignorePlayer(name) { setIgnored(getIgnored().filter(n => n !== name)) }
