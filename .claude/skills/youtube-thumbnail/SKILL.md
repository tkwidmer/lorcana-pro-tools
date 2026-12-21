---
name: youtube-thumbnail
description: Make a 1280x720 YouTube thumbnail for the InkbornForge channel in its house layout, one hero card with a gold glow, up to four more cards and a two-line Gagalin headline on an ink-wash background. Use for "make a thumbnail", "YouTube thumbnail", "thumbnail for my video".
---

# YouTube thumbnail

The house layout: a hero card on the left, tilted, with a forge-gold glow; one
to four cards on the right; a two-line headline above them, gold then white;
an ink-wash background in the deck's ink colors. `thumbnail.py` in this folder
does the compositing. The cards are always the real images: the image model
garbles card text and redraws characters, so it only ever paints the background.

Work in a scratch folder, never in the repo.

## 1. Settle the content

- **Hero card**: the one the video is about (a promo won, the deck's key card).
- **Side cards**: one to four more, left to right. Three reads best.
- **Headline**: two short lines, about 6 and 13 characters ("TOP 32" /
  "WITH MAX GOOF"). If the owner gave none, suggest three and let them pick
  before adding any; do not invent one on the thumbnail.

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

## 4. Get the font

Gagalin, into its own folder (the `nano-banana` skill has the same step):

```bash
mkdir -p ~/fonts_dl && cd ~/fonts_dl && curl -sSL -o gagalin.zip 'https://www.dafontfree.co/download/gagalin/?wpdmdl=127396&ind=1693676782641&refresh=b2ad947f&filename=gagalin.zip' && unzip -o -q gagalin.zip -d x
```

If the link fails, ask the owner to attach the font. Do not substitute another.

## 5. Composite

```bash
python3 /home/user/lorcana-pro-tools/.claude/skills/youtube-thumbnail/thumbnail.py \
  --bg bg.png --hero promo.webp --cards max.jpg retro.jpg juanita.jpg \
  --line1 "TOP 32" --line2 "WITH MAX GOOF" \
  --font ~/fonts_dl/x/Gagalin-Regular.otf --out thumbnail.png
```

Both headline lines shrink to fit the band; leave them out for a text-free
thumbnail. Needs Pillow.

## 6. Check and deliver

Open `thumbnail.png` and look at it: every card name readable, nothing
clipped, the headline clear of the cards. Send the file to the owner and tell
them which printings you used. The scratch folder is temporary, so say so.
