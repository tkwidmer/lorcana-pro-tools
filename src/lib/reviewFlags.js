// Games flagged for review from the extension popup. A flag is
// `{ kind: 'game' | 'replay', duels_id, note, created_at }`: the id from a
// duels.ink /game/<id> or /replay/<id> tab. Match history rows carry both ids
// (game_id, replay_id), so either kind finds its game and its replay link.

const GAME_LOOKBACK_MS = 3 * 60 * 60 * 1000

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

// Each flag with its match history row (null when not found: an older game, or
// a replay that isn't yours) and the duels.ink replay viewer link (null for a
// game whose replay isn't in history yet). Newest flag first.
export function resolveFlags(flags, rows) {
  const byGame = new Map(rows.map(r => [r.game_id, r]))
  const byReplay = new Map(rows.filter(r => r.replay_id).map(r => [r.replay_id, r]))
  return flags
    .map(flag => {
      const row = (flag.kind === 'game' ? byGame : byReplay).get(flag.duels_id) ?? null
      const replayId = flag.kind === 'replay' ? flag.duels_id : row?.replay_id
      return { ...flag, row, replayLink: replayId ? `https://duels.ink/replay/${replayId}` : null }
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

// Plain text for a coach: one line per flag with a replay link.
export function shareText(resolved) {
  return resolved
    .filter(f => f.replayLink)
    .map(f => {
      const vs = f.row ? `${f.row.result} vs ${f.row.opp_display_name} (${f.row.opp_deck_colors})` : 'Replay'
      // One line per game: a multi-line note is flattened.
      return [vs, f.note.replace(/\s+/g, ' ').trim(), f.replayLink].filter(Boolean).join(' — ')
    })
    .join('\n')
}
