"""Composite a 1280x720 YouTube thumbnail in one of eight layouts, plus a
preview (<out>.small.png) at feed size and at phone size, with YouTube's duration badge drawn on.
formats.md says which layout and flags build each format.

  python3 thumbnail.py --layout house --bg bg.png --hero promo.webp --cards a.jpg b.jpg c.jpg \
      --line1 "TOP 32" --line2 "WITH MAX GOOF" --font Gagalin-Regular.otf --out thumbnail.png
"""
import argparse
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

W, H = 1280, 720
GOLD, PAPER, INK = (214, 162, 74), (242, 241, 238), (16, 16, 20)
RED, GREEN = (222, 38, 38), (62, 190, 92)
COLORS = {'gold': GOLD, 'white': PAPER, 'red': RED, 'green': GREEN}
# src/lib/shareBrand.js
INKS = {'amber': '#f4b223', 'amethyst': '#7c4ea0', 'emerald': '#2f9e5b', 'ruby': '#d1323f', 'sapphire': '#2a8fd0', 'steel': '#9aa3ad'}
RIGHT_X, RIGHT_W = 440, 810  # house and number: the band right of the hero
CARD = 1.395  # card height / width
ART = (0.19, 0.035, 0.955, 0.51)  # a card's illustration, clear of the cost hexagon and name band
BADGE = (1140, 640, W, H)  # where YouTube draws the video length


# ---- images

def card(path, h, cutout=False):
    """Load at height h: a card with its rounded corners cut out, or a transparent cutout as it is."""
    img = Image.open(path)
    w = round(h * img.width / img.height)
    if cutout:
        return img.convert('RGBA').resize((w, h), Image.LANCZOS)
    img = img.convert('RGB').resize((w * 2, h * 2), Image.LANCZOS)
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=int(img.width * 0.045), fill=255)
    img = img.convert('RGBA')
    img.putalpha(mask)
    return img.resize((w, h), Image.LANCZOS)


def fill(path, size, focus, down=0.35):
    """Cover size with a card's illustration, or with the whole image when it is not card-shaped (a photo, a chart)."""
    img = Image.open(path).convert('RGB')
    if abs(img.height / img.width - CARD) < 0.04:
        img = img.crop(tuple(round(f * (img.height if i % 2 else img.width)) for i, f in enumerate(ART)))
    return ImageOps.fit(img, size, Image.LANCZOS, centering=(focus, down))


def tint(img, ink):
    """Recolor a background in one ink, dark to bright."""
    gray = ImageOps.autocontrast(img.convert('L'), cutoff=1)
    return ImageOps.colorize(gray, black='#08080c', mid=INKS[ink], white='#ffffff', midpoint=170)


def place(canvas, img, cx, cy, angle, glow=None):
    """Paste a card centered on (cx, cy), tilted, over a drop shadow and an optional glow."""
    r = img.rotate(angle, expand=True, resample=Image.BICUBIC)
    pad = 80
    x, y = int(cx - r.width / 2), int(cy - r.height / 2)
    alpha = Image.new('L', (r.width + pad * 2, r.height + pad * 2), 0)
    alpha.paste(r.getchannel('A'), (pad, pad))
    # A canvas-sized layer, so a card may hang off any edge.
    def stamp(color, mask, dx, dy):
        layer = Image.new('RGBA', canvas.size, color + (0,))
        m = Image.new('L', canvas.size, 0)
        m.paste(mask, (x - pad + dx, y - pad + dy))
        layer.putalpha(m)
        canvas.alpha_composite(layer)
    if glow:
        stamp(glow, alpha.filter(ImageFilter.GaussianBlur(34)).point(lambda v: min(255, int(v * 1.25))), 0, 0)
    stamp((0, 0, 0), alpha.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(v * 0.75)), 10, 16)
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    layer.paste(r, (x, y))
    canvas.alpha_composite(layer)


def shade(canvas, y0, y1, strength):
    """Darken a horizontal band, strongest at y0 and gone at y1, so text reads over art."""
    m = Image.new('L', (1, H), 0)
    for y in range(min(y0, y1), max(y0, y1)):
        m.putpixel((0, y), int(strength * (1 - abs(y - y0) / abs(y1 - y0))))
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    layer.putalpha(m.resize((W, H)))
    canvas.alpha_composite(layer)


# ---- text

