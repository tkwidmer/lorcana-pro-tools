// Games flagged for review from the extension popup. A flag is
// `{ kind: 'game' | 'replay', duels_id, note, created_at }`: the id from a
// duels.ink /game/<id> or /replay/<id> tab. Match history rows carry both ids
// (game_id, replay_id), so either kind finds its game and its replay link.
// What the owner's history resolves is saved on the flag (replay_id, result,
// opp_name, opp_colors), so a coach's shared view shows it without history.

const GAME_LOOKBACK_MS = 3 * 60 * 60 * 1000

export const NOTE_MAX = 500

export function flagKey(flag) {
  return `${flag.kind}:${flag.duels_id}`
}

// Where to start fetching match history: a game is flagged during or after
// play, so it started at most a few hours before its oldest flag.
export function historyFrom(flags) {
  if (flags.length === 0) return null
  const oldest = Math.min(...flags.map(f => Date.parse(f.created_at)))
  return new Date(oldest - GAME_LOOKBACK_MS).toISOString()
}

// Each flag with its match history row (null when not found: an older game, a
// replay that isn't yours, or a coach without history), the details to show
// (from the row, else what was saved on the flag) and the duels.ink replay
// viewer link (null for a game whose replay isn't known yet). Newest first.
export function resolveFlags(flags, rows) {
  const byGame = new Map(rows.map(r => [r.game_id, r]))
  const byReplay = new Map(rows.filter(r => r.replay_id).map(r => [r.replay_id, r]))
  return flags
    .map(flag => {
      const row = (flag.kind === 'game' ? byGame : byReplay).get(flag.duels_id) ?? null
      const replayId = flag.kind === 'replay' ? flag.duels_id : (row?.replay_id ?? flag.replay_id)
      return {
        ...flag,
        row,
        result: row?.result ?? flag.result ?? null,
        oppName: row?.opp_display_name ?? flag.opp_name ?? null,
        oppColors: row?.opp_deck_colors ?? flag.opp_colors ?? null,
        replayLink: replayId ? `https://duels.ink/replay/${replayId}` : null,
        deckLink: decklistLink(row?.your_decklist ?? flag.decklist),
      }
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

// Resolved flags whose history row isn't saved on the flag yet, with the
// columns to save.
export function detailsToSave(resolved) {
  return resolved
    // Each condition must turn false once saved, or the page saves on every load.
    .filter(f => f.row?.replay_id && (f.replay_id == null || (f.decklist == null && f.row.your_decklist)))
    .map(f => ({
      flag: f,
      details: {
        replay_id: f.row.replay_id, result: f.row.result, opp_name: f.row.opp_display_name, opp_colors: f.row.opp_deck_colors,
        decklist: f.row.your_decklist,
      },
    }))
}

// duels.ink's deck builder with the list pre-filled for import (its
// "Deck import links": '<count> (<cardId>)' lines, URL-encoded).
export function decklistLink(decklist) {
  if (!decklist?.length) return null
  const text = decklist.map(e => `${e.count} (${e.cardId})`).join('\n')
  return `https://duels.ink/decks/new?import=${encodeURIComponent(text)}`
}

// Plain text for a coach: one line per flag with a replay link.
export function shareText(resolved) {
  return resolved
    .filter(f => f.replayLink)
    .map(f => {
      const vs = f.oppName ? `${f.result} vs ${f.oppName} (${f.oppColors})` : 'Replay'
      // One line per game: a multi-line note is flattened.
      return [vs, f.note.replace(/\s+/g, ' ').trim(), f.replayLink].filter(Boolean).join(' — ')
    })
    .join('\n')
}
