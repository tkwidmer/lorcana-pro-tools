# The 24 formats

From @HitachiVisuals' article (x.com/HitachiVisuals/status/2133264813430362543)
and its condensed cards (x.com/HitachiVisuals/status/2135453331355254886),
adapted to a channel whose subject is cards. Numbers are the article's. Each entry
has when to use it, the `thumbnail.py` flags that build it (add `--bg`, `--font`,
`--out`), the rules that make it work, and the test it has to pass. The **house**
layout is ours and is not one of the 24: use it for a deck showcase.

## Rules every format shares

- One idea and at most five words, fewer where the format says so. No text at all
  is a real option when the picture explains itself; strategy and data videos
  usually need a few words. The video title carries the rest
  and never repeats these words (titles.md).
- Every number, quote and chart is real and in the video.
- One red accent: a boxed word, a sticker or an arrow. A second one cancels the first.
- Two sides or panels each get their own color, so they split before anyone reads.
- The bottom right corner belongs to YouTube's duration badge.
- Prefer a format from outside card games. The one every Lorcana channel already
  uses looks like everyone else.

## Faces

The article cites a vidIQ study of 500 breakout thumbnails: 69% had a human face,
72% had text (median five words), and only 5% a shocked expression. Its
conclusion: a calm, deadpan or worried face reacting to the thing beats the thing
alone. So for each video ask once whether the owner has a photo to use; if so,
make one of the three concepts a face format. Formats marked **photo** need one,
and any hero can be a person with `--cutout`.

Say what to shoot (pose, expression, light) and use the photo as shot: cutting out
the background is fine, generating the owner, or changing their face or
expression, is not.

With no photo, a character's face is the stand-in: `--art` fills the frame with the
card's illustration. Pick a card whose character has a clear expression.

## Pick by what the video is

| The video | Formats |
|---|---|
| Deck guide, deck tech | house, 11 Caps Banner, 15 Sticker, 4 Triptych |
| Tournament report | 16 Giant Number, 1 Day Counter, 10 Climb, house |
| Matchup guide, X vs Y | 5 Face-Off, 2 Split Reality, 18 Sandwich |
| Tier list, "every…", ranking | 12 Product Mountain, 14 Logo Lineup, 22 World Tour |
| Set reveal, card review | 23 Cinematic, 13 Product Hold, 15 Sticker, 9 Arrow |
| Meta report, data | 17 Chart, 14 Logo Lineup, 16 Giant Number, 3 Before / After |
| Strategy, rules, theory | 6 Serif Statement, 7 Two-Word Contrast, 8 Prop |
| Coaching, interview, guest | 18 Sandwich, 10 Climb, 17 Chart |
| Opening, collection, grind | 21 Pile, 1 Day Counter, 20 Sign |
| Ban, errata, controversy | 24 On Fire, 16 Giant Number, 3 Before / After |
| A series, any topic | add 19 Episode Badge to another format |

## Contrast: two or three things side by side

**2. Split Reality** (contrast). One subject in two extremes: a card at its best
and at its worst.
`--layout panels --cards x.jpg x.jpg --inks amber sapphire --labels "78%" "31%"`.
Same card on both sides, a number on each; only the world around it changes. If
the halves feel close together there is nothing to resolve.
*Test: are these the two furthest points in the video?*

**3. Before / After** (proof). A deck, a meta share or a card's text that changed.
`--layout panels --cards old.jpg new.jpg --inks sapphire ruby --labels BEFORE AFTER`.
Show the ending; the viewer clicks for what happened in between. Identical
framing on both sides, and those two plain words.
*Test: is the "after" different enough to notice in half a second?*

**4. Triptych** (variety). "Three decks for…", three archetypes, three new cards.
`--layout panels --art --cards a.jpg b.jpg c.jpg --labels CONTROL TEMPO AGGRO`.
Pick the three that look least alike, put the loudest color in the middle, one
word at most per panel, all labels in the same place.
*Test: which panel would viewers argue is the best one?*

**5. Face-Off** (conflict). A matchup or a final.
`--layout panels --cards a.jpg b.jpg --inks sapphire ruby --labels ELSA MALEFICENT`.
Equal height (the layout leans them in on each other), one ink per side, names
as labels. For an underdog story make one side visibly smaller: `house` with the giant as hero.
*Test: who does the viewer want to lose?*

**7. Two-Word Contrast** (paradox). Two opposites with the labels feeling swapped:
the 9-cost dragon labelled "Fast", the 1-drop labelled "Slow".
`--layout panels --cards a.jpg b.jpg --labels Slow Fast`, serif font, no
`--inks`, plain dark background. Two cards only; a third means the topic is too
wide. If the labels look obvious there is no question to answer.
*Test: what does everyone get backwards here?*

**14. Logo Lineup** (allegiance). Two to six decks or cards as a race, each under
its ink.
`--layout banner --cards a.jpg b.jpg c.jpg --icons INK/ruby.png INK/steel.png INK/amber.png`,
where `INK` is the repo's `public/ink`; two-ink decks use `public/ink/pairs/`
(`amber-ruby.png`). A straight row, one icon each. Viewers already have a favorite
ink and click to see it win.
*Test: does every viewer find their side?*

**18. Podcast Sandwich** (authority). A guest, a coaching session, a claim about
two decks.
`--layout sandwich --cards a.jpg b.jpg --line1 "You Mulligan Too Much" --box Mulligan`.
With people: guest left, host right, both `--cutout`, both serious (**photo**).
Three to five words from a line that made you say "wait, what?", its meaning
kept honest; box the word that stings.
*Test: would someone repeat this line to a friend?*

