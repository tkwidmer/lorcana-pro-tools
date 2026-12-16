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
