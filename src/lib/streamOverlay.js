// Pure helpers shared by the Stream Overlay control panel, the OBS view and
// the players' controller. The source of truth is a `stream_tables` row
// (supabase/migrations/012_stream_tables.sql — one column per overlay
// field); these turn a row into the render shape and panel actions into
// column patches. Data access lives in streamTables.js; the linked event's
// snapshots in streamSnapshots.js, the archive player card in
// streamPlayerCard.js, the metagame chart in streamMeta.js, and what only the
// view or only the panel derives in streamView.js and streamPanel.js.

import { resolveColors } from './inkColors'
import { topCutLabel } from './bracket'
import { inksOfRelationship } from './tournamentInks'
import { matchResultForPlayer } from './tournamentApi'
import { pdfName } from './cardePdf'

export { metaSlices } from './streamMeta'

export const OVERLAY_WIDTH = 1920
export const OVERLAY_HEIGHT = 1080

export const MAX_GAME_WINS = 2

// A game of Lorcana is won at 20 lore: the view pulses the number there as a
// cue to tap the game win (never automatic — a mis-tap shouldn't flip the
// screen to Winner).
export const WINNING_LORE = 20

// The size class for a name in a fixed-width slot: the largest of `sizes`
// (ordered big → small) whose character budget the name fits, so a long RPH
// name shrinks instead of truncating. Budgets are per slot, measured for
// Oswald caps at that slot's width.
export function nameSizeClass(name, sizes) {
  return (sizes.find(([, maxChars]) => name.length <= maxChars) ?? sizes[sizes.length - 1])[0]
}

// How long a featured card stays on stream in the 'fade' mode, and the fade
// out at the end of it.
export const FEATURED_SECONDS = 15
export const FEATURED_FADE_MS = 500

// Where a side's featured card is: 'hidden', 'shown', or 'fading' over its
// last FEATURED_FADE_MS. `mode` is the row's featured_cards ('off' / 'fade' /
// 'stay'); `featuredAt` is when it was picked (ms since epoch). Both the view
// and the panel's picker read it, so the tile's highlight matches the stream.
export function featuredPhase(mode, name, featuredAt, now) {
  if (mode === 'off' || !name) return 'hidden'
  if (mode === 'stay') return 'shown'
  const left = featuredAt + FEATURED_SECONDS * 1000 - now
  if (!(left > 0)) return 'hidden'
  return left <= FEATURED_FADE_MS ? 'fading' : 'shown'
}

// Card image aspect (LorcanaJSON thumbnails are 367×512).
export const CARD_ASPECT = 512 / 367

// The largest card width (whole pixels) that fits `n` cards into a
// width × height box with `gap` between them, over every column count.
export function deckCardWidth(n, width, height, gap) {
  let best = 0
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols)
    const byWidth = (width - (cols - 1) * gap) / cols
    const byHeight = (height - (rows - 1) * gap) / rows / CARD_ASPECT
    best = Math.max(best, Math.min(byWidth, byHeight))
  }
  return Math.floor(best)
}

// The site's own look: ink black fill, forge gold accent (src/index.css).
export const DEFAULT_THEME = { fill: '#17171a', accent: '#b5832a' }

// Text on the fill: the site's paper white on a dark fill, ink on a light
// one, by WCAG relative luminance so an organizer's pale theme still reads.
// A deck's inks from its matched entries (matchDeckList), most copies first
// so the main ink leads. Dual-ink cards count for both. A Lorcana deck has at
// most two inks, so a third (a stray line in the paste) is dropped rather
// than shown on stream.
export function deckInks(entries) {
  const copies = new Map()
  for (const { card, count } of entries) {
    for (const ink of resolveColors(card.colors?.length ? card.colors : [card.color])) {
      copies.set(ink, (copies.get(ink) ?? 0) + count)
    }
  }
  return [...copies].sort((a, b) => b[1] - a[1]).map(([ink]) => ink).slice(0, 2)
}

