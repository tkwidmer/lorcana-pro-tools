// The queue, period and rank-band filters Winrate Matrix and Meta Synthesis
// put on duels.ink's /api/stats/meta, and how each page's choices are read
// back from localStorage.

import { RANK_TIERS, ranksAtOrAbove } from './rankTiers'

// Rank bands are "this tier and above", low to high. 'ALL' is every player,
// which is also what a "Common+" band would be.
export const RANK_BANDS = ['ALL', ...RANK_TIERS.filter(t => t.name !== 'Common').map(t => t.name)]

// The `ranks` filter for a band: none for 'ALL'.
export function bandRanks(band) {
  return band === 'ALL' ? [] : ranksAtOrAbove(band)
}

export function bandLabel(band, allLabel = 'All Players') {
  return band === 'ALL' ? allLabel : `${band}+`
}

// Meta Synthesis picks its queue as a format and a match format.
export const FORMATS = [
  { id: 'core', label: 'Core' },
  { id: 'infinity', label: 'Infinity' },
]

export const MATCH_MODES = [
  { id: 'bo1', label: 'Best of 1' },
  { id: 'bo3', label: 'Best of 3' },
]

// duels.ink's queue id for a format and match format: "core-bo1".
export function queueId(format, mode) {
  return `${format}-${mode}`
}

// The queue's name until duels.ink's own arrives with the stats: "Core Best of 1".
export function queueLabel(format, mode) {
  return `${FORMATS.find(f => f.id === format)?.label} ${MATCH_MODES.find(m => m.id === mode)?.label}`
}

export function sortWeeks(weeks) {
  return [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

// Most recent week duels.ink serves stats for, from the documented
// meta.availableWeeks rather than the page-internal meta.currentWeek.
export function latestWeekStart(weeks) {
  if (!weeks?.length) return null
  return weeks.map(w => w.startDate).sort().at(-1)
}

// The week before `startDate` among `weeks`, or null for the earliest week
// and for a date that isn't one of them.
export function previousWeek(weeks, startDate) {
  const sorted = sortWeeks(weeks)
  const idx = sorted.findIndex(w => w.startDate === startDate)
  return idx > 0 ? sorted[idx - 1] : null
}

// The `period` query value duels.ink expects: `all_time`, a single
// `week:<date>`, or a multi-week `weeks:<date>,<date>,...`.
export function periodFromWeeks(weekDates) {
  if (weekDates.length === 0) return 'all_time'
  if (weekDates.length === 1) return `week:${weekDates[0]}`
  return `weeks:${[...weekDates].sort().join(',')}`
}

// "Dec 26" or "Dec 26, 2026" from a feed date ("2026-12-26"), read as UTC so
// the day never shifts with the reader's time zone.
function shortDate(iso, withYear) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined, timeZone: 'UTC',
  })
}

// Names a selection of weeks: one week's own label, or "3 weeks (Aug 23 – Sep 12, 2026)"
// from the first week's startDate to the last week's endDate. The start
// carries its year only when the range crosses one.
export function weeksLabel(selectedWeeks, availableWeeks) {
  const weeks = sortWeeks(selectedWeeks.map(d => availableWeeks.find(w => w.startDate === d)).filter(Boolean))
  if (weeks.length === 0) return 'the selected week'
  if (weeks.length === 1) return weeks[0].label
  const start = weeks[0].startDate
  const end = weeks[weeks.length - 1].endDate
  return `${weeks.length} weeks (${shortDate(start, start.slice(0, 4) !== end.slice(0, 4))} – ${shortDate(end, true)})`
}

// Winrate Matrix's stored filters; null when nothing is stored.
export function parseMatrixFilters(raw) {
  if (!raw) return null
  const parsed = JSON.parse(raw)
  return {
    queue: typeof parsed.queue === 'string' ? parsed.queue : 'core-bo1',
    period: typeof parsed.period === 'string' ? parsed.period : 'all_time',
    band: RANK_BANDS.includes(parsed.band) ? parsed.band : 'ALL',
  }
}

// Meta Synthesis's stored filters; null when nothing is stored.
export function parseSynthesisFilters(raw) {
  if (!raw) return null
  const parsed = JSON.parse(raw)
  return {
    format: typeof parsed.format === 'string' ? parsed.format : 'core',
    mode: typeof parsed.mode === 'string' ? parsed.mode : 'bo1',
    periodMode: parsed.periodMode === 'all_time' ? 'all_time' : 'weeks',
    selectedWeeks: Array.isArray(parsed.selectedWeeks) ? parsed.selectedWeeks.filter(d => typeof d === 'string') : [],
    band: typeof parsed.band === 'string' ? parsed.band : 'ALL',
    focusArchetypeKey: typeof parsed.focusArchetypeKey === 'string' ? parsed.focusArchetypeKey : '',
  }
}

// Reads a page's filters from localStorage; null when there are none or they
// don't parse.
export function loadFilters(key, parse) {
  try {
    return parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
