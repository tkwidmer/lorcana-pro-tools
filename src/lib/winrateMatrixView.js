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

// The line under the Win Rates heading, for the chosen layout ('matrix' |
// 'list') and grouping ('archetypes' | 'colors'). `unit` is matchupUnit().
export function winRatesDescription(layout, groupBy, unit) {
  const archetypes = groupBy === 'archetypes'
  if (layout === 'matrix') {
    return `Win rate of each ${archetypes ? `archetype with at least ${ARCHETYPE_MATRIX_MIN_META_SHARE}% of the meta` : 'ink pair'} (row) against every other (column) in the selected period. Mirror cells show the win rate of the player going first.${archetypes ? ` Pairings under ${ARCHETYPE_CELL_MIN_GAMES} ${unit} are left blank.` : ''}`
  }
  return `Every ${archetypes ? 'archetype' : 'ink pair'} in the selected period, with its win rate, % of the meta and games, most played first.${archetypes ? ' Click an archetype to see its win rate against each other archetype.' : ''}`
}
