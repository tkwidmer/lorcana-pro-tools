// Championship and Worlds invites earned at the season's DLCs and CCQs, derived from
// the archive's final standings. Play Hub doesn't record invites, so the
// rules are set by hand per event, from each DLC's announcement:
// - NA / EU Main Event 1: everyone on or above 32nd place's match points
//   qualifies for the region's championship; the winner also for Worlds.
// - NA / EU Main Event 2: the top 8, a hard cut.
// - Asia (excluding China and Japan): the top 16 of DLC Bangkok, a hard cut,
//   its winner also for Worlds; and each CCQ's winner.
// - Oceania: the top 8 of the Brisbane and Melbourne CCQs (Sydney, Auckland
//   and DLC Melbourne not confirmed yet).
// - China: the top 16 of DLC Nanjing (its winner also for Worlds) and each
//   CCQ's winner. Japan: each CCQ's winner (CCQ Osaka: one per block when
//   more than 256 entered) and the reigning Japan Champion.
// Only events in the archive can have a row: the Melbourne CCQ and every
// Chinese and Japanese event are not imported yet, so add theirs when they
// are. A North American or European CCQ's winner qualifies for the region's
// championship; `top: 2` marks the two where 2nd place was invited as well.
// A disqualified player earns nothing.

export interface Qualifier {
  eventId: string // Play Hub event id
  event: string // as shown beside the invite
  region: string // whose championship the invite is for
  year: number // the championship (and Worlds) year
  top: number // the rank that qualifies
  ties?: boolean // also everyone level on match points with that rank
  worlds?: boolean // the winner is invited to Worlds
}

export const QUALIFIERS: Qualifier[] = [
  { eventId: '1233041', event: 'DLC Bangkok', region: 'Asia', year: 2027, top: 16, worlds: true },
  { eventId: '1125179', event: 'CCQ Singapore (Hideout)', region: 'Asia', year: 2027, top: 1 },
  { eventId: '1126165', event: 'CCQ Hong Kong (League Castle)', region: 'Asia', year: 2027, top: 1 },
  { eventId: '1250386', event: 'CCQ Brisbane', region: 'Oceania', year: 2027, top: 8 },
  { eventId: '1254364', event: 'DLC London Main Event 1', region: 'Europe', year: 2027, top: 32, ties: true, worlds: true },
  { eventId: '1254365', event: 'DLC London Main Event 2', region: 'Europe', year: 2027, top: 8 },
  { eventId: '943174', event: 'CCQ White Rabbit Essen', region: 'Europe', year: 2027, top: 1 },
  { eventId: '943395', event: 'CCQ Lore League Senigallia', region: 'Europe', year: 2027, top: 1 },
  { eventId: '951374', event: 'CCQ Malmö Game Week', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1007231', event: 'CCQ Rarehuntershop', region: 'Europe', year: 2027, top: 2 },
  { eventId: '921312', event: 'CCQ Lorca-Breizh', region: 'Europe', year: 2027, top: 2 },
  { eventId: '1241549', event: 'CCQ Dutch Open Series CardCon', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1256351', event: 'DLC London Infinity CCQ', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1253902', event: 'CCQ Ravensburger Museum', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1196920', event: 'CCQ GoodGames Bern', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1298039', event: 'CCQ Manga Barcelona', region: 'Europe', year: 2027, top: 1 },
  { eventId: '1323660', event: 'DLC Tampa Main Event 1', region: 'North America', year: 2027, top: 32, ties: true, worlds: true },
  { eventId: '1325863', event: 'DLC Tampa Main Event 2', region: 'North America', year: 2027, top: 8 },
  { eventId: '845499', event: 'CCQ D23 Expo', region: 'North America', year: 2027, top: 1 },
  { eventId: '447021', event: 'CCQ Woodzshack TCG', region: 'North America', year: 2027, top: 1 },
  { eventId: '853992', event: 'CCQ Brainwash Cards', region: 'North America', year: 2027, top: 1 },
  { eventId: '838766', event: "CCQ Charlie's Collectible Show", region: 'North America', year: 2027, top: 1 },
  { eventId: '1016280', event: 'CCQ Game Grid Open', region: 'North America', year: 2027, top: 1 },
  { eventId: '770995', event: 'CCQ The Cauldron Cup', region: 'North America', year: 2027, top: 1 },
  { eventId: '1222099', event: 'CCQ Through the Decades', region: 'North America', year: 2027, top: 1 },
  { eventId: '906360', event: 'CCQ Leaf Peeper', region: 'North America', year: 2027, top: 1 },
  { eventId: '946273', event: 'CCQ Comic Con Chattanooga', region: 'North America', year: 2027, top: 1 },
  { eventId: '980505', event: 'CCQ Last Stand Collectibles', region: 'North America', year: 2027, top: 1 },
  { eventId: '1016703', event: 'CCQ Tri County Collectibles', region: 'North America', year: 2027, top: 1 },
  { eventId: '1302702', event: 'CCQ PAX Unplugged', region: 'North America', year: 2027, top: 1 },
  { eventId: '980288', event: 'CCQ Collector Store', region: 'North America', year: 2027, top: 1 },
  { eventId: '1225619', event: 'CCQ Desert Valley Showdown', region: 'North America', year: 2027, top: 1 },
  { eventId: '1325866', event: 'DLC Tampa Infinity CCQ', region: 'North America', year: 2027, top: 1 },
]

export interface StandingRow {
  rph_player_id: string
  player_name: string
  rank: number
  match_points: number
  disqualified: boolean
}

export interface Qualification {
  playerId: string | null // null: not a Play Hub player the archive knows
  playerName: string
  eventId: string | null // null: the event isn't in the archive
  event: string
  region: string | null // null: a Worlds invite only
  year: number
  rank: number
  worlds: boolean
}

// The invites one event's final standings earned, best rank first.
export function qualificationsOf(q: Qualifier, standings: StandingRow[]): Qualification[] {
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

// Invites earned at events the archive doesn't hold, entered by hand from the
// announced results: Japan's and China's circuits aren't on Play Hub, and
// four CCQs aren't imported (Mexico City, Seville, Paisley, Taipei: once one is,
// give it a QUALIFIERS row and drop its line here). With no player id they
// list on /results/qualifications without a badge.
export const OFF_ARCHIVE: Qualification[] = [
  { playerId: null, playerName: 'Midori (みどり)', eventId: null, event: 'DLC Kobe', region: null, year: 2027, rank: 1, worlds: true },
  { playerId: null, playerName: 'Zared A (Zakmas)', eventId: null, event: 'CCQ Reino de Magos México', region: 'North America', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: 'Alejandro G (Idril)', eventId: null, event: 'CCQ Empire Games Seville', region: 'Europe', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: 'Luke Smythe', eventId: null, event: 'CCQ RNG Games Paisley', region: 'Europe', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: '許皓翔 (Shaun)', eventId: null, event: 'CCQ CardMaster Taipei', region: 'Asia', year: 2027, rank: 1, worlds: false },
  { playerId: null, playerName: 'Douham', eventId: null, event: 'DLC Nanjing', region: 'China', year: 2027, rank: 1, worlds: true },
]
