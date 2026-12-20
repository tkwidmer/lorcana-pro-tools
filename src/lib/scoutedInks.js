// Ink scouting (Tournament Lookup): a signed-in user's record of a player's
// inks at an event Play Hub shows none for, shared with their scouting team.
// Rows are scouted_inks' ({ user_id, player_id, inks, updated_at }); RLS
// returns the user's own and their teammates'. Pure; the I/O is
// scoutedInksStore.js.
import { inksOfRelationship } from './tournamentInks'

// One pair per player: the user's own, otherwise the teammate's most recently
// saved. Map of player id (string) → { inks, by } where `by` is 'you' or the
// teammate's name (`names` is { [userId]: name }).
export function resolveScouted(rows, userId, names = {}) {
  const best = new Map()
  for (const row of rows) {
    const held = best.get(row.player_id)
    const better = !held || (row.user_id === userId) > (held.user_id === userId)
      || ((row.user_id === userId) === (held.user_id === userId) && row.updated_at > held.updated_at)
    if (better) best.set(row.player_id, row)
  }
  return new Map([...best].map(([playerId, row]) => [playerId, {
    inks: row.inks,
    by: row.user_id === userId ? 'you' : names[row.user_id] ?? 'a teammate',
  }]))
}

// The matches with each scouted pair stamped on as the deck descriptor label
// Play Hub would have sent (marked `scoutedBy`), wherever Play Hub sent none,
// so every reader of match inks sees them. Play Hub's own label always stays.
export function withScoutedInks(matches, scouted) {
  if (!scouted.size) return matches
  return matches.map((m) => ({
    ...m,
    player_match_relationships: m.player_match_relationships.map((rel) => {
      const found = scouted.get(String(rel.player?.id))
      if (!found || inksOfRelationship(rel)) return rel
      return { ...rel, user_event_status: { ...rel.user_event_status, deck_descriptor_label: { parts: [{ value: found.inks.join(',') }], scoutedBy: found.by } } }
    }),
  }))
}

// Who scouted a relationship's inks, or null when they are Play Hub's (or absent).
export const scoutedBy = (rel) => rel?.user_event_status?.deck_descriptor_label?.scoutedBy ?? null

// How many players' inks in these matches are scouted.
export function scoutedPlayerCount(matches) {
  const ids = new Set()
  for (const m of matches ?? []) for (const rel of m.player_match_relationships) if (scoutedBy(rel)) ids.add(rel.player.id)
  return ids.size
}
