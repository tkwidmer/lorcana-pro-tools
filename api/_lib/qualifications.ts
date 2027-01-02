// Championship and Worlds invites, derived from the archive: every imported
// event is classified by its name, template and time zone (qualifierOf), and
// its final standings give the invites (qualificationsOf). Play Hub records
// no invites, so the rules are the season's announced ones. An invite is for
// the region the event was held in, wherever the player lives.
// - North America, Europe: a DLC's Main Event 1 invites everyone on or above
//   32nd place's match points, and its winner to Worlds; Main Event 2 the top
//   8, a hard cut; a CCQ its winner.
// - Asia (apart from China and Japan, each its own circuit): a DLC's main
//   event the top 16, a hard cut, and its winner to Worlds; a CCQ its winner.
// - Oceania: a CCQ's top 8 (Brisbane and Melbourne confirmed; its DLC not yet).
// - Japan: a CCQ's winner (CCQ Osaka invites one per block past 256 players,
//   which this can't see). China's circuit runs on WeChat, Brazil's rules
//   aren't announced: no rule for either.
// A disqualified player earns nothing.

export interface ArchiveEvent {
  rph_event_id: string
  event_name: string
  event_date: string // YYYY-MM-DD, in the event's time zone
  event_tier: string | null
  starting_player_count: number | null
  timezone: string | null // the event's own, e.g. "Europe/London"
}

interface Rule {
  top: number // the rank that qualifies
  ties?: boolean // also everyone level on match points with that rank
  worlds?: boolean // the winner is invited to Worlds
}

export interface Qualifier extends Rule {
  eventId: string // Play Hub event id
  event: string // as shown beside the invite
  region: string // whose championship the invite is for
  year: number // the championship (and Worlds) year
}

type Kind = 'mainEvent1' | 'mainEvent2' | 'ccq'

const RULES: Record<string, Partial<Record<Kind, Rule>>> = {
  'North America': { mainEvent1: { top: 32, ties: true, worlds: true }, mainEvent2: { top: 8 }, ccq: { top: 1 } },
  Europe: { mainEvent1: { top: 32, ties: true, worlds: true }, mainEvent2: { top: 8 }, ccq: { top: 1 } },
  Asia: { mainEvent1: { top: 16, worlds: true }, ccq: { top: 1 } },
  Oceania: { ccq: { top: 8 } },
  Japan: { ccq: { top: 1 } },
}

// CCQs that invited further down than their rule, by Play Hub event id: 2nd
// place too at Rarehuntershop (1007231) and Lorca-Breizh (921312).
const INVITED_THROUGH: Record<string, number> = { '1007231': 2, '921312': 2 }

// The first season tracked runs from August 2026: its first CCQ was D23's on
// 2026-08-15. A season's events run August to July and feed the championships
// of the year it ends in.
export const FIRST_SEASON_START = '2026-08-01'

// A CCQ's own name says so; its warm-ups, parallel events and side events say
// that too, and events under 32 players are trials (the archive's major floor).
const CCQ_NAME = /\bccq\b|challenge championship qualifier/i
const NOT_THE_CCQ = /side event|paralelo|warm.?up|\bpre-/i
const MIN_CCQ_PLAYERS = 32
// A DLC main event is on the Challenge template, or, where the organizer used
// a generic one (Bangkok), is named a Challenge's Main Event. The template
// also carries the Youth Division and Brazil's championship.
const NOT_A_MAIN_EVENT = /qualifier|championship|youth/i

const ASIA_ZONES = new Set(['Singapore', 'Hong_Kong', 'Macau', 'Taipei', 'Bangkok', 'Kuala_Lumpur', 'Manila', 'Jakarta', 'Seoul', 'Ho_Chi_Minh'])
const CHINA_ZONES = new Set(['Shanghai', 'Chongqing', 'Harbin', 'Urumqi'])
const BRAZIL_ZONES = new Set(['Sao_Paulo', 'Bahia', 'Fortaleza', 'Recife', 'Maceio', 'Belem', 'Manaus', 'Cuiaba', 'Campo_Grande', 'Porto_Velho', 'Boa_Vista', 'Rio_Branco', 'Araguaina', 'Santarem', 'Noronha'])
const SOUTH_AMERICA_ZONES = /^(Argentina\/|Bogota|Lima|Santiago|Caracas|Montevideo|La_Paz|Asuncion|Guayaquil|Paramaribo|Cayenne|Guyana|Punta_Arenas)/

// The championship region an event's time zone falls in; null where no
// region's circuit runs. The zone, not the store's country: an organizer's
// store sits wherever the organizer does (London's is Belgian, Bangkok's is
// in Hong Kong).
export function regionOf(timezone: string | null): string | null {
  const [area, ...rest] = (timezone ?? '').split('/')
  const zone = rest.join('/')
  if (area === 'Europe') return 'Europe'
  if (area === 'Australia' || timezone === 'Pacific/Auckland') return 'Oceania'
  if (timezone === 'Asia/Tokyo') return 'Japan'
  if (area === 'Asia') return CHINA_ZONES.has(zone) ? 'China' : ASIA_ZONES.has(zone) ? 'Asia' : null
  if (area === 'America') return BRAZIL_ZONES.has(zone) ? 'Brazil' : SOUTH_AMERICA_ZONES.test(zone) ? null : 'North America'
  if (timezone === 'Pacific/Honolulu') return 'North America'
  return null
}

