import { describe, it, expect } from 'vitest'
import { championshipOf, qualificationsOf, qualifierOf, regionOf } from '../qualifications'

const row = (id: number, rank: number, match_points: number, disqualified = false) => ({
  rph_player_id: String(id), player_name: `P${id}`, rank, match_points, disqualified,
})
const base = { eventId: '1', event: 'DLC Test', region: 'Europe', year: 2027 }

describe('qualificationsOf', () => {
  // ranks 1..5 on 12, 9, 9, 9, 6 points
  const standings = [row(5, 5, 6), row(1, 1, 12), row(2, 2, 9), row(3, 3, 9), row(4, 4, 9)]

  it('a hard cut takes the top ranks only, best first', () => {
    const got = qualificationsOf({ ...base, top: 2 }, standings)
    expect(got.map((q) => q.playerId)).toEqual(['1', '2'])
    expect(got.every((q) => !q.worlds)).toBe(true)
  })

  it('with ties, everyone level on points with the last rank is in', () => {
    expect(qualificationsOf({ ...base, top: 2, ties: true }, standings).map((q) => q.playerId)).toEqual(['1', '2', '3', '4'])
  })

  it('the winner earns Worlds only where the event awards it', () => {
    const got = qualificationsOf({ ...base, top: 2, worlds: true }, standings)
    expect(got.map((q) => q.worlds)).toEqual([true, false])
  })

  it('a disqualified player earns nothing', () => {
    const dq = [row(1, 1, 12, true), row(2, 2, 9)]
    expect(qualificationsOf({ ...base, top: 2, worlds: true }, dq).map((q) => [q.playerId, q.worlds])).toEqual([['2', false]])
  })
})

