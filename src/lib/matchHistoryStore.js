// Match History's localStorage: deck names (shared with Deck Doctor and the
// gamelog import), the cache of each deck's current list, and the ids of decks
// duels.ink no longer has. The readers throw on stored text that is not JSON.
const DECK_NAMES_KEY = 'lorcana_deck_names'
const DECK_DETAILS_KEY = 'lorcana_deck_details'
const DELETED_DECKS_KEY = 'lorcana_deleted_deck_ids'
const MY_NAME_KEY = 'lorcana_my_name'

const read = (key, fallback) => JSON.parse(localStorage.getItem(key) ?? fallback)
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export const readDeckNames = () => read(DECK_NAMES_KEY, '{}')
export const saveDeckNames = (names) => write(DECK_NAMES_KEY, names)

export const readMyName = () => localStorage.getItem(MY_NAME_KEY) ?? ''

export const readDeckDetails = () => read(DECK_DETAILS_KEY, '{}')
export const cacheDeckDetail = (id, deck) => write(DECK_DETAILS_KEY, { ...readDeckDetails(), [id]: deck })

export function getDeletedDeckIds() {
  try { return new Set(read(DELETED_DECKS_KEY, '[]')) } catch { return new Set() }
}
export const markDeckDeleted = (id) => write(DELETED_DECKS_KEY, [...getDeletedDeckIds().add(id)])
