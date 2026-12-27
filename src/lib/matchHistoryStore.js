// Match History's localStorage: deck names (shared with Deck Doctor and the
// gamelog import), the cache of each deck's current list, and the ids of decks
// duels.ink no longer has. All of it is refetched from duels.ink, so stored text
// that is not JSON, or not the expected object or array, reads as empty and
// the next write replaces it.
import { readJson, writeJson } from './localJson'

const DECK_NAMES_KEY = 'lorcana_deck_names'
const DECK_DETAILS_KEY = 'lorcana_deck_details'
const DELETED_DECKS_KEY = 'lorcana_deleted_deck_ids'
const MY_NAME_KEY = 'lorcana_my_name'

export const readDeckNames = () => readJson(DECK_NAMES_KEY, {})
export const saveDeckNames = (names) => writeJson(DECK_NAMES_KEY, names)

export const readMyName = () => localStorage.getItem(MY_NAME_KEY) ?? ''

export const readDeckDetails = () => readJson(DECK_DETAILS_KEY, {})
export const cacheDeckDetail = (id, deck) => writeJson(DECK_DETAILS_KEY, { ...readDeckDetails(), [id]: deck })

export const getDeletedDeckIds = () => new Set(readJson(DELETED_DECKS_KEY, []))
export const markDeckDeleted = (id) => writeJson(DELETED_DECKS_KEY, [...getDeletedDeckIds().add(id)])
