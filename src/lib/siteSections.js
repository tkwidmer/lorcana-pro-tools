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
        description: 'The InkbornForge browser extension. It captures live duels.ink games for the Game Scraper and exports any inkDecks page to JSON.',
      },
      {
        path: '/proxy',
        name: 'Proxy Generator',
        icon: 'printer',
        description: 'Search for any Lorcana card and print a black and white proxy sheet, 9 cards to a page.',
      },
      {
        path: '/cards',
        name: 'Card Search',
        icon: 'search',
        description: 'Search every Lorcana card with Scryfall-style syntax (inks, cost, text, keywords, format legality) and open any printing for its abilities, rulings, legality and every other printing.',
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
        description: 'Browse the Comprehensive Rules, Tournament Rules, and Play Correction Guidelines. Each new version shows what changed.',
      },
      {
        path: '/rules/trainer',
        name: 'Rules Trainer',
        icon: 'flashcards',
        description: 'Drill what each rules update changed: pick the current wording of a changed rule, see the difference word by word, and the ones you miss come back sooner.',
      },
      {
        path: '/winrate-matrix',
        name: 'Winrate Matrix',
        icon: 'grid',
        description: 'Head-to-head winrates between color pairs for every queue, with meta trends, deck popularity and first-player advantage by week or all-time.',
      },
      {
        path: '/meta-synthesis',
        name: 'Meta Synthesis',
        icon: 'chat',
        description: 'The current meta in plain language: the most-played and highest-winrate archetypes at your rank, for the latest week.',
      },
      {
        path: '/set-championships',
        name: 'Set Championships',
        icon: 'pin',
        description: 'Upcoming Set Championships on Play Hub worldwide, Local Qualifiers and regular ones, by country, region or distance from your postal code, with entry fee and open seats.',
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
        description: 'Paste a deck list to see its curve, consistency, lore pressure and draw odds, and whether it is legal in Core and Infinity.',
      },
      {
        path: '/deck-comparison',
        name: 'Deck Comparison',
        icon: 'columns',
        description: 'Paste your paper deck and your updated online list to see which cards to swap, so the list you register matches the one you tested.',
      },
      {
        path: '/coconut-deck-builder',
        name: 'Coconut Deck Builder',
        icon: 'palm',
        description: 'Build decks for the [Format Coconut] multiplayer format: pick a Coconut card, choose your inks, and build a singleton deck around it. The copy-count exceptions are enforced for you.',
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
        description: 'Connect your duels.ink account to import your match history: the result, deck colors, lore, turns and MMR change of every ranked game.',
      },
      {
        path: '/analytics',
        name: 'Analytics',
        icon: 'chart-bar',
        description: 'Import your games, a shared team export or raw .logs.gz gamelogs to see draw sequences, mulligan decisions, leaks, card win rates, wins above replacement, and matchup and metagame trends across a team.',
      },
      {
        path: '/review',
        name: 'Review Queue',
        icon: 'flag',
        description: 'Games you flagged mid-session with the InkbornForge extension or pasted as replay links, each with its duels.ink replay link, ready to go through with a coach.',
      },
      {
        path: '/coaching-log',
        name: 'Coaching Log',
        icon: 'notebook',
        description: 'Write up each coaching session: formatted notes, key takeaways, the games you went through and a checklist of action items that stays open until you tick it off. Share it read-only with your coach.',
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
        description: 'Every version of each deck you\'ve played, with its record and card changes, and whether version B is better than version A or the sample is still too small to tell.',
      },
      {
        path: '/matchup-playbook',
        name: 'Matchup Playbook',
        icon: 'clipboard',
        description: 'One sheet per matchup to read before a round: the field\'s win rate, your own with its range, the opposing archetypes\' key cards, your cards that win and lose the matchup with their mulligan records, and your own game plan.',
      },
      {
        path: '/puzzles',
        name: 'Play Puzzles',
        icon: 'crosshair',
        description: 'Find the clean kill: turns from your own imported games where a challenge that banishes and survives was open, the board as it stood, and what you played.',
      },
      {
        path: '/game-scraper',
        name: 'Game Scraper',
        icon: 'eye',
        description: 'Paste a duels.ink spectate URL to follow a live game: each player\'s lore, board and hand count, and the action log.',
      },
      {
        path: '/library',
        name: 'Scouting Library',
        icon: 'library',
        description: 'Saved games and a profile for each opponent, built from scouted games and imported gamelogs: inferred decklists, win rates, and every card they have been seen to play, ink or discard.',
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
        description: "Paste every decklist in the room, or upload carde.io's decklists export (PDF, JSON or CSV), and see the field by ink pair, ready for the Stream Overlay's metagame chart.",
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
        description: 'A lore counter for your phone. Tap left to go down and right to go up; every change is logged.',
      },
      {
        path: '/store-lookup',
        name: 'Store Lookup',
        icon: 'store',
        description: 'Paste one or more Ravensburger Play store IDs or store URLs to look up each store\'s address, contact info, seat count and store types.',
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
        description: 'Paste a decklist and browse it by type and cost, then pin up to 4 cards to show their full art beside the deck\'s stat charts. Made for Lorcana videos.',
      },
      {
        path: '/stream-overlay',
        name: 'Stream Overlay',
        icon: 'broadcast',
        description: 'Run a tournament gameplay overlay for OBS as one browser source with transparent camera areas: player names, deck inks, records, game wins, lore, round and timer, and event and sponsor logos.',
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
