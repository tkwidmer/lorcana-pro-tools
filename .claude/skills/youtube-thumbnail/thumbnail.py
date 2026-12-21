"""Composite a 1280x720 YouTube thumbnail: one hero card on the left with a
gold glow, up to four cards on the right, a two-line headline above them.

  python3 thumbnail.py --bg bg.png --hero promo.webp --cards a.jpg b.jpg c.jpg \
      --line1 "TOP 32" --line2 "WITH MAX GOOF" --font Gagalin-Regular.otf --out thumbnail.png
"""
import argparse
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1280, 720
GOLD, PAPER = (214, 162, 74), (242, 241, 238)
RIGHT_X, RIGHT_W = 440, 810  # the band right of the hero: headline and side cards
CARD = 1.395  # card height / width


def card(img, h):
    """Resize to height h with the card's rounded corners cut out."""
    w = round(h * img.width / img.height)
    img = img.convert('RGB').resize((w * 2, h * 2), Image.LANCZOS)
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=int(img.width * 0.045), fill=255)
    img = img.convert('RGBA')
    img.putalpha(mask)
    return img.resize((w, h), Image.LANCZOS)


def place(canvas, img, cx, cy, angle, glow=None):
    """Paste a card centered on (cx, cy), tilted, over a drop shadow and an optional glow."""
    r = img.rotate(angle, expand=True, resample=Image.BICUBIC)
    x, y = cx - r.width // 2, cy - r.height // 2
    pad = 80
    alpha = Image.new('L', (r.width + pad * 2, r.height + pad * 2), 0)
    alpha.paste(r.getchannel('A'), (pad, pad))
    if glow:
        layer = Image.new('RGBA', alpha.size, glow + (0,))
        layer.putalpha(alpha.filter(ImageFilter.GaussianBlur(34)).point(lambda v: min(255, int(v * 1.25))))
        canvas.alpha_composite(layer, (x - pad, y - pad))
    shadow = Image.new('RGBA', alpha.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(v * 0.75)))
    canvas.alpha_composite(shadow, (x - pad + 10, y - pad + 16))
    canvas.alpha_composite(r, (x, y))


def headline(canvas, txt, font_path, top, max_size, fill):
    """One centered line in the right band, shrunk until it fits. Returns its bottom."""
    d = ImageDraw.Draw(canvas)
    size = max_size
    while d.textlength(txt, font=ImageFont.truetype(font_path, size)) > RIGHT_W - 40:
        size -= 4
    f = ImageFont.truetype(font_path, size)
    cx = RIGHT_X + RIGHT_W // 2
    d.text((cx + 5, top + 7), txt, font=f, fill=(0, 0, 0), anchor='ma', stroke_width=10, stroke_fill=(0, 0, 0))
    d.text((cx, top), txt, font=f, fill=fill, anchor='ma', stroke_width=10, stroke_fill=(16, 16, 20))
    return top + int(size * 0.94)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--bg', required=True)
    p.add_argument('--hero', required=True)
    p.add_argument('--cards', nargs='+', required=True, help='1 to 4 card images, left to right')
    p.add_argument('--line1', help='headline, gold')
    p.add_argument('--line2', help='second headline line, white')
    p.add_argument('--font', help='Gagalin-Regular.otf; needed with a headline')
    p.add_argument('--out', default='thumbnail.png')
    a = p.parse_args()
    if len(a.cards) > 4:
        p.error('at most 4 side cards')
    if (a.line1 or a.line2) and not a.font:
        p.error('--font is required with a headline')

    c = Image.open(a.bg).convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')

    top = 18
    if a.line1:
        top = headline(c, a.line1, a.font, top, 150, GOLD)
    if a.line2:
        top = headline(c, a.line2, a.font, top, 96, PAPER)

    n = len(a.cards)
    w = min(267, (RIGHT_W + 8 * (n - 1)) // n, int((H - top - 70) / CARD))
    h = int(w * CARD)
    step = min(w - 7, (RIGHT_W - w) // max(1, n - 1))
    x0 = RIGHT_X + (RIGHT_W - (w + step * (n - 1))) // 2 + w // 2
    cy = (top + 30 + H - 20) // 2
    for i, path in enumerate(a.cards):
        angle = -3 + 8 * i / max(1, n - 1) if n > 1 else 0
        place(c, card(Image.open(path), h), x0 + i * step, cy + (-12 if i % 2 else 6), angle)

    place(c, card(Image.open(a.hero), 560), 222, 360, -5, glow=GOLD)
    c.convert('RGB').save(a.out)
    print(a.out)


if __name__ == '__main__':
    main()
