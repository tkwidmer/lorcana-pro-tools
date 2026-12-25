import { fetchGamelogBuffer } from './duelsApi'
import { saveGamelog } from './gamelogHistory'
import { decompressGzip, parseGamelog } from './parseGamelog'

// Downloads one game's log from duels.ink, parses it with `meta` (see
// gamelogMeta() in matchHistory.js) and saves it for Analytics. `fetchBuffer`
// lets a caller wrap the download, e.g. in a rate-limit retry.
export async function importGamelog(gamelogId, meta, fetchBuffer = fetchGamelogBuffer) {
  const logs = JSON.parse(await decompressGzip(await fetchBuffer(gamelogId)))
  await saveGamelog(gamelogId, parseGamelog(gamelogId, logs, meta), logs)
}
