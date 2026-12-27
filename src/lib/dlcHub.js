import { withTopCut } from './bracket'
import { isPlayedResult, latestRound, liveStandings, roundProgress, splitByPhase } from './tournamentStandings'

// The DLC the /dlc hub shows: its major events (Play Hub event ids, labelled
// as the hub's event picker shows them, `bestOf` on the ones that pay Best Of
// promos: the main events, not the CCQ) and its days, local time, inclusive.
// The home page banner runs from the swap until a week after the last day.
// Swap in the next DLC's events when it's announced.
export const CURRENT_DLC = {
  name: 'DLC Tampa',
  start: '2026-12-18',
  end: '2026-12-20',
  events: [
    { eventId: '1323660', label: 'Main Event 1', bestOf: true },
    { eventId: '1325863', label: 'Main Event 2', bestOf: true },
    { eventId: '1325866', label: 'Infinity CCQ' },
  ],
}

// Where `now` falls against the DLC's days, in the visitor's time zone:
// 'upcoming', 'live' (first day through the last), 'finished' (the week
// after, through the following weekend) or 'over'.
export function dlcStatus(dlc, now) {
  const day = (d) => d.toLocaleDateString('en-CA')
  const today = day(now)
  if (today < dlc.start) return 'upcoming'
  if (today <= dlc.end) return 'live'
  const weekAfter = new Date(`${dlc.end}T00:00`)
  weekAfter.setDate(weekAfter.getDate() + 7)
  return today <= day(weekAfter) ? 'finished' : 'over'
}

// Where an event is: its final, its top cut, its Swiss round, or not started.
// `structure.finished` is Play Hub calling the event complete.
export function eventProgress(structure, champion) {
  if (champion || structure.finished) return 'Final results'
  if (structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION') return 'Top cut'
  if (structure.activeRoundNumber) return `Round ${structure.activeRoundNumber} of ${structure.totalSwissRounds} Swiss`
  return 'Not started yet'
}

// The hub's standings, rebuilt from every reported Swiss match so a round in
// progress shows as its results come in: over the published `standings`, or
// over the registrations (`roster`) from round 1's first played result until
// Play Hub publishes a round; then the top cut by how far each player got.
// `rows` is empty before that. `liveRound` is { round, reported, total } while
// a round newer than the published one has matches.
export function hubStandings({ standings, roster, matches, structure }) {
  const { swiss, bracket } = splitByPhase(matches, structure.eliminationPhaseNames)
  const base = standings ?? (swiss.some(isPlayedResult) ? roster : null)
  const rows = base ? withTopCut(liveStandings(base, swiss), bracket) : []
  const round = latestRound(swiss)
  return { rows, liveRound: rows.length && round > (structure.currentRoundNumber ?? 0) ? roundProgress(swiss, round) : null }
}
