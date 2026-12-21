#!/usr/bin/env python3
"""Diff Nathan Trippe's Coconut print sheet against public/coconut-cards/.

    python3 .claude/skills/add-coconut-card/sync.py <out dir> [--write]

Run from the repo root. Needs curl, PyMuPDF and Pillow. Prints one line per
card on the sheet: same, CHANGED or NEW. For each CHANGED card it saves
<out dir>/<id>.png, the old rules text above the new; for each NEW card,
<out dir>/new-<number>.jpg, the whole face. Read those, then fix the data.
--write copies the CHANGED faces into public/coconut-cards/ byte for byte.

The sheet lays its fronts out in duels.ink number order, so front N is the
card whose duelsId is coconut-0NN. "art diff" compares the top halves: near 0
means only the text moved, higher means the art was re-cropped or redrawn, so
open the saved face and check it is still that card.
"""
import re
import subprocess
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageChops, ImageStat

SHEET_ID = '1TC5eWv1M1cAjm__xZQTJHnWWFz5ljduM'  # coconut-lorcana-long-edge.pdf
FACES = Path('public/coconut-cards')

args = [a for a in sys.argv[1:] if a != '--write']
write = '--write' in sys.argv
if len(args) != 1:
    sys.exit(__doc__)
out = Path(args[0])
out.mkdir(parents=True, exist_ok=True)

source = Path('src/lib/coconutCards.js').read_text()
ids = {int(n): card_id for card_id, n in
       re.findall(r"id: '([^']+)',.*?duelsId: 'coconut-(\d+)'", source, re.S)}

pdf = out / 'sheet.pdf'
subprocess.run(['curl', '-sSfL', '-o', str(pdf),
                f'https://drive.usercontent.google.com/download?id={SHEET_ID}&export=download&confirm=t'],
               check=True)
doc = pymupdf.open(pdf)

fronts = []
for page in doc:
    infos = page.get_image_info(xrefs=True)
    if len({i['xref'] for i in infos}) == 1:
        continue  # a back page repeats one shared image
    infos.sort(key=lambda i: (round(i['bbox'][1]), i['bbox'][0]))
    fronts += [doc.extract_image(i['xref'])['image'] for i in infos]


def art(image):
    # The top half of a face: art only, no rules text.
    w, h = image.size
    return image.crop((0, 0, w, h // 2)).resize((160, 112))


def text_band(image):
    w, h = image.size
    return image.crop((int(w * 0.04), int(h * 0.60), int(w * 0.96), int(h * 0.90)))


for number, data in enumerate(fronts, start=1):
    card_id = ids.get(number)
    if card_id is None:
        (out / f'new-{number:02d}.jpg').write_bytes(data)
        print(f'{number:02d} NEW      {out}/new-{number:02d}.jpg')
        continue
    face = FACES / f'{card_id}.jpg'
    if face.read_bytes() == data:
        print(f'{number:02d} same     {card_id}')
        continue
    new_path = out / f'{card_id}.jpg'
    new_path.write_bytes(data)
    old, new = Image.open(face).convert('RGB'), Image.open(new_path).convert('RGB')
    diff = ImageStat.Stat(ImageChops.difference(art(old), art(new)).convert('L')).mean[0]
    bands = [text_band(old.resize(new.size)), text_band(new)]
    pair = Image.new('RGB', (bands[0].width, bands[0].height * 2 + 6), 'red')
    pair.paste(bands[0], (0, 0))
    pair.paste(bands[1], (0, bands[0].height + 6))
    pair.save(out / f'{card_id}.png')
    print(f'{number:02d} CHANGED  {card_id}  art diff {diff:.1f}  {out}/{card_id}.png')
    if write:
        face.write_bytes(data)