// Every archived event from 2026-08-01 to 2026-12-21 on a major template or
// named like a qualifier, a Challenge or a main event, as the archive holds
// them: id, name, date, tier, starting players, time zone.
const ARCHIVE: [string, string, string, string | null, number, string][] = [
  ['788877', 'Asia Championship Qualifier Thailand — Main Event (2 Aug 2026)', '2026-08-02', 'weekly_constructed', 224, 'Asia/Bangkok'],
  ['816596', 'Asia Championship Qualifier Thailand — Side Event (2 Aug 2026)', '2026-08-02', 'weekly_constructed', 129, 'Asia/Bangkok'],
  ['729615', 'Asia Championship Qualifier Malaysia', '2026-08-08', 'weekly_constructed', 47, 'Asia/Kuala_Lumpur'],
  ['845499', 'D23 - Sat - 10am - Challenge Championship Qualifier (CCQ)', '2026-08-15', 'weekly_constructed', 128, 'America/Chicago'],
  ['846907', 'Asia Championship Qualifier Hong Kong - 2026', '2026-08-16', 'weekly_constructed', 172, 'Asia/Hong_Kong'],
  ['447021', 'Woodzshacktcg multi case  ccq', '2026-08-22', 'weekly_constructed', 128, 'America/New_York'],
  ['886050', 'Last Chance Qualifier # 1 - NA Championship Friday 9am', '2026-08-28', 'lcq', 495, 'America/Los_Angeles'],
  ['886069', 'Last Chance Qualifier #2 - NA Championship Friday 9am', '2026-08-28', 'lcq', 495, 'America/Los_Angeles'],
  ['886104', 'Disney Lorcana Challenge North American Championship', '2026-08-29', 'challenge_championship', 136, 'America/Los_Angeles'],
  ['903021', 'Disney Lorcana TCG Asia Championship 2026 Main Event', '2026-09-05', 'weekly_constructed', 66, 'Asia/Hong_Kong'],
  ['924485', 'European Championship Last Chance Qualifier #1', '2026-09-11', 'lcq', 506, 'Europe/Paris'],
  ['924486', 'European Championship Last Chance Qualifier #2', '2026-09-11', 'lcq', 508, 'Europe/Paris'],
  ['924487', 'European Championship', '2026-09-12', 'challenge_championship', 200, 'Europe/Paris'],
  ['853992', 'Lorcana X Brainwash Cards 2K CCQ', '2026-09-19', 'weekly_constructed', 121, 'America/New_York'],
  ['943122', 'Disney Lorcana Challenge - Championship Brazil 2026', '2026-09-19', 'challenge', 34, 'America/Sao_Paulo'],
  ['943174', 'Disney Lorcana: CCQ Essen 2026', '2026-09-19', 'weekly_constructed', 128, 'Europe/Berlin'],
  ['943395', 'CCQ - SENIGALLIA', '2026-09-19', 'weekly_constructed', 130, 'Europe/Rome'],
  ['838766', "Charlie's Collectible Show $10,000 Weekend & Official CCQ", '2026-09-26', 'weekly_constructed', 177, 'America/New_York'],
  ['951374', '[CCQ] MGW Lorcana Open #3', '2026-09-26', 'weekly_constructed', 136, 'Europe/Stockholm'],
  ['1007231', 'Iconic Tour - CCQ', '2026-10-03', null, 205, 'Europe/Vienna'],
  ['1016280', 'Game Grid Open - CCQ', '2026-10-03', null, 95, 'America/Denver'],
  ['770995', 'The Cauldron Cup CCQ - $5,000 Challenge Championship Qualifier', '2026-10-10', 'weekly_constructed', 138, 'America/Chicago'],
  ['945682', 'CCQ - PARALELO Heroinas + D23  [10/10/26]', '2026-10-10', 'weekly_constructed', 35, 'Europe/Madrid'],
  ['1222099', 'Through The Decades CCQ Infinity 5K', '2026-10-24', 'weekly_constructed', 79, 'America/Kentucky/Louisville'],
  ['921312', 'Grand Tournoi CCQ Lorca-Breizh 200 joueurs (Construit)', '2026-10-24', 'weekly_constructed', 144, 'Europe/Paris'],
  ['1233041', 'Disney Lorcana TCG Challenge Bangkok 2026 - Main Event', '2026-10-31', 'weekly_constructed', 778, 'Asia/Bangkok'],
  ['1125179', 'HIDEOUT CCQ', '2026-11-07', 'weekly_constructed', 126, 'Asia/Singapore'],
  ['1241549', 'DOS CardCon CCQ', '2026-11-07', null, 219, 'Europe/Amsterdam'],
  ['906360', 'Disney Lorcana Leaf Peeper CCQ', '2026-11-07', 'weekly_constructed', 125, 'America/New_York'],
  ['946273', 'Comic Con Chattanooga CCQ', '2026-11-07', 'weekly_constructed', 126, 'America/New_York'],
  ['1254364', 'DLC London: Main Event 1', '2026-11-13', 'challenge', 1633, 'Europe/London'],
  ['1250386', '2026-2027 Season of Villainy - BRISBANE - Challenge Championship Qualifier', '2026-11-14', null, 166, 'Australia/Brisbane'],
  ['1254365', 'DLC London: Main Event 2', '2026-11-14', 'challenge', 345, 'Europe/London'],
  ['1254411', 'DLC London: Youth Division (Ages 13-17)', '2026-11-14', 'challenge', 39, 'Europe/London'],
  ['1256351', 'DLC London: Challenge Championship Qualifier', '2026-11-14', 'challenge_championship', 170, 'Europe/London'],
  ['1256609', 'Saturday 09:00 - Villain Challenge: Gaston', '2026-11-14', 'side_events', 543, 'Europe/London'],
  ['1259322', 'Sunday 09:00 - Villain Challenge: Ursula', '2026-11-15', 'side_events', 348, 'Europe/London'],
  ['1253902', 'CCQ im Museum Ravensburger', '2026-11-21', null, 116, 'Europe/Berlin'],
  ['980505', 'Once Upon a CCQ at Last Stand', '2026-11-21', null, 134, 'America/Los_Angeles'],
  ['1196920', 'GoodGames CCQ Championship Switzerland Bern', '2026-11-22', 'weekly_constructed', 93, 'Europe/Zurich'],
  ['1016703', 'Disney Lorcana CCQ at Tri County Collectibles- Fenton, MI', '2026-11-28', null, 121, 'America/Detroit'],
  ['1126165', 'Disney Lorcana TCG 2026-2027 Challenge Championship Qualifiers', '2026-12-05', 'weekly_constructed', 126, 'Asia/Hong_Kong'],
  ['1298039', '32 Manga Barcelona Challenge Championship Qualifier', '2026-12-05', 'weekly_constructed', 170, 'Europe/Madrid'],
  ['1302702', 'Sat - 12PM - (CCQ) Challenge Championship Qualifier', '2026-12-05', 'challenge_championship', 124, 'America/New_York'],
  ['980288', 'The Collector Store - $5000 Challenge Championship Qualifier', '2026-12-12', null, 170, 'America/Chicago'],
  ['1323660', 'Disney Lorcana Challenge - Friday Main Event 1', '2026-12-18', 'challenge', 1516, 'America/New_York'],
  ['1225619', 'Desert Valley Showdown CCQ 2 Day Event', '2026-12-19', null, 95, 'America/Los_Angeles'],
  ['1325863', 'Disney Lorcana Challenge - Saturday - Main Event 2', '2026-12-19', 'challenge', 428, 'America/New_York'],
  ['1325866', 'Disney Lorcana Challenge Championship Qualifier (CCQ) - Infinity Constructed', '2026-12-19', 'challenge_championship', 216, 'America/New_York'],
  ['1329470', 'DLC - Sat 9am - Villain Challenge: Gaston - Core Constructed', '2026-12-19', 'side_events', 382, 'America/New_York'],
  ['1329472', 'DLC - Sun 9am - Villain Challenge: Ursula - Core Constructed', '2026-12-20', 'side_events', 398, 'America/New_York'],
]
const event = ([rph_event_id, event_name, event_date, event_tier, starting_player_count, timezone]: (typeof ARCHIVE)[number]) => ({
  rph_event_id, event_name, event_date, event_tier, starting_player_count, timezone,
})

