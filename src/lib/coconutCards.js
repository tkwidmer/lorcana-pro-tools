// Beta [Format Coconut] cards — a themed alternate-ability variant of an
// existing Disney Lorcana card that a Coconut deck is built around.
//
// Each Coconut card is NOT a distinct printed card in LorcanaJSON — it reuses
// the real card's art and stats (`baseFullName` matches that card's
// `fullName` field exactly) but replaces its printed ability with the text
// below for on-screen display. `extraCopy`, when present, is an additional
// deck-building exception beyond the standard "4 copies of your Coconut
// card" rule (see Nick Wilde — Wily Fox / Pawpsicle).
//
// `inks` is the base card's own ink(s): one for most, two for the duo cards
// the newer wave is built on. A deck must lock every one of them.
//
// `duelsId` is duels.ink's own id for the card, which its decklist format
// declares with a `Coconut: <id>` header. Numbering follows the order the
// cards appear on the official print sheet. The duo cards have no `duelsId`
// because duels.ink doesn't carry them yet — its catalog stops at
// coconut-018 — so a duo deck exports without that header.

export const COCONUT_CARDS = [
  {
    id: 'ariel-spectacular-singer',
    name: 'Ariel',
    version: 'Spectacular Singer',
    baseFullName: 'Ariel - Spectacular Singer',
    inks: ['amber'],
    duelsId: 'coconut-002',
    ability: 'Whenever a Princess character of yours sings a song, gain lore equal to her ◇.',
  },
  {
    id: 'pocahontas-peacekeeper',
    name: 'Pocahontas',
    version: 'Peacekeeper',
    baseFullName: 'Pocahontas - Peacekeeper',
    inks: ['amber'],
    duelsId: 'coconut-017',
    ability: "At the end of your turn, if none of your characters challenged this turn and 1 or more quested this turn, chosen opposing character gains Adventurous until the start of your next turn and you gain 1 ◇. (They can't challenge and must quest each turn if able.)",
  },
  {
    id: 'stitch-rock-star',
    name: 'Stitch',
    version: 'Rock Star',
    baseFullName: 'Stitch - Rock Star',
    inks: ['amber'],
    duelsId: 'coconut-004',
    ability: 'Once during your turn, you may play a character with cost 2 or less for free. If that character was named Lilo or Stitch, chosen character gets +1 ◇ this turn.',
  },
  {
    id: 'dumbo-ninth-wonder-of-the-universe',
    name: 'Dumbo',
    version: 'Ninth Wonder of the Universe',
    baseFullName: 'Dumbo - Ninth Wonder of the Universe',
    inks: ['amethyst'],
    duelsId: 'coconut-018',
    ability: "You may use abilities that require exerting your characters the turn they're played.",
  },
  {
    id: 'snow-white-merry-as-the-morning',
    name: 'Snow White',
    version: 'Merry as the Morning',
    baseFullName: 'Snow White - Merry as the Morning',
    inks: ['amethyst'],
    duelsId: 'coconut-009',
    ability: 'Once per game during your turn, you may reveal your hand. If you have a Snow White and 7 or more Seven Dwarfs character cards with different names among the cards in your hand, in your discard, and in play, this Coconut gains "Your characters get +2 ◇."',
  },
  {
    id: 'winnie-the-pooh-hunny-wizard',
    name: 'Winnie the Pooh',
    version: 'Hunny Wizard',
    baseFullName: 'Winnie the Pooh - Hunny Wizard',
    inks: ['amethyst'],
    duelsId: 'coconut-003',
    ability: 'Whenever you play a character without an ability, you may pay 1 ink to draw a card.',
  },
  {
    id: 'donald-duck-fred-honeywell',
    name: 'Donald Duck',
    version: 'Fred Honeywell',
    baseFullName: 'Donald Duck - Fred Honeywell',
    inks: ['emerald'],
    duelsId: 'coconut-010',
    ability: 'You pay 1 ink less to use Boost abilities and to play characters or locations with Boost.',
  },
  {
    id: 'robin-hood-sneaky-sleuth',
    name: 'Robin Hood',
    version: 'Sneaky Sleuth',
    baseFullName: 'Robin Hood - Sneaky Sleuth',
    inks: ['emerald'],
    duelsId: 'coconut-014',
    ability: "At the start of your first turn, you may play an item card named Robin's Bow from your collection for free. Whenever you play a character named Robin Hood, deal 1 damage to chosen opposing character or location.",
  },
  {
    id: 'ursula-deceiver-of-all',
    name: 'Ursula',
    version: 'Deceiver of All',
    baseFullName: 'Ursula - Deceiver of All',
    inks: ['emerald'],
    duelsId: 'coconut-005',
    ability: 'Your characters count as having +1 cost for singing songs. Your characters named Ursula count as having +2 cost instead.',
  },
  {
    id: 'mickey-mouse-brave-little-tailor',
    name: 'Mickey Mouse',
    version: 'Brave Little Tailor',
    baseFullName: 'Mickey Mouse - Brave Little Tailor',
    inks: ['ruby'],
    duelsId: 'coconut-006',
    ability: 'Mickey Mouse character cards in your hand, deck, and discard gain Shift 2.',
  },
  {
    id: 'mr-incredible-super-strong',
    name: 'Mr. Incredible',
    version: 'Super Strong',
    baseFullName: 'Mr. Incredible - Super Strong',
    inks: ['ruby'],
    duelsId: 'coconut-011',
    ability: 'Whenever you play a Super character, they gain Rush this turn and you may exert chosen opposing character with less strength than them.',
  },
  {
    id: 'sisu-emboldened-warrior',
    name: 'Sisu',
    version: 'Emboldened Warrior',
    baseFullName: 'Sisu - Emboldened Warrior',
    inks: ['ruby'],
    duelsId: 'coconut-016',
    ability: "All characters with more strength than each opposing character can quest the turn they're played.",
  },
  {
    id: 'moana-curious-explorer',
    name: 'Moana',
    version: 'Curious Explorer',
    baseFullName: 'Moana - Curious Explorer',
    inks: ['sapphire'],
    duelsId: 'coconut-012',
    ability: 'During your turn, if you have a Moana, Heihei, or Pua character in play, you may ink an additional card.',
  },
  {
    id: 'mufasa-ruler-of-pride-rock',
    name: 'Mufasa',
    version: 'Ruler of Pride Rock',
    baseFullName: 'Mufasa - Ruler of Pride Rock',
    inks: ['sapphire'],
    duelsId: 'coconut-007',
    ability: 'Once during your turn, you may pay 5 ink to put the top 2 cards of your deck into your inkwell facedown and exerted.',
  },
  {
    id: 'nick-wilde-wily-fox',
    name: 'Nick Wilde',
    version: 'Wily Fox',
    baseFullName: 'Nick Wilde - Wily Fox',
    inks: ['sapphire'],
    duelsId: 'coconut-008',
    ability: 'You can have up to 4 copies of an item card named Pawpsicle in your deck. Once during your turn, you may banish 4 of your items. If you do, gain 4 lore.',
    extraCopy: { name: 'Pawpsicle', maxCopies: 4 },
  },
  {
    id: 'john-silver-greedy-treasure-seeker',
    name: 'John Silver',
    version: 'Greedy Treasure Seeker',
    baseFullName: 'John Silver - Greedy Treasure Seeker',
    inks: ['steel'],
    duelsId: 'coconut-013',
    ability: "Once during your turn, whenever a character quests while at a location, you may discard your hand. If you do, draw cards equal to that character's ◇.",
  },
  {
    id: 'scar-finally-king',
    name: 'Scar',
    version: 'Finally King',
    baseFullName: 'Scar - Finally King',
    inks: ['steel'],
    duelsId: 'coconut-001',
    ability: 'During your turn, you pay 1 ink less for the first Ally character you play.',
  },
  {
    id: 'tinker-bell-giant-fairy',
    name: 'Tinker Bell',
    version: 'Giant Fairy',
    baseFullName: 'Tinker Bell - Giant Fairy',
    inks: ['steel'],
    duelsId: 'coconut-015',
    ability: 'Whenever one of your other abilities or actions deals damage to an opposing character, deal 1 damage to that character.',
  },

  // The newer Coconut wave is built on Lorcana's dual-ink duo cards, so these
  // lock two inks instead of one, leaving a single free slot under MAX_INKS.
  // `inks` matches the base card's own color (e.g. "Amethyst-Emerald").
  {
    id: 'aladdin-and-genie-mischievous-pals',
    name: 'Aladdin & Genie',
    version: 'Mischievous Pals',
    baseFullName: 'Aladdin & Genie - Mischievous Pals',
    inks: ['amethyst', 'emerald'],
    duelsId: 'coconut-023',
    ability: "During your turn, whenever you draw a card, if it's the third card you drew this turn, gain 1 lore. If you have a character named Aladdin and a character named Genie in play, gain 2 lore instead.",
  },
  {
    id: 'belle-and-beast-certain-as-the-sun',
    name: 'Belle & Beast',
    version: 'Certain as the Sun',
    baseFullName: 'Belle & Beast - Certain as the Sun',
    inks: ['ruby', 'sapphire'],
    duelsId: 'coconut-020',
    ability: 'Whenever one of your characters with cost 5 or more readies, draw a card.',
  },
  {
    id: 'darkwing-duck-and-launchpad-st-canards-finest',
    name: 'Darkwing Duck & Launchpad',
    version: "St. Canard's Finest",
    baseFullName: "Darkwing Duck & Launchpad - St. Canard's Finest",
    inks: ['sapphire', 'steel'],
    duelsId: 'coconut-025',
    ability: 'During your turn, whenever an opposing character is banished in a challenge, gain 1 lore. If they were a Villain character, gain 3 lore instead.',
  },
  {
    id: 'peter-pan-and-tinker-bell-fast-friends',
    name: 'Peter Pan & Tinker Bell',
    version: 'Fast Friends',
    baseFullName: 'Peter Pan & Tinker Bell - Fast Friends',
    inks: ['amethyst', 'ruby'],
    duelsId: 'coconut-021',
    ability: 'Once during your turn, you may give chosen character Evasive until the start of your next turn. If they already had Evasive, they get +1 \u25c7 until the start of your next turn.',
  },
  {
    id: 'the-madrigal-family-every-generation',
    name: 'The Madrigal Family',
    version: 'Every Generation',
    baseFullName: 'The Madrigal Family - Every Generation',
    inks: ['amber', 'sapphire'],
    duelsId: 'coconut-022',
    ability: "During your turn, whenever you remove 1 or more damage from one of your characters, you may ready them. If you do, they can't quest or challenge for the rest of this turn.",
  },
  {
    id: 'the-vine-towering-stalk',
    name: 'The Vine',
    version: 'Towering Stalk',
    baseFullName: 'The Vine - Towering Stalk',
    inks: ['steel'],
    duelsId: 'coconut-024',
    ability: 'Once during your turn, for each Floodborn character you have in play, you may pay 1 ink less for the next Floodborn character you play this turn.',
  },
  {
    id: 'woody-and-buzz-lightyear-best-buddies',
    name: 'Woody & Buzz Lightyear',
    version: 'Best Buddies',
    baseFullName: 'Woody & Buzz Lightyear - Best Buddies',
    inks: ['amber', 'emerald'],
    duelsId: 'coconut-019',
    ability: 'Once during your turn, you may pay 1 ink less for the next Toy character you play this turn. If you do and you have a character named Woody and a character named Buzz Lightyear in play, draw a card.',
  },
  {
    id: 'pete-bad-guy',
    name: 'Pete',
    version: 'Bad Guy',
    baseFullName: 'Pete - Bad Guy',
    inks: ['emerald'],
    duelsId: 'coconut-026',
    ability: "Whenever you play an action, if it's the second action you played this turn, chosen opposing character gains Reckless and can't challenge your characters or locations until the start of your next turn.",
  },
  {
    // An item with no subtitle, so no version — the first Coconut card without one.
    id: 'the-black-cauldron',
    name: 'The Black Cauldron',
    baseFullName: 'The Black Cauldron',
    inks: ['amber'],
    duelsId: 'coconut-027',
    ability: 'Whenever one of your characters is banished, you may put that card from your discard under one of your items named The Black Cauldron faceup.',
  },
  {
    id: 'merida-wisp-conjurer',
    name: 'Merida',
    version: 'Wisp Conjurer',
    baseFullName: 'Merida - Wisp Conjurer',
    inks: ['amethyst'],
    duelsId: 'coconut-028',
    ability: 'Once during your turn, you may have the next character you play this turn enter play exerted. Whenever a character of yours enters play exerted, you may pay 1 ink to gain 1 lore.',
  },
  {
    id: 'judy-hopps-uncovering-clues',
    name: 'Judy Hopps',
    version: 'Uncovering Clues',
    baseFullName: 'Judy Hopps - Uncovering Clues',
    inks: ['sapphire'],
    duelsId: 'coconut-029',
    ability: 'Whenever you play a Detective character, you may look at the top card of your deck. Put it on either the top or the bottom of your deck.',
  },
  {
    id: 'maui-half-shark',
    name: 'Maui',
    version: 'Half-Shark',
    baseFullName: 'Maui - Half-Shark',
    inks: ['ruby'],
    duelsId: 'coconut-030',
    ability: 'During your turn, you pay 1 ink less for the first action with cost 4 or more you play.',
  },
  {
    // Placeholder face: the greyscale "FOR BETA TEST ONLY" print, until the
    // full-art one is on the print sheet (sync.py will then report it CHANGED).
    id: 'scrooge-mcduck-reformed-ebenezer',
    name: 'Scrooge McDuck',
    version: 'Reformed Ebenezer',
    baseFullName: 'Scrooge McDuck - Reformed Ebenezer',
    inks: ['sapphire'],
    duelsId: 'coconut-031',
    ability: 'If a player would put a facedown card from under a character or location into their discard, they may put it into their hand instead.',
  },
]

// Real beta [Format Coconut] card art, bundled locally rather than fetched from
// LorcanaJSON \u2014 these variants have their own printed face. The Proxy
// Generator prints them at 2.5\u00d73.5in, so the file has to be a local asset.
export function coconutCardImageUrl(id) {
  return `/coconut-cards/${id}.jpg`
}

export function getCoconutCard(id) {
  return COCONUT_CARDS.find(c => c.id === id) ?? null
}

export function coconutDisplayName(coconutCard) {
  return coconutCard.version ? `${coconutCard.name} – "${coconutCard.version}"` : coconutCard.name
}

// { [ink]: Coconut cards }, in catalog order. A duo card locks two inks, so
// it's listed under each of them.
export function coconutCardsByInk(coconutCards = COCONUT_CARDS) {
  const byInk = {}
  for (const c of coconutCards) {
    for (const ink of c.inks) {
      byInk[ink] = byInk[ink] ?? []
      byInk[ink].push(c)
    }
  }
  return byInk
}
