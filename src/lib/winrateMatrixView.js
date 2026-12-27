// How Winrate Matrix words and colours its numbers.

// The archetype matrix shows archetypes with at least this % of the meta, and
// blanks pairings with fewer games than this: a handful of games is noise.
export const ARCHETYPE_MATRIX_MIN_META_SHARE = 1
export const ARCHETYPE_CELL_MIN_GAMES = 30

// Text colour for a win rate (0-100) in the list and drift tables.
export function winRateTone(winRate) {
  return winRate >= 51 ? 'text-emerald-600' : winRate <= 49 ? 'text-red-500' : 'text-gray-600'
}

// Text colour for a change in win rate, by sign.
export function deltaTone(delta) {
  return delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-red-500' : 'text-gray-500'
}

// "+1.2%", "-0.4 pts of meta": one decimal, with a plus on a gain.
export function formatDelta(n, suffix) {
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}${suffix}`
}

// A week's label without its year: "Sep 13 - 19, 2026" → "Sep 13 - 19".
export function shortWeekLabel(label) {
  return label.replace(/, \d{4}$/, '')
}

// The matrix's turn-order choices: every game, or only those the row deck
// played first or second in.
export const TURN_ORDERS = [
  { id: 'all', label: 'Overall' },
  { id: 'play', label: 'On the play' },
  { id: 'draw', label: 'On the draw' },
]

// The line under the Win Rates heading, for the chosen layout ('matrix' |
// 'list'), grouping ('archetypes' | 'colors') and, on the matrix, turn order
// ('all' | 'play' | 'draw'). `unit` is matchupUnit().
export function winRatesDescription(layout, groupBy, unit, turn = 'all') {
  const archetypes = groupBy === 'archetypes'
  if (layout === 'matrix' && turn !== 'all') {
    const side = turn === 'play' ? 'on the play' : 'on the draw'
    const bo3 = unit === 'matches' ? ` A match counts as ${side} for the player who ${turn === 'play' ? 'started' : 'did not start'} game 1.` : ''
    return `Win rate of each ${archetypes ? `archetype with at least ${ARCHETYPE_MATRIX_MIN_META_SHARE}% of the meta` : 'ink pair'} (row) against every other (column) in the ${unit} it was ${side}, in the selected period.${bo3}${archetypes ? ` Pairings under ${ARCHETYPE_CELL_MIN_GAMES} such ${unit} are left blank.` : ''}`
  }
  if (layout === 'matrix') {
    return `Win rate of each ${archetypes ? `archetype with at least ${ARCHETYPE_MATRIX_MIN_META_SHARE}% of the meta` : 'ink pair'} (row) against every other (column) in the selected period. Mirror cells show the win rate of the player going first.${archetypes ? ` Pairings under ${ARCHETYPE_CELL_MIN_GAMES} ${unit} are left blank.` : ''}`
  }
  return `Every ${archetypes ? 'archetype' : 'ink pair'} in the selected period, with its win rate, its win rate on the play and on the draw, % of the meta and games, most played first.${archetypes ? ' Play and draw rates count its games against other named archetypes only. Click an archetype to see its win rate against each other archetype.' : ''}`
}
