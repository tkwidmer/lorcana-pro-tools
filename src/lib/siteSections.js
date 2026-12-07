// Shared tool catalog — the single source of truth for HomePage's tool grid,
// SitemapPage's link list, and Nav's section menus + tool search, so they
// never drift out of sync. `navLabel` is the section's short name in the nav
// bar; `icon` names a glyph in components/ToolIcon.jsx.

export const SECTIONS = [
  {
    title: 'Resources',
    navLabel: 'Resources',
    tools: [
      {
        path: '/extension',
        name: 'Chrome Extension',
        icon: 'puzzle',
        description: 'The InkbornForge browser extension: captures live duels.ink games for the Game Scraper, and exports any inkDecks page to JSON in one click.',
      },
      {
        path: '/proxy',
        name: 'Proxy Generator',
        icon: 'printer',
        description: 'Search for any Lorcana card and generate a printable B&W proxy sheet. 9 cards per page, grayscale printer friendly.',
      },
      {
        path: '/cards',
        name: 'Card Search',
        icon: 'search',
        description: 'Search every Lorcana card with Scryfall-style syntax — inks, cost, text, keywords, format legality — and open any printing for its abilities, rulings, legality and every other printing.',
      },
      {
        path: '/limited-guide',
        name: 'Limited Guide',
        icon: 'book',
        description: 'Quick reference for sealed and draft: the BREAD framework, ideal mana curves, and uninkable targets for each format.',
      },
      {
        path: '/rules',
        name: 'Rules',
        icon: 'scroll',
        description: 'Browse the Comprehensive Rules, Tournament Rules, and Play Correction Guidelines. Version updates highlight exactly what changed.',
      },
      {
        path: '/winrate-matrix',
        name: 'Winrate Matrix',
        icon: 'grid',
        description: 'View head-to-head matchup winrates between color pairs for all queues. See meta trends, deck popularity, and first-player advantage by week or all-time.',
      },
      {
        path: '/meta-synthesis',
        name: 'Meta Synthesis',
        icon: 'sparkle',
        description: 'A plain-language read on what\'s happening in the meta right now — most-played and highest-winrate archetypes, centered on your own rank and defaulting to the latest week.',
      },
    ],
  },
  {
    title: 'Deckbuilding',
    navLabel: 'Deckbuilding',
    tools: [
      {
        path: '/deck-insights',
        name: 'Deck Insights',
        icon: 'chart-pie',
        description: 'Paste a deck list to analyse your curve, consistency, lore pressure, draw odds, and check format legality for Core and Infinity formats.',
      },
      {
        path: '/deck-comparison',
        name: 'Deck Comparison',
        icon: 'columns',
        description: 'Paste your paper deck and your updated online list to see exactly which cards to swap — no more mis-registrations when transitioning between testing and paper.',
      },
      {
        path: '/coconut-deck-builder',
        name: 'Coconut Deck Builder',
        icon: 'palm',
        description: 'Build decks for the [Format Coconut] multiplayer format — pick a Coconut card, lock in your inks, and build a singleton deck around it with the copy-count exceptions enforced automatically.',
      },
      {
        path: '/stock-decks',
        name: 'Stock Deck Lists',
        icon: 'cards',
        description: 'A starting list for every archetype in the meta, grouped by ink pair and organized by set. Copy any list straight into duels.ink.',
      },
      {
        path: '/forge-decks',
        name: 'The Forge Decklists',
        icon: 'flame',
        description: 'Our recommended deck lists for each format, organized by set. Copy any list straight into duels.ink.',
      },
    ],
  },
  {
    title: 'Coaching Tools',
    navLabel: 'Coaching',
    tools: [
      {
        path: '/match-history',
        name: 'Match History',
        icon: 'history',
        description: 'Connect your duels.ink account to import your complete match history — results, deck colors, lore scores, turns, and MMR changes for every ranked game.',
      },
      {
        path: '/analytics',
        name: 'Analytics',
        icon: 'chart-bar',
        description: 'Import your games (or shared team exports, or raw .logs.gz gamelogs) for full draw sequences, mulligan decisions, leak detection, card win rates, wins-above-replacement, and team-wide matchup/metagame trends.',
      },
      {
        path: '/review',
        name: 'Review Queue',
        icon: 'flag',
        description: 'Games you flagged mid-session with the InkbornForge extension, each with its duels.ink replay link, ready to go through with a coach.',
      },
      {
        path: '/practice-plan',
        name: 'Practice Plan',
        icon: 'target',
        description: 'Pre-event prep: pick your deck and the expected meta, then see which matchups to focus on based on your personal win rates vs the public matrix.',
      },
      {
        path: '/deck-doctor',
        name: 'Deck Doctor',
        icon: 'stethoscope',
        description: 'Your list beside the field\'s average build for your archetype, the cards that lift or sink its win rate, your own card performance, and where your matchups lag the field.',
      },
      {
        path: '/deck-lab',
        name: 'Deck Iteration Lab',
        icon: 'flask',
        description: 'Every version of each deck you\'ve played, with its record and card changes, and an honest answer to whether version B is actually better than version A or the sample is still too small to tell.',
      },
      {
        path: '/game-scraper',
        name: 'Game Scraper',
        icon: 'eye',
        description: 'Paste a duels.ink spectate URL to view live game state: player lore, board, hand counts, and action log with auto-refresh.',
      },
      {
        path: '/library',
        name: 'Scouting Library',
        icon: 'library',
        description: 'Review saved games, stats dashboards, and unified opponent profiles combining scouted games and imported gamelogs — inferred decklists, win rates, and every card we\'ve seen them play, ink, or discard.',
      },
    ],
  },
  {
    title: 'Tournament Tools',
    navLabel: 'Tournaments',
    tools: [
      {
        path: '/worlds',
        name: 'Worlds 2026 Hub',
        icon: 'globe',
        description: 'The Disney Lorcana World Championship live: standings, every player\'s Core, Infinity and Super Sealed decklist, the meta by format, matchups, Top 8 conversion and the most-played cards.',
      },
      {
        path: '/dlc',
        name: 'DLC Hub',
        icon: 'trophy',
        description: 'Every major event at the current Disney Lorcana Challenge live: standings with the top cut, pairings, the bracket, and the meta, matchups and conversion by ink pair.',
      },
      {
        path: '/results',
        name: 'Tournament Results',
        icon: 'podium',
        description: 'Browse final standings, top-cut brackets and every player\'s record across imported Disney Lorcana Challenges, qualifiers and other major events.',
      },
      {
        path: '/results/ratings',
        name: 'Player Ratings',
        icon: 'trend',
        description: 'The top 100 players in the Tournament History archive by Glicko rating, with each one\'s record, rating deviation and change since their last event.',
      },
      {
        path: '/teams',
        name: 'Team Tracker',
        icon: 'users',
        description: "Every team's current roster, how it finished at the majors in the Tournament History archive, and the live events its players are in now.",
      },
      {
        path: '/field-breakdown',
        name: 'Field Breakdown',
        icon: 'pie',
        description: "Paste every decklist in the room, or upload carde.io's decklists export (JSON or CSV), and see the field by ink pair, ready for the Stream Overlay's metagame chart.",
      },
      {
        path: '/tournament-lookup',
        name: 'Tournament Lookup',
        icon: 'trophy',
        description: 'Paste a tournament event URL to load live standings, find yourself by name, and check your rank, tiebreakers, and ID eligibility mid-event.',
      },
      {
        path: '/lore-tracker',
        name: 'Lore Tracker',
        icon: 'gem',
        description: 'Mobile-optimized lore counter for in-game tracking. Tap left to decrease, tap right to increase. Includes full audit log of all changes.',
      },
      {
        path: '/store-lookup',
        name: 'Store Lookup',
        icon: 'store',
        description: 'Paste one or more Ravensburger Play store IDs or store URLs to look up store details — address, contact info, seat count, and store types.',
      },
    ],
  },
  {
    title: 'Content Creators',
    navLabel: 'Creators',
    tools: [
      {
        path: '/decklist-inspector',
        name: 'Decklist Inspector',
        icon: 'video',
        description: 'Paste a decklist and browse it by type and cost, then pin up to 4 cards to show their full art alongside deck stat charts — built for making Lorcana videos.',
      },
      {
        path: '/stream-overlay',
        name: 'Stream Overlay',
        icon: 'broadcast',
        description: 'Run a tournament gameplay overlay for OBS — player names, deck inks, records, game wins, lore, round and timer, event and sponsor logos — as one browser source with transparent camera areas.',
      },
    ],
  },
]

// The section and tool a pathname belongs to, or null for pages outside the
// catalog (settings, blog, admin…). Sub-routes match their tool's path
// prefix, so `/rules/:doc` belongs to Rules.
export function findTool(pathname) {
  let found = null // the longest matching path: /results/ratings over /results
  for (const section of SECTIONS) {
    for (const tool of section.tools) {
      const matches = tool.path && (pathname === tool.path || pathname.startsWith(tool.path + '/'))
      if (matches && (!found || tool.path.length > found.tool.path.length)) found = { section, tool }
    }
  }
  return found
}