describe('qualifierOf', () => {
  // The qualifiers of the 26-27 season so far, each checked against the announced invites.
  const ids = (s: string) => s.split(' ')
  const NA_CCQ = ids('845499 447021 853992 838766 1016280 770995 1222099 906360 946273 980505 1016703 1302702 980288 1225619 1325866')
  const EU_CCQ = ids('943174 943395 951374 1241549 1256351 1253902 1196920 1298039')
  const expected: Record<string, string> = {
    ...Object.fromEntries(NA_CCQ.map((id) => [id, 'North America top 1'])),
    ...Object.fromEntries(EU_CCQ.map((id) => [id, 'Europe top 1'])),
    '1007231': 'Europe top 2',
    '921312': 'Europe top 2',
    '1125179': 'Asia top 1',
    '1126165': 'Asia top 1',
    '1250386': 'Oceania top 8',
    '1233041': 'Asia top 16 worlds',
    '1254364': 'Europe top 32 ties worlds',
    '1254365': 'Europe top 8',
    '1323660': 'North America top 32 ties worlds',
    '1325863': 'North America top 8',
  }

  it('classifies the whole archive: every real qualifier and nothing else', () => {
    const got: Record<string, string> = {}
    for (const e of ARCHIVE.map(event)) {
      const q = qualifierOf(e)
      if (q) got[q.eventId] = `${q.region} top ${q.top}${q.ties ? ' ties' : ''}${q.worlds ? ' worlds' : ''}`
    }
    expect(got).toEqual(expected)
  })

  it('a season runs August to July and feeds the year it ends in', () => {
    const ccq = { rph_event_id: '9', event_name: 'Some CCQ', event_tier: null, starting_player_count: 100, timezone: 'Europe/Rome' }
    expect(qualifierOf({ ...ccq, event_date: '2026-07-31' })).toBeNull() // before the first tracked season
    expect(qualifierOf({ ...ccq, event_date: '2027-07-25' })?.year).toBe(2027)
    expect(qualifierOf({ ...ccq, event_date: '2027-08-14' })?.year).toBe(2028)
  })

  it('leaves out a CCQ weekend\'s other events and trial-sized CCQs', () => {
    const at = { rph_event_id: '9', event_date: '2026-12-06', event_tier: null, timezone: 'Europe/London' }
    expect(qualifierOf({ ...at, event_name: 'CCQ Sunday Side Event - Core', starting_player_count: 64 })).toBeNull()
    expect(qualifierOf({ ...at, event_name: 'Pre-CCQ Warm-Up Tournament', starting_player_count: 64 })).toBeNull()
    expect(qualifierOf({ ...at, event_name: 'Construido 5k CCQ #2', starting_player_count: 15 })).toBeNull()
  })

  it('a region without an announced rule qualifies nobody', () => {
    const dlc = { rph_event_id: '9', event_date: '2027-02-01', event_tier: 'challenge', starting_player_count: 500 }
    expect(qualifierOf({ ...dlc, event_name: 'Disney Lorcana Challenge: Melbourne', timezone: 'Australia/Melbourne' })).toBeNull()
    expect(qualifierOf({ ...dlc, event_name: 'Disney Lorcana Challenge: São Paulo', timezone: 'America/Sao_Paulo' })).toBeNull()
    expect(qualifierOf({ ...dlc, event_name: 'Disney Lorcana Challenge: Turin', timezone: 'Europe/Rome' })).toMatchObject({ region: 'Europe', top: 32, ties: true, worlds: true })
  })
})

describe('championshipOf', () => {
  it('finds the archive\'s championships, and not the CCQs on their template', () => {
    const got = ARCHIVE.map(event).map(championshipOf).filter((c) => c !== null)
    expect(got).toEqual([
      { eventId: '886104', region: 'North America', year: 2026 },
      { eventId: '903021', region: 'Asia', year: 2026 },
      { eventId: '924487', region: 'Europe', year: 2026 },
      { eventId: '943122', region: 'Brazil', year: 2026 },
    ])
  })
})

describe('regionOf', () => {
  it('reads the region from the event time zone', () => {
    expect(regionOf('America/Mexico_City')).toBe('North America')
    expect(regionOf('America/Argentina/Buenos_Aires')).toBeNull()
    expect(regionOf('Asia/Tokyo')).toBe('Japan')
    expect(regionOf('Asia/Shanghai')).toBe('China')
    expect(regionOf('Asia/Taipei')).toBe('Asia')
    expect(regionOf('Asia/Dubai')).toBeNull()
    expect(regionOf('Pacific/Auckland')).toBe('Oceania')
    expect(regionOf(null)).toBeNull()
  })
})
