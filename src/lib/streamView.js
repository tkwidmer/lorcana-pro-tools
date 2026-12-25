// What only the OBS view derives from a stream table: the 1920×1080 frame's
// fixed measurements and the sizes, colors and rows its panels draw. Pure, so
// the layout rules are tested without a browser.

import { matchDeckList } from './decklistShared'
import { winRate } from './tournamentInks'
import { OVERLAY_HEIGHT, WINNING_LORE, DEFAULT_THEME, themeTextColor, featuredPhase } from './streamOverlay'
import { STANDINGS_ROWS } from './streamSnapshots'

export const SIDE_WIDTH = 320
// Square cutout: tall enough for a portrait player cam, and the operator
// positions the camera source behind it in OBS.
export const CAM_HEIGHT = SIDE_WIDTH
// The lore track's strip, against the inner edge of each side column.
export const TRACK_WIDTH = 72
// Rows on the track: the WIN label, then 20 down to 0 (START).
export const TRACK_ROW_H = OVERLAY_HEIGHT / (WINNING_LORE + 2)
// Panels over the gameplay cam sit this far inside the columns (and tracks).
const CAM_PANEL_INSET = 40

// The event's theme as CSS variables on the frame: every fill, border, lore
// number, pip and ribbon reads these, so one pair of colors restyles both the
// live overlay and the break screen.
export const themeVars = theme => ({ '--fill': theme.fill, '--accent': theme.accent, '--on-fill': theme.text })
export const FALLBACK_THEME = { ...DEFAULT_THEME, text: themeTextColor(DEFAULT_THEME.fill) }

// How far in from each side of the frame a panel over the gameplay cam starts.
export function camPanelEdge(loreTrack) {
  return SIDE_WIDTH + (loreTrack ? TRACK_WIDTH : 0) + CAM_PANEL_INSET
}

// ponytail: grid box estimated from the deck panel's layout (1200×870 less
// border, header and padding); re-measure if the panel's chrome changes.
export const DECK_GRID = { width: 1160, height: 770, gap: 8 }

// The deck grid's width for a panel starting at `edge`: the lore tracks take
// their width off both sides.
export function deckGridWidth(edge) {
  return DECK_GRID.width - 2 * (edge - SIDE_WIDTH - CAM_PANEL_INSET)
}

// A side's featured card while it's on stream: the card from that side's
// decklist and its phase (featuredPhase), or null. A card edited out of the
// list stops showing.
export function featuredCardOf(state, i, cardIndex, now) {
  const player = state.players[i]
  const phase = featuredPhase(state.featuredCards, player.featured, player.featuredAt, now)
  if (phase === 'hidden') return null
  const card = matchDeckList(player.decklist, cardIndex).find(e => e.name === player.featured)?.card
  return card ? { card, phase, key: `${player.featured}@${player.featuredAt}` } : null
}

// The metagame bars step down in type, row height and icon size as the list grows.
export function metaRowLayout(n) {
  return {
    size: n > 10 ? 'text-xl' : n > 6 ? 'text-2xl' : 'text-3xl',
    rowH: n > 10 ? 40 : n > 6 ? 52 : 64,
    barH: n > 10 ? 20 : 28,
    icon: n > 10 ? 26 : 32,
  }
}

// A matchup cell is green above 50% and red below, stronger the further from
// even (full strength 25 points out), and faded under MATCHUP_MIN_MATCHES.
export const MATCHUP_MIN_MATCHES = 5
export function matchupCellStyle(rec) {
  if (!rec) return {}
  const wr = winRate(rec)
  if (wr == null) return {}
  const n = rec.wins + rec.losses + rec.draws
  const strength = Math.min(Math.abs(wr - 50) / 25, 1) * 0.75
  return {
    backgroundColor: wr >= 50 ? `rgba(16, 185, 129, ${strength})` : `rgba(239, 68, 68, ${strength})`,
    opacity: n < MATCHUP_MIN_MATCHES ? 0.45 : 1,
  }
}

export function matchupCellText(rec) {
  const wr = rec && winRate(rec)
  return wr == null ? '–' : `${Math.round(wr)}%`
}

// The top STANDINGS_ROWS of a standings snapshot in two columns, the first
// taking the odd row; a short snapshot is one column.
export function standingsColumns(standings) {
  const rows = standings.rows.slice(0, STANDINGS_ROWS)
  const half = Math.ceil(rows.length / 2)
  return [rows.slice(0, half), rows.slice(half)].filter(c => c.length)
}

// Rounds of more than eight matches don't fit legibly, so a Top 32 opens at
// the Round of 16 and a Top 64 at the quarterfinals' grandparent. Boxes are
// sized so the biggest round shown fits the frame, the type with them.
export const BRACKET_MAX_MATCHES = 8
export function bracketLayout(bracket) {
  const rounds = bracket.rounds.filter(r => r.matches.length <= BRACKET_MAX_MATCHES)
  const maxMatches = Math.max(...rounds.map(r => r.matches.length), 1)
  const boxH = Math.min(96, Math.floor(600 / maxMatches) - 10)
  return { rounds, boxH, size: boxH >= 80 ? 'text-2xl' : boxH >= 56 ? 'text-xl' : 'text-base' }
}
