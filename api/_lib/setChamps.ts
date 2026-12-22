// Upcoming Set Championships, regular and Local Qualifier (LQ), worldwide,
// as the rows /set-championships shows. Play Hub marks them by the event
// template they were created from, not by name (stores choose names), and
// gives each season new templates. Its "Drivable Set Championships" quick
// filter lists the current ones, so the list follows a new season by itself;
// which template is the LQ one is not published, so this id is updated by
// hand each season (until then LQs come back as regular).
const HYDRA_BASE = 'https://api.cloudflare.ravensburgerplay.com/hydraproxy/api/v2'
const PAGE_SIZE = 250 // the upstream cap

export const LQ_TEMPLATE = '5cefb083-2816-423d-826a-f1657cc7024a'

// The current Set Championship template ids, from Play Hub's quick filters.
export function setChampTemplateIds(quickFilters: any[]): string[] {
  const filter = quickFilters.find((f) => /set champ/i.test(f.name))
  const ids = filter?.filter_config.eventConfigurationTemplateIds
  if (!ids?.length) throw new Error('Play Hub lists no Set Championship templates')
  return ids
}

// The row the page shows, from a Play Hub events-list result of `kind`
// ('lq' or 'regular'). A full row is about 4 KB; this is a tenth of it.
export function normalizeSetChamp(raw: any, kind: 'lq' | 'regular') {
  return {
    id: raw.id,
    kind,
    name: raw.name,
    store: raw.store.name,
    city: raw.store.city,
    state: raw.store.state,
    country: raw.store.country,
    start: raw.start_datetime,
    timezone: raw.timezone,
    costCents: raw.cost_in_cents,
    currency: raw.currency,
    registered: raw.registered_user_count,
    capacity: raw.capacity,
    registrationOpen: raw.settings.event_lifecycle_status === 'REGISTRATION_OPEN',
    lat: raw.latitude,
    lon: raw.longitude,
  }
}

async function getJson(path: string): Promise<any> {
  const response = await fetch(`${HYDRA_BASE}${path}`)
  if (!response.ok) throw new Error(`Play Hub answered ${response.status} for ${path}`)
  return response.json()
}

// Every upcoming event made from `template`.
//
// The upstream list is sorted by start time with ties in no fixed order, so
// events that share a start time across a page boundary can repeat on one
// page and be missing from the next (about 1% of ~2,450 in Dec 2026). Each
// boundary's start time is fetched again on its own and rows merge by id.
async function fetchTemplateEvents(template: string): Promise<any[]> {
  const list = (query: string) =>
    getJson(`/events/?game_slug=disney-lorcana&display_statuses=upcoming&event_configuration_template_id=${template}&page_size=${PAGE_SIZE}&${query}`)
  const first = await list('page=1')
  const pageCount = Math.ceil(first.total / PAGE_SIZE)
  const pages = [first, ...(await Promise.all(Array.from({ length: pageCount - 1 }, (_, i) => list(`page=${i + 2}`))))]
  const boundaries = new Set(pages.slice(0, -1).map((page) => new Date(page.results.at(-1).start_datetime).toISOString()))
  // Both upstream date bounds are inclusive.
  const ties = await Promise.all([...boundaries].map((at) => list(`start_date_after=${at}&start_date_before=${at}`)))
  if (ties.some((data) => data.total > PAGE_SIZE)) throw new Error('More Set Championships share one start time than fit on a page')

  const byId = new Map<number, any>()
  for (const data of [...pages, ...ties]) {
    for (const raw of data.results) byId.set(raw.id, raw)
  }
  return [...byId.values()]
}

export async function fetchSetChamps() {
  const templates = setChampTemplateIds(await getJson('/events/quick-filters/?game_slug=disney-lorcana'))
  const lists = await Promise.all(templates.map(async (template) => {
    const kind = template === LQ_TEMPLATE ? 'lq' : 'regular'
    // Play Hub lists the odd event with no start time among the upcoming
    // ones (one of 3,031 in Dec 2026); the page sorts and shows by start.
    return (await fetchTemplateEvents(template)).filter((raw) => raw.start_datetime).map((raw) => normalizeSetChamp(raw, kind))
  }))
  return lists.flat()
}
