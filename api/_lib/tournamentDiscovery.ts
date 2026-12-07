// The one implementation of major-event discovery, behind the admin import
// page's suggested list (`?endpoint=suggested-imports`). See the
// tournament-history-sync skill's SKILL.md for how each template and search
// term was reverse-engineered against the Ravensburger Play Hub API.
//
// There is no upstream "list all majors" endpoint. DLC and Championship
// events are *usually* tagged by a real event-configuration-template, but
// that tag isn't fully reliable (confirmed: some stores mistag their DLC's
// parent event with a generic template), and CCQ/ACQ/big-money events have
// no shared tag at all. So discovery here is a template pass plus a battery
// of `name=` contains-match searches, deduped by event id. This is
// inherently a floor, not a ceiling — it only catches events matching a
// known naming convention.

const RAVEN_BASE = 'https://api.ravensburgerplay.com/api/v2'
const GAME_SLUG = 'disney-lorcana'
const DLC_TEMPLATE_ID = 'a1b77361-c19e-4942-8741-f6b96bb24a80' // "Disney Lorcana Challenge"
const CHALLENGE_CHAMPIONSHIP_TEMPLATE_ID = 'b8c2e34b-2ff2-45b6-b725-18528c56a7cc' // NACC etc.
const LCQ_TEMPLATE_ID = '4881658d-a6ef-4f98-9c2a-1baf9ef12b82' // the ~500-player Last Chance Qualifiers at a Championship weekend
// "Lorcana World Championship": Worlds 2026 (1294131) and its Infinity and
// Super Sealed deck-submission events, which have no rounds, so
// filterRealCandidates leaves them out.
const WORLDS_TEMPLATE_ID = 'dbabe4c4-7aee-4e5c-8c12-97fbdaf13750'

// Side events of a DLC / Championship weekend: same store, within this many
// days of the parent, at least this many players and this many rounds. The
// big ones (Fanfinity's 6-round and Double-Up events, Pastimes' Indy
// "Pregame Ticket Quest" at 1,293) draw strong fields of players who aren't
// in the main event; the drafts, sealed, Ink Sprints and short-format
// events below the lines don't.
const SIDE_EVENT_WINDOW_DAYS = 3
const MIN_SIDE_EVENT_PLAYERS = 200
const MIN_SIDE_EVENT_ROUNDS = 5

// Name-search hits need this many players. `name=` is a substring match, so
// "CCQ" also returns practice nights, feeders ("Road to…", "Preparatorio",
// "Win a ticket"), trials and side events, and "5K" returns locals. On
// 2026-11-03 every name hit under 32 players was one of those; the smallest
// real one was ACQ Malaysia at 47. Template hits (DLC, Championship, LCQ)
// have no floor: DLC Brazil ran with 34.
const MIN_NAME_MATCH_PLAYERS = 32

// Ravensburger's own internal QA/test fixtures show up at these obviously-fake
// stores with huge fake attendee counts — confirmed in a manual crawl.
const FAKE_STORE_NAMES = new Set(['Ravensburger HQ', 'Totally Legit Card Shack'])

export type DiscoveryLabel = 'Worlds' | 'DLC' | 'Championship' | 'LCQ' | 'CCQ' | 'ACQ' | 'PRIZE' | 'Side'

// `name=` is a case-insensitive contains-match upstream. Order is precedence
// when an event matches more than one search (cosmetic: the label shown).
const NAME_SEARCH_TERMS: Array<[string, DiscoveryLabel]> = [
  ['Disney Lorcana Challenge', 'DLC'], // backstop for mistagged DLC parents
  ['CCQ', 'CCQ'],
  ['Challenge Championship Qualifier', 'CCQ'],
  ['Asia Championship Qualifier', 'ACQ'],
  ['亞洲冠軍資格賽', 'ACQ'], // Saka Saka Taiwan names its stop in Chinese
  ['5K', 'PRIZE'],
  ['10K', 'PRIZE'],
  ['15K', 'PRIZE'],
  ['20K', 'PRIZE'],
  ['25K', 'PRIZE'],
  ['50K', 'PRIZE'],
  ['5,000', 'PRIZE'],
  ['10,000', 'PRIZE'],
  ['15,000', 'PRIZE'],
  ['20,000', 'PRIZE'],
  ['25,000', 'PRIZE'],
  ['50,000', 'PRIZE'],
]

// The Challenge Championship template also tags some CCQs (Fanfinity's "DLC
// London: Challenge Championship Qualifier", 2026-11-14), so the name decides.
export function templateLabel(templateLabel: DiscoveryLabel, name: string): DiscoveryLabel {
  return templateLabel === 'Championship' && /qualifier|\bCCQ\b/i.test(name) ? 'CCQ' : templateLabel
}

