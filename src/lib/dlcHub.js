// The DLC the /dlc hub shows: its major events (Play Hub event ids, labelled
// as the hub's event picker shows them) and the dates the home page banner
// runs, local time, inclusive. Swap in the next DLC's events when it's announced.
export const CURRENT_DLC = {
  name: 'DLC London',
  start: '2026-11-13',
  end: '2026-11-15',
  events: [
    { eventId: '1254364', label: 'Main Event 1' },
    { eventId: '1254365', label: 'Main Event 2' },
    { eventId: '1256351', label: 'Infinity CCQ' },
  ],
}

// Whether `now` falls on one of the DLC's days, in the visitor's time zone.
export function dlcActive(dlc, now) {
  const today = now.toLocaleDateString('en-CA')
  return dlc.start <= today && today <= dlc.end
}