def fit(txt, font, max_w, max_h):
    """The largest font at which txt's ink fits max_w x max_h."""
    size = 700
    while True:
        f = ImageFont.truetype(font, size)
        l, t, r, b = f.getbbox(txt)
        if r - l <= max_w and b - t <= max_h:
            return f
        size -= 4


def text(canvas, txt, f, cx, top, color, box=None):
    """One line, its ink centered on cx and starting at top; the word `box` sits on red. Returns the ink's bottom."""
    d = ImageDraw.Draw(canvas)
    l, t, r, b = f.getbbox(txt)
    x, y = cx - (l + r) / 2, top - t
    stroke = max(3, min(10, f.size // 14))
    d.text((x + 5, y + 7), txt, font=f, fill=(0, 0, 0), stroke_width=stroke, stroke_fill=(0, 0, 0))
    d.text((x, y), txt, font=f, fill=color, stroke_width=stroke, stroke_fill=INK)
    words = txt.split()
    if box in words:
        x0 = x + f.getlength(' '.join([*words[:words.index(box)], '']))
        d.rectangle((x0 - 12, top - 14, x0 + f.getlength(box) + 12, top + b - t + 14), fill=RED)
        d.text((x0, y), box, font=f, fill=PAPER)
    return top + b - t


def low_line(canvas, a):
    """line1 along the bottom, left of the duration badge."""
    f = fit(a.line1, a.font, BADGE[0] - 80, 110)
    l, t, r, b = f.getbbox(a.line1)
    text(canvas, a.line1, f, BADGE[0] // 2, H - 40 - (b - t), COLORS[a.color], a.box)


def sticker(canvas, txt, font, corner):
    """A tilted white-on-red tag in a top corner."""
    f = fit(txt, font, 380, 84)
    l, t, r, b = f.getbbox(txt)
    tag = Image.new('RGBA', (r - l + 56, b - t + 48), RED + (255,))
    ImageDraw.Draw(tag).text((28 - l, 24 - t), txt, font=f, fill=PAPER)
    x = 28 + tag.width / 2
    place(canvas, tag, x if corner == 'left' else W - x, 30 + tag.height / 2, 3 if corner == 'left' else -3)


def badge(canvas, txt, font):
    """The small red episode number, in the same spot on every video of a series."""
    tag = Image.new('RGBA', (124, 124), (0, 0, 0, 0))
    d = ImageDraw.Draw(tag)
    d.rounded_rectangle((0, 0, 123, 123), radius=18, fill=RED)
    f = fit(txt, font, 92, 80)
    l, t, r, b = f.getbbox(txt)
    d.text((62 - (l + r) / 2, 62 - (t + b) / 2), txt, font=f, fill=PAPER)
    place(canvas, tag, 94, 94, 0)


def arrow(canvas, x1, y1, x2, y2, word, font):
    """One solid red marker arrow from (x1, y1) to (x2, y2), its word at the tail."""
    a = math.atan2(y2 - y1, x2 - x1)
    n = math.hypot(x2 - x1, y2 - y1)
    # Uneven on purpose: clean geometry reads as clip art.
    shape = [(0, -13), (n * 0.5, -19), (n - 74, -17), (n - 82, -54), (n, 0), (n - 70, 49), (n - 76, 18), (n * 0.45, 14), (0, 17)]
    pts = [(x1 + u * math.cos(a) - v * math.sin(a), y1 + u * math.sin(a) + v * math.cos(a)) for u, v in shape]
    d = ImageDraw.Draw(canvas)
    d.line(pts + pts[:2], fill=INK, width=12, joint='curve')
    d.polygon(pts, fill=RED)
    if word:
        f = fit(word, font, 300, 76)
        l, t, r, b = f.getbbox(word)
        cx = min(max(x1 - math.cos(a) * ((r - l) / 2 + 24), (r - l) / 2 + 20), W - (r - l) / 2 - 20)
        text(canvas, word, f, cx, max(20, y1 - math.sin(a) * 66 - (b - t) / 2), PAPER)


# ---- layouts

def house(c, a):
    """Hero left with a gold glow, one to four cards right, gold then white headline above them."""
    top, cx = 24, RIGHT_X + RIGHT_W // 2
    if a.line1:
        top = text(c, a.line1, fit(a.line1, a.font, RIGHT_W - 40, 112), cx, top, COLORS[a.color], a.box) + 26
    if a.line2:
        top = text(c, a.line2, fit(a.line2, a.font, RIGHT_W - 40, 72), cx, top, PAPER, a.box) + 14
    n = len(a.cards)
    w = min(267, (RIGHT_W + 8 * (n - 1)) // n, int((H - top - 70) / CARD))
    h = int(w * CARD)
    step = min(w - 7, (RIGHT_W - w) // max(1, n - 1))
    x0 = RIGHT_X + (RIGHT_W - (w + step * (n - 1))) // 2 + w // 2
    cy = (top + 30 + H - 20) // 2
    for i, path in enumerate(a.cards):
        angle = -3 + 8 * i / max(1, n - 1) if n > 1 else 0
        place(c, card(path, h), x0 + i * step, cy + (-12 if i % 2 else 6), angle)
    place(c, card(a.hero, 560, a.cutout), 222, 360, -5, glow=GOLD)


def panels(c, a):
    """Two or three equal panels, each its own ink color, one card and one label apiece."""
    n = len(a.cards)
    pw = W / n
    size = min((fit(l, a.font, pw - 90, 84).size for l in a.labels if l), default=0)
    for i, path in enumerate(a.cards):
        x0, x1 = round(i * pw), round((i + 1) * pw)
        cx = (x0 + x1) / 2
        if a.art:
            c.paste(fill(path, (x1 - x0, H), a.focus[i]), (x0, 0))
        else:
            if a.inks:
                c.paste(tint(c.crop((x0, 0, x1, H)), a.inks[i]), (x0, 0))
            h = min(560, int((pw - 60) * CARD)) if any(a.labels) else 640
            lean = (-4, 4)[i] if n == 2 else 0  # two rivals lean in on each other
            place(c, card(path, h), cx, H - 24 - h / 2 if any(a.labels) else H / 2, lean)
    if a.art and any(a.labels):
        shade(c, 0, 230, 170)
    d = ImageDraw.Draw(c)
    for i in range(1, n):
        d.rectangle((round(i * pw) - 4, 0, round(i * pw) + 3, H), fill=PAPER)
    for i, l in enumerate(a.labels):
        if l:
            text(c, l, ImageFont.truetype(a.font, size), (i + 0.5) * pw, 30, PAPER, a.box)


def number(c, a):
    """One figure filling the right side, the hero beside it."""
    f = fit(a.line1, a.font, RIGHT_W - 60, 420)
    l, t, r, b = f.getbbox(a.line1)
    text(c, a.line1, f, RIGHT_X + RIGHT_W // 2 + 10, (H - (b - t)) // 2, COLORS[a.color])
    place(c, card(a.hero, 600, a.cutout), 232, 360, -5, glow=GOLD)


def banner(c, a):
    """A headline edge to edge along the top, over one full-frame illustration or a row of cards;
    --low moves it to the bottom, short of the duration badge, for art whose subject reaches the top."""
    if a.low:
        c.paste(fill(a.cards[0], (W, H), a.focus[0], 0), (0, 0))
        shade(c, H, 380, 235)
        low_line(c, a)
        return
    if a.art:
        c.paste(fill(a.cards[0], (W, H), a.focus[0]), (0, 0))
        if a.line1:
            shade(c, 0, 330, 215)
    bottom = 0
    if a.line1:
        bottom = text(c, a.line1, fit(a.line1, a.font, W - 60, 150), W // 2, 34, COLORS[a.color], a.box)
    if not a.art:
        n = len(a.cards)
        if a.icons:
            bottom += 50  # the icons stand half above the cards
        h = min(H - bottom - 70, int((W - 80 - 24 * (n - 1)) / n * CARD))
        step = min(round(h / CARD) + 40, (W - 80 - h / CARD) / max(1, n - 1))
        for i, path in enumerate(a.cards):
            cx, cy = W / 2 + (i - (n - 1) / 2) * step, (bottom + 20 + H) / 2
            place(c, card(path, h), cx, cy, 0)
            if a.icons:
                place(c, card(a.icons[i], 130, cutout=True), cx, cy - h / 2 - 5, 0)


def sandwich(c, a):
    """A subject on each side, a claim stacked one word per line between them."""
    words = a.line1.split()
    f = min((fit(w, a.font, 400, 560 // len(words) - 34) for w in words), key=lambda f: f.size)
    heights = [f.getbbox(w)[3] - f.getbbox(w)[1] for w in words]
    for path, cx, lean in zip(a.cards, (212, W - 212), (4, -4)):
        place(c, card(path, 530, a.cutout), cx, H / 2, lean)
    y = (H - sum(heights) - 34 * (len(words) - 1)) / 2
    for w, h in zip(words, heights):
        text(c, w, f, W // 2, y, PAPER, a.box)
        y += h + 34


def pile(c, a):
    """A heap of cards running off the frame, taller than the hero in front of it."""
    rnd = random.Random(7)
    rows = 7
    imgs = [card(p, 300) for p in a.cards]
    k = 0
    for row in range(rows):  # peak first, so the nearer rows cover it
        y = 130 + row * 100
        count = 2 + row * 2
        half = 90 + row * 105
        for i in range(count):
            x = 760 - half + 2 * half * i / (count - 1)
            place(c, imgs[k % len(imgs)], x + rnd.randint(-24, 24), y + rnd.randint(-26, 26), rnd.randint(-65, 65))
            k += 1
    if a.hero:
        place(c, card(a.hero, 480, a.cutout), 210, 452, -5, glow=GOLD)


def grid(c, a):
    """Every card laid out in a grid that fills the frame, the hero in the middle."""
    n = len(a.cards)
    cols = max(3, round(math.sqrt(n * CARD * W / H)))
    rows = math.ceil(n / cols)
    h = int(min((W - 40) / cols * CARD, (H - 20) / rows)) - 14
    for i, path in enumerate(a.cards):
        row, col = divmod(i, cols)
        in_row = min(cols, n - row * cols)
        x = W / 2 + (col - (in_row - 1) / 2) * (W - 40) / cols
        place(c, card(path, h), x, H / 2 + (row - (rows - 1) / 2) * (h + 14), 0)
    c.alpha_composite(Image.new('RGBA', c.size, (0, 0, 0, 95)))  # so the hero leads
    place(c, card(a.hero, 600, a.cutout), W / 2, H / 2, -4, glow=GOLD)


def climb(c, a):
    """Numbered dots on a line rising from red to green, the hero in the middle of the path."""
    def at(t):
        return 60 + t * (W - 120), 515 - 430 * t ** 1.7

    def hue(t):
        lo, hi, u = (RED, (240, 200, 60), t * 2) if t < 0.5 else ((240, 200, 60), GREEN, t * 2 - 1)
        return tuple(round(p + (q - p) * u) for p, q in zip(lo, hi))
    d = ImageDraw.Draw(c)
    for grow, color in ((16, INK), (10, None)):
        for i in range(601):
            x, y = at(i / 600)
            d.ellipse((x - grow, y - grow, x + grow, y + grow), fill=color or hue(i / 600))
    f = ImageFont.truetype(a.font, 44)
    for i in range(a.steps):
        x, y = at(i / (a.steps - 1))
        d.ellipse((x - 36, y - 36, x + 36, y + 36), fill=PAPER, outline=INK, width=5)
        l, t, r, b = f.getbbox(str(i + 1))
        d.text((x - (l + r) / 2, y - (t + b) / 2), str(i + 1), font=f, fill=INK)
    place(c, card(a.hero, 500, a.cutout), W * 0.47, 275, -4, glow=GOLD)
    if a.line1:
        low_line(c, a)


# layout: (function, card counts allowed, flags it cannot do without)
LAYOUTS = {
    'house': (house, range(1, 5), ['hero']),
    'panels': (panels, range(2, 4), []),
    'number': (number, range(0, 1), ['hero', 'line1']),
    'banner': (banner, range(1, 7), []),
    'sandwich': (sandwich, range(2, 3), ['line1']),
    'pile': (pile, range(1, 13), []),
    'grid': (grid, range(8, 41), ['hero']),
    'climb': (climb, range(0, 1), ['hero']),
}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--layout', required=True, choices=LAYOUTS)
    p.add_argument('--bg', required=True)
    p.add_argument('--hero', help='the main card (house, number, pile, grid, climb)')
    p.add_argument('--cards', nargs='+', default=[], help='the other cards, left to right')
    p.add_argument('--cutout', action='store_true', help='the hero (sandwich: both cards) is a transparent PNG of a person')
    p.add_argument('--art', action='store_true', help='panels, banner: fill the frame with the card illustration; a photo or chart is used whole')
    p.add_argument('--low', action='store_true', help='banner with --art: headline at the bottom')
    p.add_argument('--focus', nargs='+', type=float, help='with --art, per card: where its subject sits, 0 left to 1 right (default 0.5)')
    p.add_argument('--inks', nargs='+', choices=INKS, help='panels: one ink per panel, tinting the background')
    p.add_argument('--labels', nargs='+', default=[], help='panels: one label per panel, "" for none')
    p.add_argument('--line1', help='headline; the figure in number (a negative one as --line1=-12%%); one word per line in sandwich')
    p.add_argument('--line2', help='house only: second line, white')
    p.add_argument('--color', choices=COLORS, help='line1 color (default gold in house, white elsewhere)')
    p.add_argument('--box', help='one word of the text to put on red')
    p.add_argument('--sticker', help='a red tag of one or two words in a top corner')
    p.add_argument('--corner', choices=['left', 'right'], default='left', help='the sticker\'s corner')
    p.add_argument('--badge', help='an episode number on a small red square, top left')
    p.add_argument('--icons', nargs='+', help='banner: one transparent PNG per card, standing on its top edge')
    p.add_argument('--arrow', nargs=4, type=int, metavar=('X1', 'Y1', 'X2', 'Y2'), help='a red marker arrow, tail to tip')
    p.add_argument('--arrow-word', help='one word at the arrow\'s tail')
    p.add_argument('--steps', type=int, default=6, help='climb: how many dots, 5 to 8')
    p.add_argument('--font', help='a font file; needed with any text')
    p.add_argument('--out', default='thumbnail.png')
    a = p.parse_args()

    draw, counts, needs = LAYOUTS[a.layout]
    n = len(a.cards)
    if n not in counts:
        p.error(f'{a.layout} takes {counts[0]} to {counts[-1]} --cards, got {n}')
    for flag in needs:
        if not getattr(a, flag):
            p.error(f'{a.layout} needs --{flag}')
    if (a.line1 or a.line2 or any(a.labels) or a.sticker or a.badge or a.arrow_word or a.layout == 'climb') and not a.font:
        p.error('--font is required with text')
    for flag in ('labels', 'inks', 'focus', 'icons'):
        if getattr(a, flag) and len(getattr(a, flag)) != n:
            p.error(f'--{flag} needs one value per card')
    if a.box and a.box not in ' '.join([a.line1 or '', a.line2 or '', *a.labels]).split():
        p.error(f'--box "{a.box}" is not a word of the text')
    if a.low and not (a.layout == 'banner' and a.art and a.line1):
        p.error('--low is for banner with --art and --line1')
    if a.layout == 'banner' and a.art and n != 1:
        p.error('banner --art takes one card')
    if a.icons and (a.layout != 'banner' or a.art):
        p.error('--icons is for banner without --art')
    if a.badge and a.sticker and a.corner == 'left':
        p.error('--badge takes the top left: use --corner right for the sticker')
    if not 5 <= a.steps <= 8:
        p.error('--steps is 5 to 8')
    a.focus = a.focus or [0.5] * n
    a.color = a.color or ('gold' if a.layout == 'house' else 'white')

    c = ImageOps.fit(Image.open(a.bg).convert('RGB'), (W, H), Image.LANCZOS).convert('RGBA')
    draw(c, a)
    if a.arrow:
        arrow(c, *a.arrow, a.arrow_word, a.font)
    if a.sticker:
        sticker(c, a.sticker, a.font, a.corner)
    if a.badge:
        badge(c, a.badge, a.font)
    c.convert('RGB').save(a.out)

    ImageDraw.Draw(c).rounded_rectangle((BADGE[0], BADGE[1], W - 16, H - 16), radius=10, fill=(0, 0, 0))
    ImageDraw.Draw(c).text((1194, 672), '23:06', font=ImageFont.load_default(42), fill=(255, 255, 255), anchor='mm')
    small = Path(a.out).with_suffix('.small.png')
    preview = Image.new('RGB', (460, 180), (255, 255, 255))
    preview.paste(c.convert('RGB').resize((320, 180), Image.LANCZOS), (0, 0))
    preview.paste(c.convert('RGB').resize((120, 68), Image.LANCZOS), (330, 56))
    preview.save(small)
    print(a.out, small)


if __name__ == '__main__':
    main()
