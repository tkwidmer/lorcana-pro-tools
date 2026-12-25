import { getPost } from './blog'
import { BLOG_DESCRIPTION } from './blogMeta'

// Per-route document titles for the browser tab and SEO. Note: this only
// updates the title client-side after navigation — crawlers that don't run JS
// still see the static index.html title. Keep the wording in sync with the
// tool names on HomePage.

const SITE = 'InkbornForge'
const HOME_TITLE = `${SITE} — Competitive tools for Disney Lorcana`

// Exact-path titles (the page name shown before "· InkbornForge").
const TITLES = {
  '/login': 'Sign in',
  '/sitemap': 'Sitemap',
  '/proxy': 'Proxy Generator',
  '/cards': 'Card Search',
  '/extension': 'Chrome Extension',
  '/coconut-deck-builder': 'Coconut Deck Builder',
  '/limited-guide': 'Limited Guide',
  '/rules': 'Rules',
  '/rules/trainer': 'Rules Trainer',
  '/blog': 'Blog',
  '/deck-insights': 'Deck Insights',
  '/game-scraper': 'Game Scraper',
  '/library': 'Scouting Library',
  '/deck-comparison': 'Deck Comparison',
  '/decklist-inspector': 'Decklist Inspector',
  '/stream-overlay': 'Stream Overlay',
  '/settings': 'Settings',
  '/match-history': 'Match History',
  '/worlds': 'Worlds 2026 Hub',
  '/gamelog': 'Gamelog Viewer',
  '/analytics': 'Analytics',
  '/winrate-matrix': 'Winrate Matrix',
  '/meta-synthesis': 'Meta Synthesis',
  '/stock-decks': 'Stock Deck Lists',
  '/forge-decks': 'The Forge Decklists',
  '/practice-plan': 'Practice Plan',
  '/deck-doctor': 'Deck Doctor',
  '/deck-lab': 'Deck Iteration Lab',
  '/puzzles': 'Play Puzzles',
  '/review': 'Review Queue',
  '/coaching-log': 'Coaching Log',
  '/tournament-lookup': 'Tournament Lookup',
  '/results': 'Tournament Results',
  '/store-lookup': 'Store Lookup',
  '/set-championships': 'Set Championships',
  '/lore-tracker': 'Lore Tracker',
  '/admin': 'Admin',
}

// Dynamic routes matched by prefix.
const PREFIXES = [
  ['/players/', 'Player Profile'],
  ['/review/', 'Review Queue'],
  ['/coaching-log/', 'Coaching Log'],
  ['/cards/', 'Card Search'],
  ['/scouting/game/', 'Scouted Game'],
  ['/rules/', 'Rules'],
  ['/results/', 'Tournament Results'],
]

// A blog post's route resolves to that post, or undefined for any other path.
function blogPost(pathname) {
  return pathname.startsWith('/blog/') ? getPost(pathname.slice('/blog/'.length)) : undefined
}

export function routeTitle(pathname) {
  if (pathname === '/') return HOME_TITLE

  const post = blogPost(pathname)
  if (post) return `${post.title} · ${SITE}`

  let page = TITLES[pathname]
  if (!page) {
    const prefix = PREFIXES.find(([p]) => pathname.startsWith(p))
    if (prefix) page = prefix[1]
  }

  return page ? `${page} · ${SITE}` : SITE
}

const HOME_DESCRIPTION =
  'A free suite of tools for competitive Disney Lorcana players: deck insights and draw odds, gamelog analysis, tournament cut and lookup tools, opponent scouting, and more.'

// Descriptions for the public (non-supporter-gated) routes worth indexing.
// Other routes fall back to HOME_DESCRIPTION.
const DESCRIPTIONS = {
  '/sitemap': 'Every page on InkbornForge, in one place.',
  '/extension': 'The InkbornForge Chrome extension: capture live duels.ink games and export inkDecks pages to JSON.',
  '/proxy': 'Search Disney Lorcana cards and build printable black & white proxy sheets, 9 cards per page.',
  '/cards': 'Search every Disney Lorcana card with Scryfall-style syntax, and browse each card\'s printings, rulings and format legality.',
  '/coconut-deck-builder': 'Build a singleton [Format Coconut] deck around one of the 18 beta Coconut cards, with ink and copy-count rules enforced automatically.',
  '/limited-guide': 'A Disney Lorcana limited format reference covering the BREAD framework, mana curves, and uninkable card counts.',
  '/blog': BLOG_DESCRIPTION,
  '/rules/trainer': 'Practise what each Disney Lorcana rules update changed with quiz cards built from the changed rules.',
  '/rules': 'Browse the official Disney Lorcana comprehensive rules and recent rules changes.',
  '/deck-comparison': 'Paste two Disney Lorcana decklists to see the cards that differ.',
  '/winrate-matrix': 'A color-pair matchup matrix showing head-to-head Disney Lorcana win rates and first-player advantage.',
  '/meta-synthesis': 'A plain-language summary of the current Disney Lorcana meta: the most-played and highest-winrate archetypes at your rank.',
  '/stock-decks': 'Stock Disney Lorcana deck lists for every archetype in the current meta, grouped by ink pair and organized by set.',
  '/forge-decks': "InkbornForge's recommended Disney Lorcana deck lists for each format, organized by set.",
  '/results': 'Final standings, top-cut brackets and cross-event player records from Disney Lorcana Challenges, qualifiers and other major events.',
  '/lore-tracker': 'A mobile-friendly lore counter for tracking Disney Lorcana games in person, with tap controls and an audit log.',
}

export function routeDescription(pathname) {
  if (pathname === '/') return HOME_DESCRIPTION

  const post = blogPost(pathname)
  if (post) return post.description
  return DESCRIPTIONS[pathname] || HOME_DESCRIPTION
}