## One big claim

**1. Day Counter** (challenge). Ladder grinds, "7 days of…", testing diaries.
Any layout with `--sticker "DAY 7"` and no other text; `pile` or full-frame
`--art` suit it best. Pick the worst day, not the last one.
*Test: does a stranger feel tired just looking at the number?*

**6. Serif Statement** (confidence). A calm claim most players would dispute.
`--layout banner --cards x.jpg x.jpg x.jpg x.jpg --line1 "It's never dead."`,
serif font. Four words or fewer, sentence case, full stop, dark background, and
one picture that proves it (the same card repeated works well).
*Test: would someone in the community disagree?*

**11. Caps Banner** (faceless). The default when there is no face and one card
carries the mood.
`--layout banner --art --cards x.jpg --line1 "WHAT RUBY LOST"`. Three words, edge
to edge, promising a discovery without naming it; a stat works too.
*Test: with the headline hidden, does the art still feel like something?*

**15. Sticker Callout** (surprise). The wildest fact in the video.
`--sticker "7 LORE"` on a layout with no other text. One or two words, no
adjectives: the number is the adjective. One sticker.
*Test: is it the one fact you would tell someone at dinner?*

**16. Giant Number** (urgency). A record, a win rate, a meta swing.
`--layout number --hero x.jpg --line1=-12% --color red`. The figure is the main
character. Red falling, green growing, white or gold for a plain record.
Percent change beats a raw count because outsiders understand it.
*Test: which number in the video makes someone sit up?*

**19. Episode Badge** (series). Any other format plus `--badge 4`. The same badge in
the same corner on every episode is the whole format; a countdown (`10`, `9`, …)
makes people want to reach 1. It sits top left, so with `banner` use `--low` or no
headline. It does not count as the one red accent.
*Test: do the series' thumbnails look like a set side by side?*

## Directing the eye

**9. Marker Arrow** (curiosity). A line of rules text, an odd keyword, a detail in
the art nobody noticed.
`--arrow X1 Y1 X2 Y2 --arrow-word THIS` over `house`, or `banner --art`'s
illustration. One arrow, one word, pointing at something people would miss, with
its tip beside the detail and not on it.
*Test: would people miss it without help?*

**10. Numbered Climb** (progress). Improvement guides, a run round by round.
`--layout climb --hero x.jpg --steps 7 --line1 "ROAD TO TOP CUT"`. The dots are the
video's real steps, five to eight.
*Test: can people see where they end up if they follow along?*

**17. Chart + Reaction** (evidence). Meta reports, price spikes.
`--layout panels --art --cards chart.png reaction.jpg`. Draw the chart at 640x720
from the real data: one thick line, no gridlines, no legend, only the move. The
reaction is a photo with hands on head or mouth (**photo**), or a card whose
character is visibly reacting. Keep the halves apart.
*Test: does the chart still shock with its labels removed?*

## Spectacle

**21. Absurd Pile** (scale). Openings, collections, "I played 100 games".
`--layout pile --cards a.jpg b.jpg c.jpg d.jpg e.jpg f.jpg --hero x.jpg`. Give
it six to twelve cards and it repeats them. More than reasonable is the joke, and
any person beside it stays deadpan.
*Test: would a hundred of these look ridiculous?*

**12. Product Mountain** (completeness). Tier lists, "every Legendary in the set".
`--layout grid --cards *.jpg --hero winner.jpg --sticker "RANKED"`, 8 to 40 cards. A
clean grid says "this is the complete answer", so include every card the video
covers. The hero hides the middle of the grid: put the cards people will look for
at the row ends. The hero is the verdict, or the owner deadpan (`--cutout`).
*Test: does the viewer want to check whether their card made it?*

**22. World Tour Spread** (variety). One of each: six inks, every faction, a deck
per country.
`--layout banner --cards (one per ink) --icons (its icon) --line1 "EVERY INK"`. Every
item gets a marker, and a two-word title sits on top.
*Test: does the viewer look for their own?*

**23. Cinematic Portrait** (atmosphere). Set previews, lore, long videos.
`--layout banner --art --low --cards enchanted.jpg --line1 "THE DRAGON WAKES"`. One
dramatic illustration in two dominant colors, a short film-style title.
*Test: would you hang it on a wall?*

**24. Brand on Fire** (scandal). Bans, errata, a format breaking.
`number` or `banner` with a row of cards, over a background generated with "one hot
orange fire glow rising from the bottom edge, everything else near black". One
kind of damage, painted in the background; the card itself stays intact. The
first minute of the video has to back it up.
*Test: does the story earn it?*

## Needs the owner's photo

**8. Prop-in-Hand** (connection). The owner holding the topic (a card, a die, a
deck box) as close to the lens as their face, looking at the camera.
`--layout banner --art --low --cards photo.jpg --line1 "stop wasting ink" --box wasting`,
serif font. The text says what the prop cannot.
*Test: could someone guess the topic with the text covered?*

**13. Hero Product Hold** (verdict). A card or product review: the item tilted and
almost too big, the owner's face right beside it already showing the verdict.
`--layout banner --art --cards photo.jpg` with one word or a sticker; or `number`
with `--cutout`. A neutral face looks like an advert.
*Test: can people tell what you think before they press play?*

**20. Handwritten Sign** (authenticity). Real cardboard, real marker, one word: the
goal ("WORLDS"), not the topic, with the obstacle behind. The photo is the whole
thumbnail: crop it to 1280x720 and skip the script. A handwriting font on a brown
rectangle gives itself away.
*Test: what would the sign say with only one word?*
