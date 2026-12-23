# The 20 formats

From @HitachiVisuals' "20 thumbnail formats" (x.com/HitachiVisuals/status/2135453331355254886),
adapted to a channel whose subject is cards. Each entry has when to use it, the
`thumbnail.py` flags that build it (add `--bg`, `--font`, `--out`), the rules
that make it work, and the test it has to pass. The **house** layout is ours and
is not one of the 20: use it for a deck showcase.

A card's illustration does the job a face does in the originals. Formats marked
**photo** need a real photo from the owner; see "People" at the end.

## Rules every format shares

- One idea and at most four words. The video title explains; the thumbnail does not repeat it.
- Every number, quote and chart is real and in the video.
- One red element: a boxed word, a sticker or an arrow. A second one cancels the first.
- Two sides or panels each get their own color, so they split before anyone reads.
- The bottom right corner belongs to YouTube's duration badge.

## Pick by what the video is

| The video | Formats |
|---|---|
| Deck guide, deck tech | house, 11 Caps Banner, 13 Sticker, 4 Triptych |
| Tournament report | 14 Giant Number, 1 Day Counter, 10 Climb, house |
| Matchup guide, X vs Y | 5 Face-Off, 2 Split Reality, 16 Sandwich |
| Set reveal, card review | 19 Cinematic, 12 Product Hold, 13 Sticker, 9 Arrow |
| Meta report, data | 15 Chart, 14 Giant Number, 3 Before / After |
| Strategy, rules, theory | 6 Serif Statement, 7 Two-Word Contrast, 8 Prop |
| Coaching, interview, guest | 16 Sandwich, 10 Climb, 15 Chart |
| Opening, collection, grind | 18 Pile, 1 Day Counter, 17 Sign |
| Ban, errata, controversy | 20 On Fire, 14 Giant Number, 3 Before / After |

## Contrast: two or three things side by side

**2. Split Reality** (contrast). One subject in two extremes: a card at its best
and at its worst.
`--layout panels --cards x.jpg x.jpg --inks amber sapphire --labels "78%" "31%"`.
Same card on both sides, a number on each; only the world around it changes. If the halves feel close together there is nothing to resolve.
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

**5. Face-Off** (conflict). A matchup or a finals.
`--layout panels --cards a.jpg b.jpg --inks sapphire ruby --labels ELSA MALEFICENT`.
Equal height (the layout leans them in on each other), one ink per side, names
as labels. For an underdog story use `house` with the giant as hero instead.
*Test: who does the viewer want to lose?*

**7. Two-Word Contrast** (paradox). Two opposites with the labels feeling swapped:
the 9-cost dragon labelled "Fast", the 1-drop labelled "Slow".
`--layout panels --cards a.jpg b.jpg --labels Slow Fast`, serif font, no
`--inks`, plain dark background. Two cards only; a third means the topic is too
wide. If the labels look obvious there is no question to answer.
*Test: what does everyone get backwards here?*

**16. Podcast Sandwich** (authority). A guest, a coaching session, a claim about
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

**13. Sticker Callout** (surprise). The wildest fact in the video.
`--sticker "7 LORE"` on a layout with no other text. One or two words, no
adjectives: the number is the adjective. One sticker.
*Test: is it the one fact you would tell someone at dinner?*

**14. Giant Number** (urgency). A record, a win rate, a meta swing.
`--layout number --hero x.jpg --line1=-12% --color red`. The figure is the main
character. Red falling, green growing, white or gold for a plain record.
Percent change beats a raw count because outsiders understand it.
*Test: which number in the video makes someone sit up?*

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

**15. Chart + Reaction** (evidence). Meta reports, price spikes.
`--layout panels --art --cards chart.png reaction.jpg`. Draw the chart at 640x720
from the real data: one thick line, no gridlines, no legend, only the move. The
reaction is a photo with hands on head or mouth (**photo**), or a card whose
character is visibly reacting. Keep the halves apart.
*Test: does the chart still shock with its labels removed?*

## Spectacle

**18. Absurd Pile** (scale). Openings, collections, "I played 100 games".
`--layout pile --cards a.jpg b.jpg c.jpg d.jpg e.jpg f.jpg --hero x.jpg`. Give it six to twelve
cards and it repeats them. More than reasonable is the joke, and any person beside it stays deadpan.
*Test: would a hundred of these look ridiculous?*

**19. Cinematic Portrait** (atmosphere). Set previews, lore, long videos.
`--layout banner --art --low --cards enchanted.jpg --line1 "THE DRAGON WAKES"`. One
dramatic illustration in two dominant colors, a short film-style title.
*Test: would you hang it on a wall?*

**20. Brand on Fire** (scandal). Bans, errata, a format breaking.
`number` or `banner` with a row of cards, over a background generated with "one hot
orange fire glow rising from the bottom edge, everything else near black". One
kind of damage, painted in the background; the card itself stays intact. The first minute of the video has to back it up.
*Test: does the story earn it?*

## Needs the owner's photo

**8. Prop-in-Hand** (connection). The owner holding the topic (a card, a die, a
deck box) as close to the lens as their face, looking at the camera.
`--layout banner --art --low --cards photo.jpg --line1 "stop wasting ink" --box wasting`,
serif font. The text says what the prop cannot.
*Test: could someone guess the topic with the text covered?*

**12. Hero Product Hold** (verdict). A card or product review: the item tilted and
almost too big, the owner's face right beside it already showing the verdict.
`--layout banner --art --cards photo.jpg` with one word or a sticker; or `number`
with `--cutout`. A neutral face looks like an advert.
*Test: can people tell what you think before they press play?*

**17. Handwritten Sign** (authenticity). Real cardboard, real marker, one word: the
goal ("WORLDS"), not the topic, with the obstacle behind. The photo is the whole
thumbnail: crop it to 1280x720 and skip the script. A handwriting font on a brown
rectangle gives itself away.
*Test: what would the sign say with only one word?*

## People

Ask for the photo and say what to shoot (pose, expression, light). Use it as
shot: cutting out the background is fine, generating the owner, or changing their
face or expression, is not. If there is no photo, use a card format instead.
