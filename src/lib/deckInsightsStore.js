// Deck Insights' saved state: localStorage under `drawOdds.*`, and the "Copy link" share
// URL, which carries the same state in its #d= hash.
import { readJson, writeJson } from './localJson'

const PREFIX = 'drawOdds.'

// A saved setting, or `fallback` when none is saved or the saved value is not
// the kind of value `fallback` is.
export function loadSetting(name, fallback) {
  return readJson(PREFIX + name, fallback)
}

export function saveSetting(name, value) {
  try { writeJson(PREFIX + name, value) } catch { /* noop */ }
}

// The deck text is stored as typed, not as JSON.
export function loadDeckText() {
  return localStorage.getItem(PREFIX + 'deckText') ?? ''
}

export function saveDeckText(text) {
  localStorage.setItem(PREFIX + 'deckText', text)
}

// The next id for a new group or scry source: one past the highest in use.
export function nextId(items) {
  return items.length > 0 ? Math.max(...items.map(item => item.id)) + 1 : 1
}

export function encodeShareState({ deckText, deckSize, goingFirst, maxMulligan, additionalDraws, groups, scrySources }) {
  const payload = { v: 1, d: deckText, s: deckSize, f: goingFirst, m: maxMulligan, x: additionalDraws, g: groups, sc: scrySources }
  return btoa(encodeURIComponent(JSON.stringify(payload)))
}

// The state in a share URL's hash, with defaults for anything the link left out; null when
// the hash isn't a share link this version understands.
export function decodeShareState(hash) {
  try {
    if (!hash.startsWith('#d=')) return null
    const payload = JSON.parse(decodeURIComponent(atob(hash.slice(3))))
    if (!payload || payload.v !== 1) return null
    return {
      deckText: payload.d ?? '',
      deckSize: payload.s ?? 60,
      goingFirst: payload.f ?? true,
      maxMulligan: payload.m ?? 7,
      additionalDraws: payload.x ?? 0,
      groups: payload.g ?? [],
      scrySources: payload.sc ?? [],
    }
  } catch { return null }
}

// If the page was opened from a share link, writes its state over the saved one and drops
// the hash from the address bar. Run before anything reads the saved state.
export function importShareLink() {
  const shared = decodeShareState(window.location.hash)
  if (!shared) return
  const { deckText, ...settings } = shared
  saveDeckText(deckText)
  for (const [name, value] of Object.entries(settings)) saveSetting(name, value)
  history.replaceState(null, '', window.location.pathname)
}