function kindOf(e: ArchiveEvent): Kind | null {
  const name = e.event_name
  if (CCQ_NAME.test(name)) return NOT_THE_CCQ.test(name) || (e.starting_player_count ?? 0) < MIN_CCQ_PLAYERS ? null : 'ccq'
  const dlc = e.event_tier === 'challenge' || (/challenge/i.test(name) && /main event/i.test(name))
  if (!dlc || NOT_A_MAIN_EVENT.test(name)) return null
  return /main event 2/i.test(name) ? 'mainEvent2' : 'mainEvent1'
}

// What an archived event qualifies for, or null when it qualifies for nothing.
export function qualifierOf(e: ArchiveEvent): Qualifier | null {
  if (e.event_date < FIRST_SEASON_START) return null
  const kind = kindOf(e)
  const region = regionOf(e.timezone)
  const rule = kind && region ? RULES[region]?.[kind] : undefined
  if (!rule || !region) return null
  const [year, month] = e.event_date.split('-').map(Number)
  return {
    ...rule,
    top: INVITED_THROUGH[e.rph_event_id] ?? rule.top,
    eventId: e.rph_event_id,
    event: e.event_name,
    region,
    year: month >= 8 ? year + 1 : year,
  }
}

// The rank whose invite takes everyone level on match points with it (32 at a
// North American or European DLC's Main Event 1), or null: a strict event.
export function tiedLineOf(e: ArchiveEvent): number | null {
  const q = qualifierOf(e)
  return q?.ties ? q.top : null
}

export interface FinalStanding {
  rph_player_id: string
  player_name: string
  rank: number
  match_points: number
  disqualified: boolean
}

export interface Qualification {
  playerId: string | null // null: not a Play Hub player the archive knows
  playerName: string
  eventId: string | null // null: the event isn't on Play Hub
  event: string
  region: string | null // null: a Worlds invite only
  year: number
  rank: number
  worlds: boolean
}

export interface Championship {
  eventId: string // Play Hub event id
  region: string // whose championship it was
  year: number
}

// Championships on a template of their own kind: Asia's main event ran on a
// generic one, Brazil's on the Challenge one.
const OTHER_CHAMPIONSHIPS: Record<string, string> = { '903021': 'Asia', '943122': 'Brazil' }

// The region's championship an archived event was, or null. RPH's
// championship template also carries some CCQs (DLC London's, Tampa's). A
// championship closes its season, so its year is the calendar year it is
// played in (the 2026 ones ran August and September 2026).
export function championshipOf(e: ArchiveEvent): Championship | null {
  const named = OTHER_CHAMPIONSHIPS[e.rph_event_id]
  const own = e.event_tier === 'challenge_championship' && !CCQ_NAME.test(e.event_name) && !/qualifier/i.test(e.event_name)
  const region = named ?? (own ? regionOf(e.timezone) : null)
  return region ? { eventId: e.rph_event_id, region, year: Number(e.event_date.slice(0, 4)) } : null
}

// The invites one event's final standings earned, best rank first.
export function qualificationsOf(q: Qualifier, standings: FinalStanding[]): Qualification[] {
  const line = q.ties ? standings.find((s) => s.rank === q.top)?.match_points : undefined
  return standings
    .filter((s) => !s.disqualified && (s.rank <= q.top || (line !== undefined && s.match_points >= line)))
    .sort((a, b) => a.rank - b.rank)
    .map((s) => ({
      playerId: s.rph_player_id,
      playerName: s.player_name,
      eventId: q.eventId,
      event: q.event,
      region: q.region,
      year: q.year,
      rank: s.rank,
      worlds: Boolean(q.worlds) && s.rank === 1,
    }))
}

// Invites from events the archive doesn't hold, entered by hand from the
// announced results. DLC Kobe and DLC Nanjing aren't on Play Hub, and neither
// are the Mexico City, Seville and Paisley CCQs (their stores ran only side
// events there). With no player id these list on /results/qualifications
// without a badge. `until` is the Play Hub event that replaces a line once it
// is imported: the Taipei CCQ (1259658) is there, but its store never closed it.
export const OFF_ARCHIVE: (Qualification & { until?: string })[] = [
  { playerId: null, playerName: 'Midori (みどり)', eventId: null, event: 'DLC Kobe', region: null, year: 2027, rank: 1, worlds: true },
  { playerId: null, playerName: 'Douham', eventId: null, event: 'DLC Nanjing', region: 'China', year: 2027, rank: 1, worlds: true },
  { playerId: null, playerName: 'Zared A (Zakmas)', eventId: null, event: 'CCQ Reino de Magos México', region: 'North America', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: 'Alejandro G (Idril)', eventId: null, event: 'CCQ Empire Games Seville', region: 'Europe', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: 'Luke Smythe', eventId: null, event: 'CCQ RNG Games Paisley', region: 'Europe', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: '許皓翔 (Shaun)', eventId: null, event: 'CCQ CardMaster Taipei', region: 'Asia', year: 2027, rank: 1, worlds: false, until: '1259658' },
]
