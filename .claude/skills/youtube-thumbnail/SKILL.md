---
name: youtube-thumbnail
description: Make YouTube thumbnails and titles for the InkbornForge channel, as matched pairs, with 1280x720 thumbnails built from the house layout and 24 proven formats (face-off, triptych, giant number, caps banner, pile and more) and offering variations to test. Use for "make a thumbnail", "YouTube thumbnail", "thumbnail for my video", "thumbnail ideas", "thumbnail variations", "title for my video", "title ideas", or fixing an old video that got few views.
---

# YouTube thumbnail and title

`thumbnail.py` in this folder composites real card images over a generated ink
background in eight layouts: `house`, `panels`, `number`, `banner`, `sandwich`,
`pile`, `grid` and `climb`. The cards are always the real images: the image model garbles
card text and redraws characters, so it only ever paints the background.

What ties the channel together is the ink-wash background, forge gold, Gagalin
and real cards. The layout is what varies.

Work in a scratch folder, never in the repo.

## 1. Choose three concepts

Read [formats.md](formats.md): the 24 formats, which suit which kind of video,
the flags and rules for each, and the test each has to pass. Read
[titles.md](titles.md) too: the title is half of the concept. For a title-only
request, that file is all you need; stop after offering three.

Find the video's hook first: its most surprising number, claim, matchup or card.
Then offer the owner three concepts from three different layouts, each with:

- the format, and why this video suits it
- the cards, and which one leads
- the title, with its character count, continuing the thumbnail instead of
  repeating it
- the exact words on the thumbnail, at most five (`house` takes two short lines,
  about 6 and 13 characters: "TOP 32" / "WITH MAX GOOF")

If you know the format of the last video's thumbnail, leave it out. The owner
picks which to render and approves the words and title; put no unapproved text on a
thumbnail. When they name a format or give the headline, skip what they settled.
Render all three when they want variations: YouTube Studio tests up to three
thumbnails per video and picks by watch time, not clicks alone.

## 2. Get the card images

Fetch LorcanaJSON once and take each card's `images.full` (1468x2048):

```bash
curl -s -o allCards.json https://lorcanajson.org/files/current/en/allCards.json
jq -r '.cards[] | select(.fullName | startswith("Max Goof")) | "\(.fullName) \(.setCode)-\(.number) \(.rarity) \(.images.full)"' allCards.json
```

A card usually has several printings. Prefer the Enchanted one for a
character (it stands out at thumbnail size) and the standard one for a song
or item (the name band is clearer); say which you used. Organized-play promos
are often missing from LorcanaJSON: ask the owner for an image, straight-on
and at least 450px wide. A phone screenshot of a card is too soft for the hero.

## 3. Generate the background

Use the `nano-banana` skill's **edit** call with
`public/inkborn_forge_youtube_banner.png` as the source image, `aspect_ratio`
16:9, `image_size` 1K, and this prompt with the deck's two inks filled in:

> Create a YouTube thumbnail background in this same ink-wash style: dramatic
> dark ink clouds and splatters on textured paper, but make it dark and moody
> overall, a near-black ink background with glowing INK ONE ink blooms on the
> left and INK TWO ink blooms on the right, a few gold sparks and fine ink
> speckles, soft vignette. Remove the anvil logo and all lettering. Background
> only: no text, no logos, no characters, no cards, no objects.

Ink colors: amber yellow, amethyst purple, emerald green, ruby red, sapphire
blue, steel gray. Look at the result; regenerate if it drew text or a figure.
For a light version, which stands out when the videos around it are dark, replace
"dark and moody overall, a near-black ink background" with "bright and simple, clean
pale paper with plenty of empty space", and drop the vignette.

One background serves all three concepts. `panels --inks` recolors it per panel,
and `--art` covers it, so a concept that uses `--art` alone can take any image as
`--bg`.

## 4. Get the fonts

Gagalin, for everything but the serif formats, into its own folder (the `nano-banana` skill has the same step):

```bash
mkdir -p ~/fonts_dl && cd ~/fonts_dl && curl -sSL -o gagalin.zip 'https://www.dafontfree.co/download/gagalin/?wpdmdl=127396&ind=1693676782641&refresh=b2ad947f&filename=gagalin.zip' && unzip -o -q gagalin.zip -d x
```

The serif formats (6, 7, and 8 or 18 if it suits the claim) use DM Serif Display:

```bash
cd ~/fonts_dl && curl -sSL https://registry.npmjs.org/@fontsource/dm-serif-display/-/dm-serif-display-5.2.8.tgz | tar xz   # package/files/dm-serif-display-latin-400-normal.woff
```

If a link fails, ask the owner to attach the font. Do not substitute another.

## 5. Composite

```bash
python3 /home/user/lorcana-pro-tools/.claude/skills/youtube-thumbnail/thumbnail.py \
  --layout house --bg bg.png --hero promo.webp --cards max.jpg retro.jpg juanita.jpg \
  --line1 "TOP 32" --line2 "WITH MAX GOOF" \
  --font ~/fonts_dl/x/Gagalin-Regular.otf --out thumbnail.png
```

`--help` lists every flag; `--sticker`, `--badge` and `--arrow` go on any layout. Text shrinks
to fit. With `--art`, use `--focus` when a subject sits off-center, and for
`banner` add `--low` when the headline would cover a head. Needs Pillow.

## 6. Check and deliver

Each run also writes `<out>.small.png`: the thumbnail at 320 and 120 pixels wide
(feed and phone) with a sample duration badge. Look at both files for every variation:

- small: at 120 the subject and the main word or number still come through (if
  not, simplify the concept); at 320 every word reads, and the duration badge
  covers nothing that matters
- full: nothing clipped, no text over a face, the leading card's name readable
  (except with `--art`)
- beside its title: no shared words, and together they raise one question
- the format's own test in formats.md; if it fails, change the concept, not the
  font size

Send the files to the owner with each one's title, the format it uses and which printings you
used. The scratch folder is temporary, so say so.