async function fetchJson(url: string): Promise<any> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Upstream request failed (${response.status}): ${url}`)
  return response.json()
}

async function paginateEvents(params: Record<string, string>, pageSize = 100): Promise<any[]> {
  const results: any[] = []
  let page = 1
  while (true) {
    const qs = new URLSearchParams({ ...params, page_size: String(pageSize), page: String(page) })
    const data = await fetchJson(`${RAVEN_BASE}/events/?${qs.toString()}`)
    results.push(...(data.results ?? []))
    if (!data.next_page_number) break
    page = data.next_page_number
  }
  return results
}

export interface DiscoveredEvent {
  id: number
  name: string
  label: DiscoveryLabel
  start_datetime: string | null
  display_status: string | null
  starting_player_count: number | null
  registered_user_count?: number | null
  store: { id: number; name: string } | null
  tournament_phases?: Array<{ rounds?: Array<{ status: string; standings_status: string }> }>
}

// Rounds actually run, across every phase (Swiss and top cut).
function roundCount(e: DiscoveredEvent): number {
  return (e.tournament_phases ?? []).reduce((n, p) => n + (p.rounds?.length ?? 0), 0)
}

function playerCount(e: DiscoveredEvent): number {
  return Math.max(e.registered_user_count ?? 0, e.starting_player_count ?? 0)
}

// Fetches every event matching a known Worlds/DLC/Championship/CCQ/ACQ/prize-pool
// naming convention, deduped by event id. Does not filter by
// display_status/already-imported/fake-store — callers apply those.
export async function discoverCandidateEvents(): Promise<DiscoveredEvent[]> {
  const seen = new Map<number, DiscoveredEvent>()

  const templates: Array<[string, DiscoveryLabel]> = [
    [DLC_TEMPLATE_ID, 'DLC'],
    [CHALLENGE_CHAMPIONSHIP_TEMPLATE_ID, 'Championship'],
    [LCQ_TEMPLATE_ID, 'LCQ'],
    [WORLDS_TEMPLATE_ID, 'Worlds'],
  ]
  const templateSearches = await Promise.all(
    templates.map(([id]) => paginateEvents({ game_slug: GAME_SLUG, event_configuration_template_id: id }))
  )
  templateSearches.forEach((results, i) => {
    for (const e of results) seen.set(e.id, { ...e, label: templateLabel(templates[i][1], e.name) })
  })

  // Name searches and the side-event store pass only need the template
  // results, so they run together: the function has a 10 s budget on Hobby.
  const parents = Array.from(seen.values()).filter(
    (e) => (e.label === 'DLC' || e.label === 'Championship') && e.store?.id && e.start_datetime
  )
  const storeIds = Array.from(new Set(parents.map((e) => e.store!.id)))
  const [nameSearches, storeEvents] = await Promise.all([
    Promise.all(NAME_SEARCH_TERMS.map(([term]) => paginateEvents({ game_slug: GAME_SLUG, name: term }))),
    Promise.all(storeIds.map((id) => paginateEvents({ game_slug: GAME_SLUG, store: String(id) }, 250))),
  ])
  nameSearches.forEach((results, i) => {
    for (const e of results) {
      if (!seen.has(e.id) && playerCount(e) >= MIN_NAME_MATCH_PLAYERS) seen.set(e.id, { ...e, label: NAME_SEARCH_TERMS[i][1] })
    }
  })

  // Large side events: every event at a DLC / Championship parent's store
  // within the weekend window and over the player line. One fetch per store
  // (Fanfinity and Pastimes host many weekends), matched against each parent.
  storeIds.forEach((storeId, i) => {
    const weekends = parents.filter((p) => p.store!.id === storeId).map((p) => Date.parse(p.start_datetime!))
    for (const e of storeEvents[i]) {
      if (seen.has(e.id) || !e.start_datetime) continue
      if (playerCount(e) < MIN_SIDE_EVENT_PLAYERS || roundCount(e) < MIN_SIDE_EVENT_ROUNDS) continue
      const t = Date.parse(e.start_datetime)
      if (weekends.some((w) => Math.abs(t - w) <= SIDE_EVENT_WINDOW_DAYS * 86_400_000)) seen.set(e.id, { ...e, label: 'Side' })
    }
  })

  return Array.from(seen.values())
}

// Only completed events with something to import — the list response carries
// every round's standings status, so this is the import's own precondition
// (a round with generated standings) applied without a per-event fetch. A
// store that flags an event complete but never entered results on the Play
// Hub (rounds empty or NOT_GENERATED) is left out rather than failing on
// Import forever. Ravensburger's own test fixtures are excluded by store.
export function filterRealCandidates(events: DiscoveredEvent[]): DiscoveredEvent[] {
  return events.filter(
    (e) =>
      e.display_status === 'complete' &&
      !FAKE_STORE_NAMES.has(e.store?.name ?? '') &&
      (e.tournament_phases ?? []).some((p) =>
        (p.rounds ?? []).some((r) => (r.status === 'COMPLETE' || r.status === 'IN_PROGRESS') && r.standings_status === 'GENERATED')
      )
  )
}

export const LIVE_WINDOW_DAYS = 14

// The live counterpart of filterRealCandidates: what a caster or team page
// wants to open now. In-progress events first, then upcoming ones that start
// within the window; an `upcoming` event whose start is already past is a
// store that never flipped the status, not a live event.
export function filterLiveCandidates(events: DiscoveredEvent[], now: Date, windowDays = LIVE_WINDOW_DAYS): DiscoveredEvent[] {
  const horizon = now.getTime() + windowDays * 86_400_000
  const live: DiscoveredEvent[] = []
  const upcoming: DiscoveredEvent[] = []
  for (const e of events) {
    if (FAKE_STORE_NAMES.has(e.store?.name ?? '') || !e.start_datetime) continue
    const t = Date.parse(e.start_datetime)
    if (e.display_status === 'inProgress') live.push(e)
    else if (e.display_status === 'upcoming' && t >= now.getTime() && t <= horizon) upcoming.push(e)
  }
  const byStart = (a: DiscoveredEvent, b: DiscoveredEvent) => Date.parse(a.start_datetime!) - Date.parse(b.start_datetime!)
  return [...live.sort(byStart), ...upcoming.sort(byStart)]
}
