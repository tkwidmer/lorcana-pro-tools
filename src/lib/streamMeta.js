// The Stream Overlay's metagame chart: the panel's typed lines grouped into
// ink pairs and their share of the field.

import { resolveInkName } from './inkColors'

// The metagame as typed in the panel: one archetype per line, "<name> <n>"
// for a deck count or "<name> <n>%" for a share. Lines without a trailing
// number are ignored. `percent` is true when any line carries a %.
export function parseMeta(text) {
  const entries = []
  let percent = false
  for (const line of (text ?? '').split('\n')) {
    const m = line.trim().match(/^(.*?)[\s:–-]*(\d+(?:\.\d+)?)\s*(%)?$/)
    if (!m || !m[1].trim()) continue
    if (m[3]) percent = true
    entries.push({ name: m[1].trim(), value: Number(m[2]) })
  }
  return { entries, percent }
}

export const META_OTHER_MIN_PLAYERS = 50
export const META_OTHER_MAX_SHARE = 0.05
const OTHER = 'Other'

// The inks an archetype name starts with ("Emerald/Steel Midrange" → emerald,
// steel), for the slice's colors; none when the name doesn't start with one.
export function metaInks(name) {
  const inks = []
  for (const word of name.split(/\s+/)) {
    const parts = word.split('/').map(resolveInkName)
    if (parts.some(p => !p)) break
    inks.push(...parts)
  }
  return [...new Set(inks)]
}

const cap = w => w[0].toUpperCase() + w.slice(1)

// The chart: each ink pair's share of the field, largest first. Lines are
// grouped by the inks their name starts with (so Field Breakdown's archetype
// lines merge into their pairs); a line with no ink in front counts as
// Other. Counts share by their sum; percentages by 100, any remainder being
// Other. In a room over META_OTHER_MIN_PLAYERS players (the typed field
// size, else the sum of the counts) pairs under META_OTHER_MAX_SHARE fold
// into Other, which always sits last.
export function metaSlices(text, players) {
  const { entries, percent } = parseMeta(text)
  if (entries.length === 0) return null
  const sum = entries.reduce((s, e) => s + e.value, 0)
  const total = percent ? Math.max(100, sum) : sum
  const fieldSize = players ?? (percent ? null : sum)
  const fold = (fieldSize ?? 0) > META_OTHER_MIN_PLAYERS
  const byPair = new Map()
  let otherValue = 0
  for (const e of entries) {
    const inks = metaInks(e.name)
    if (inks.length === 0) { otherValue += e.value; continue }
    const key = [...inks].sort().join('/')
    const pair = byPair.get(key) ?? { name: inks.map(cap).join(' / '), inks, value: 0 }
    pair.value += e.value
    byPair.set(key, pair)
  }
  const named = []
  for (const pair of byPair.values()) {
    const share = pair.value / total
    if (fold && share < META_OTHER_MAX_SHARE) otherValue += pair.value
    else named.push({ name: pair.name, count: percent ? null : pair.value, share, inks: pair.inks })
  }
  named.sort((a, b) => b.share - a.share)
  const otherShare = otherValue / total + (percent && sum < 100 ? (100 - sum) / 100 : 0)
  if (otherShare > 0) named.push({ name: OTHER, count: percent ? null : otherValue, share: otherShare, inks: [] })
  return { players: fieldSize, slices: named }
}
