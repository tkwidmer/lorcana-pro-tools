// Match History's localStorage: deck names (shared with Deck Doctor and the
// gamelog import), the cache of each deck's current list, and the ids of decks
// duels.ink no longer has. All of it is refetched from duels.ink, so stored text
// that is not JSON, or not the expected object or array, reads as empty and
// the next write replaces it.
const DECK_NAMES_KEY = 'lorcana_deck_names'
const DECK_DETAILS_KEY = 'lorcana_deck_details'
const DELETED_DECKS_KEY = 'lorcana_deleted_deck_ids'
const MY_NAME_KEY = 'lorcana_my_name'

function read(key, empty) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (value && typeof value === 'object' && Array.isArray(value) === Array.isArray(empty)) return value
  } catch {
    // not JSON: empty
  }
  return empty
}
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export const readDeckNames = () => read(DECK_NAMES_KEY, {})
export const saveDeckNames = (names) => write(DECK_NAMES_KEY, names)

export const readMyName = () => localStorage.getItem(MY_NAME_KEY) ?? ''

export const readDeckDetails = () => read(DECK_DETAILS_KEY, {})
export const cacheDeckDetail = (id, deck) => write(DECK_DETAILS_KEY, { ...readDeckDetails(), [id]: deck })

export const getDeletedDeckIds = () => new Set(read(DELETED_DECKS_KEY, []))
export const markDeckDeleted = (id) => write(DELETED_DECKS_KEY, [...getDeletedDeckIds().add(id)])