export function themeTextColor(fillHex) {
  const channel = h => {
    const c = parseInt(h, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = [1, 3, 5].map(i => channel(fillHex.slice(i, i + 2)))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.4 ? '#17171a' : '#f2f1ee'
}

// `banner` fills the top banner only, `fill` everything else; a blank
// `theme_banner` means the banner matches the fill.
function themeOf(row) {
  const banner = row.theme_banner || row.theme_fill
  return { fill: row.theme_fill, banner, accent: row.theme_accent, text: themeTextColor(row.theme_fill), bannerText: themeTextColor(banner) }
}

// A row (from get_stream_table / the owner's select / a broadcast payload)
// → what the pages render.
export function rowToState(row) {
  return {
    mode: row.mode,
    theme: themeOf(row),
    eventName: row.event_name,
    eventLogoUrl: row.event_logo_url,
    sponsorLogoUrl: row.sponsor_logo_url,
    sponsor2LogoUrl: row.sponsor2_logo_url,
    round: row.round,
    note: row.note,
    // 0 = no deck over the gameplay cam, else the side (1 or 2) being shown.
    deckShown: row.deck_shown,
    // The archive card for the pair (buildPlayerCard), or null; and whether
    // the live view is showing it over the cam.
    playerCard: row.player_card,
    cardShown: row.card_shown,
    // Break-screen content sent from Tournament Lookup (buildStandingsSnapshot /
    // buildBracketSnapshot), and which of them the break screen shows: '' is
    // the pairing, else 'standings' or 'bracket'.
    standings: row.standings,
    standingsShown: row.standings_shown,
    bracket: row.bracket,
    // The linked event's active-round results (buildResultsSnapshot), for
    // the caster notes.
    results: row.results,
    breakPanel: row.break_panel,
    // The tournament's metagame as typed in the panel (metaSlices() turns it
    // into the chart), the field size the "Other" fold reads, and whether the
    // live view is showing the pie over the cam.
    metaText: row.meta_text,
    metaPlayers: row.meta_players,
    metaShown: row.meta_shown,
    // Ink pair vs ink pair win rates at the linked event (buildMatchupsSnapshot),
    // and whether the live view is showing them over the cam.
    matchups: row.matchups,
    matchupsShown: row.matchups_shown,
    // Lore as a climbing START→WIN track beside each column instead of the
    // big number at the bottom of it.
    loreTrack: row.lore_track,
    // 'off' / 'fade' / 'stay': whether each side's featured card shows, and
    // whether it fades out after FEATURED_SECONDS.
    featuredCards: row.featured_cards,
    // No player cam cutouts: the side columns' content starts at the top.
    hideCams: row.hide_cams,
    // Wall-time target while running (ms since epoch), null while paused.
    timerEndsAt: row.timer_ends_at ? Date.parse(row.timer_ends_at) : null,
    timerRemainingMs: row.timer_remaining_ms,
    rphEventId: row.rph_event_id,
    players: [1, 2].map(n => ({
      name: row[`p${n}_name`],
      record: row[`p${n}_record`],
      inks: row[`p${n}_inks`],
      lore: row[`p${n}_lore`],
      gameWins: row[`p${n}_game_wins`],
      decklist: row[`p${n}_decklist`],
      // The featured card's name as written in the decklist ('' for none) and
      // when it was picked (ms since epoch, null when never).
      featured: row[`p${n}_featured`],
      featuredAt: row[`p${n}_featured_at`] ? Date.parse(row[`p${n}_featured_at`]) : null,
    })),
  }
}

// The side (0 or 1) that has taken the match, or null while it's still on.
// Derived from game wins alone, so resetting them for the next match clears it.
export function winnerIndex(players) {
  const i = players.findIndex(p => p.gameWins >= MAX_GAME_WINS)
  return i === -1 ? null : i
}

// What the break screen is showing. The table holds the pair that just
// played until the next pairing is published on RPH and sent over, so the
// headline comes from the score: a decided match reads as the result, a fresh
// pairing as the next match, anything else as a match paused between games.
export function breakHeadline(players) {
  const winner = winnerIndex(players)
  const score = `${players[0].gameWins}-${players[1].gameWins}`
  if (winner !== null) return { label: 'Final', score, winner }
  if (players.every(p => p.gameWins === 0)) return { label: 'Next match', score: null, winner: null }
  return { label: 'Match in progress', score, winner: null }
}

export function timerRemainingMs(state, now = Date.now()) {
  if (state.timerEndsAt === null) return state.timerRemainingMs
  return Math.max(0, state.timerEndsAt - now)
}

// Timer actions return the two timer columns to write.
export function startTimer(state, now = Date.now()) {
  if (state.timerEndsAt !== null) return null
  return timerPatch({ timerEndsAt: now + state.timerRemainingMs, timerRemainingMs: state.timerRemainingMs })
}

export function pauseTimer(state, now = Date.now()) {
  if (state.timerEndsAt === null) return null
  return timerPatch({ timerEndsAt: null, timerRemainingMs: timerRemainingMs(state, now) })
}

export function resetTimer(minutes) {
  return timerPatch({ timerEndsAt: null, timerRemainingMs: Math.max(0, minutes) * 60 * 1000 })
}

export function timerPatch({ timerEndsAt, timerRemainingMs }) {
  return {
    timer_ends_at: timerEndsAt === null ? null : new Date(timerEndsAt).toISOString(),
    timer_remaining_ms: timerRemainingMs,
  }
}

// m:ss under an hour, h:mm:ss at or over it — matches the clocks on tournament streams.
export function formatClock(ms) {
  const total = Math.ceil(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`
}

// RPH's round clock as the event exposes it: `timer_end_datetime` with
// `timer_is_running`, and when paused, `timer_paused_at_datetime` (end minus
// paused-at is what's left). Returns the overlay's timer fields, or null when
// the event has no clock set.
export function timerFromRph({ timerEndDatetime, timerIsRunning, timerPausedAtDatetime }) {
  if (!timerEndDatetime) return null
  const endsAt = Date.parse(timerEndDatetime)
  if (timerIsRunning) return { timerEndsAt: endsAt, timerRemainingMs: 0 }
  if (!timerPausedAtDatetime) return null
  return { timerEndsAt: null, timerRemainingMs: Math.max(0, endsAt - Date.parse(timerPausedAtDatetime)) }
}

// One poll of a linked RPH clock → the timer columns, or null for no change.
export function rphClockPatch(structure) {
  const timer = timerFromRph(structure)
  return timer ? timerPatch(timer) : null
}

// One poll of a linked event's round → the round column, or null before the
// event has started a round. Written every poll, as the clock is, so a table
// whose players were typed by hand (never sent from the picker) still
// captions the round.
export function rphRoundPatch(structure) {
  return structure.activeRoundId ? { round: activeRoundLabel(structure) } : null
}

// The round as the overlay captions it: the players left in top cut ("Top 16",
// "Finals"), else "Round N". RPH's phase names ("Phase 2") say nothing.
export function roundLabel(structure) {
  return structure.isElimination ? topCutLabel(structure.currentRoundPlayers) : `Round ${structure.currentRoundNumber}`
}

// The active round (the latest that has started, standings or not) as the
// overlay captions it — what a pairing picked from it is sent with.
export function activeRoundLabel(structure) {
  return structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION' ? topCutLabel(structure.activeRoundPlayers) : `Round ${structure.activeRoundNumber}`
}

// The active round's pairings as the panel's picker lists them, from the
// round's matches and the latest standings: table order, both players with
// their id, name and current record. Byes are left out — a bye is no
// feature match.
export function currentRoundPairings(matches, standings) {
  const recordOf = id => standings.find(e => String(e.player.id) === String(id))?.record ?? ''
  const side = p => ({ id: p.player.id, name: p.user_event_status?.best_identifier ?? p.player.best_identifier ?? '', record: recordOf(p.player.id), inks: inksOfRelationship(p) ?? [] })
  return matches
    .filter(m => !m.match_is_bye && (m.player_match_relationships ?? []).length === 2)
    .sort((a, b) => (a.table_number ?? 0) - (b.table_number ?? 0))
    .map(m => {
      const [p1, p2] = [...m.player_match_relationships].sort((a, b) => a.player_order - b.player_order)
      return { id: m.id, table: m.table_number ?? null, players: [side(p1), side(p2)] }
    })
}

// A feature match picked in the panel: names, records, the round
// clock and the event link come from RPH; lore, game wins and decklists
// start fresh (the old pair's lists would be wrong) and no deck is shown;
// inks are the players' submitted decks' inks where the event shows them
// (deck_descriptor_label), else cleared. Decklists are each player's
// published Play Hub deck (deckText()), '' where none is published.
export function featureMatchPatch({ eventName, round, players, timer, rphEventId, playerCard = null, decklists = ['', ''] }) {
  return {
    ...(timer ? timerPatch(timer) : {}),
    rph_event_id: rphEventId,
    player_card: playerCard,
    card_shown: false,
    event_name: eventName,
    round,
    p1_name: players[0].name, p1_record: players[0].record, p1_inks: players[0].inks ?? [], p1_lore: 0, p1_game_wins: 0, p1_decklist: decklists[0], p1_featured: '', p1_featured_at: null,
    p2_name: players[1].name, p2_record: players[1].record, p2_inks: players[1].inks ?? [], p2_lore: 0, p2_game_wins: 0, p2_decklist: decklists[1], p2_featured: '', p2_featured_at: null,
    deck_shown: 0,
  }
}

// A picked player's list from the room the operator uploaded (carde.io's
// decklists PDF, `roomFromPdf()`): the one deck under that player's name, and
// only at the event the PDF names (a long name is cut short with "…" there),
// so an earlier event's upload never lands on stream. Else ''.
export function uploadedDecklist(room, eventName, playerName) {
  if (!room?.event || !(eventName ?? '').startsWith(room.event.replace(/…$/, ''))) return ''
  const decks = room.decks.filter(d => d.player === pdfName(playerName))
  return decks.length === 1 ? decks[0].list : ''
}

// A Play Hub deck's cards (deckSummary().cards) as the "4 Name" lines a
// pasted decklist uses, so it lands in pN_decklist like one.
export function deckText(cards) {
  return cards.map(c => `${c.count} ${c.name}`).join('\n')
}

// The slot over the gameplay cam holds one thing at a time: a patch that
// shows one spreads this first.
export const SLOT_OFF = { deck_shown: 0, card_shown: false, meta_shown: false, matchups_shown: false, standings_shown: false }

const SIDE_FIELDS = ['name', 'record', 'inks', 'lore', 'game_wins', 'decklist', 'featured', 'featured_at']

// "Clear table" between matches: both players, their decklists and featured
// cards, the player card, the break-screen snapshots and anything shown over the cam. The
// event name, logos, theme, timer, linked RPH event, round and note stay —
// they're the operator's setup for the event, not the pairing's.
export function clearTablePatch() {
  const patch = { mode: 'live', ...SLOT_OFF, player_card: null, standings: null, bracket: null, matchups: null, break_panel: '' }
  for (const n of [1, 2]) {
    Object.assign(patch, { [`p${n}_name`]: '', [`p${n}_record`]: '', [`p${n}_inks`]: [], [`p${n}_lore`]: 0, [`p${n}_game_wins`]: 0, [`p${n}_decklist`]: '', [`p${n}_featured`]: '', [`p${n}_featured_at`]: null })
  }
  return patch
}

// The player card is per side too: its halves and the head-to-head record
// mirror with the players.
function swapPlayerCard(card) {
  if (!card) return card
  return {
    players: [card.players[1], card.players[0]],
    headToHead: {
      wins: [card.headToHead.wins[1], card.headToHead.wins[0]],
      draws: card.headToHead.draws,
      matches: card.headToHead.matches.map(m => ({ ...m, winner: m.winner === null ? null : 1 - m.winner })),
    },
  }
}

// The caster notes page for one Play Hub match without a stream table
// (StreamOverlayNotesPage reads these params): both player match
// relationships, recordOf(playerId) for each side's current record, and the
// event name. Inks are the deck each player submitted for this match.
// `deckIds`, where the caller knows them (the Worlds Hub), are each side's Play
// Hub deck id (`d1`, `d2`), which the page shows as card images.
export function casterNotesPath(p1, p2, recordOf, eventName, eventId, deckIds = []) {
  const side = (rel, n) => ({
    [`p${n}`]: rel.player.id,
    [`n${n}`]: rel.user_event_status.best_identifier,
    [`r${n}`]: recordOf(rel.player.id),
    [`i${n}`]: (inksOfRelationship(rel) ?? []).join(','),
  })
  const decks = Object.fromEntries(deckIds.flatMap((id, i) => (id ? [[`d${i + 1}`, id]] : [])))
  return `/stream-overlay/notes?${new URLSearchParams({ ...side(p1, 1), ...side(p2, 2), event: eventName ?? '', eid: eventId, ...decks })}`
}

// One player's rounds in a Play Hub event, from fetchAllRoundMatches():
// round number, opponent and their deck's inks, result and score.
export function playerRounds(matches, playerId) {
  return matches.flatMap(m => {
    const me = m.player_match_relationships.find(r => String(r.player.id) === String(playerId))
    if (!me) return []
    const opp = m.player_match_relationships.find(r => r !== me)
    return [{ round: m.round_number, ...matchResultForPlayer(m, me.player.id), inks: (opp && inksOfRelationship(opp)) ?? [] }]
  })
}


// Mirrors which side each player sits on; a shown deck follows its player.
export function swapSidesPatch(row) {
  const patch = { deck_shown: [0, 2, 1][row.deck_shown], player_card: swapPlayerCard(row.player_card) }
  for (const f of SIDE_FIELDS) {
    patch[`p1_${f}`] = row[`p2_${f}`]
    patch[`p2_${f}`] = row[`p1_${f}`]
  }
  return patch
}


// Operator hotkeys on the control panel (and so a Stream Deck sending keys):
// left-hand keys for the left player, right-hand keys for the right player,
// B flips Live / Break, X takes both featured cards off. Letters only, so any
// key sender can produce them.
export const HOTKEYS = {
  q: { side: 1, field: 'lore', delta: 1 }, a: { side: 1, field: 'lore', delta: -1 },
  w: { side: 1, field: 'game_wins', delta: 1 }, s: { side: 1, field: 'game_wins', delta: -1 },
  i: { side: 2, field: 'lore', delta: 1 }, k: { side: 2, field: 'lore', delta: -1 },
  o: { side: 2, field: 'game_wins', delta: 1 }, l: { side: 2, field: 'game_wins', delta: -1 },
  b: { toggleMode: true },
  1: { toggleDeck: 1 }, 2: { toggleDeck: 2 },
  3: { toggleCard: true },
  4: { toggleMeta: true },
  5: { toggleMatchups: true },
  6: { toggleStandings: true },
  n: { nextGame: true },
  x: { clearFeatured: true },
}

// Takes both sides' featured cards off (the X hotkey).
export const CLEAR_FEATURED_PATCH = { p1_featured: '', p1_featured_at: null, p2_featured: '', p2_featured_at: null }

// The action for a keydown, or null: a plain key with no modifier, and never
// while the operator is typing in a field.
export function hotkeyAction(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return null
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return null
  return HOTKEYS[e.key.toLowerCase()] ?? null
}
