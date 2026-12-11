// Games flagged for review from the extension popup. A flag is
// `{ kind: 'game' | 'replay', duels_id, note, created_at, archived_at }`: the id from a
// duels.ink /game/<id> or /replay/<id> tab. Match history rows carry both ids
// (game_id, replay_id), so either kind finds its game and its replay link.
// What the owner's history resolves is saved on the flag (replay_id, result,
// opp_name, opp_colors), so a coach's shared view shows it without history.

const GAME_LOOKBACK_MS = 3 * 60 * 60 * 1000

export const NOTE_MAX = 2000

export function flagKey(flag) {
  return `${flag.kind}:${flag.duels_id}`
}

// Replay flags for the duels.ink replay links (/replay/<id>, or the /r/<id>
// download form) in pasted text. A /game/ link is not taken: only a replay
// resolves on its own (detailsFromReplay), a game needs match history.
export function flagsFromLinks(text, now = new Date()) {
  const created_at = now.toISOString()
  const flags = [...text.matchAll(/duels\.ink\/(?:replay|r)\/([0-9a-f-]{36})/gi)]
    .map(m => ({ kind: 'replay', duels_id: m[1].toLowerCase(), note: '', created_at }))
  return [...new Map(flags.map(f => [flagKey(f), f])).values()]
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
        deckCards: row?.your_decklist ?? flag.decklist ?? null,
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

// The columns to save on a replay flag from its duels.ink replay file, which
// alone names the players, the winner and the deck of whoever saved it (the
// file's `perspective`), so a pasted replay of any age, or someone else's,
// resolves without match history.
export function detailsFromReplay(replay) {
  const me = replay.perspective
  const counts = new Map()
  for (const cardId of replay.decklist) counts.set(cardId, (counts.get(cardId) ?? 0) + 1)
  return {
    replay_id: replay.baseSnapshot.replayId,
    result: replay.winner == null ? null : replay.winner === me ? 'win' : 'loss',
    opp_name: replay.playerNames[me === 1 ? 2 : 1],
    opp_colors: replay.baseSnapshot.coinTossInks.opponentInks.map(i => i[0].toUpperCase() + i.slice(1)).join('/'),
    decklist: [...counts].map(([cardId, count]) => ({ cardId, count })),
  }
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
