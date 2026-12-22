"""Turns the renders from apartment.py into the web images. Usage: python pack.py RENDERS_DIR ASSETS_DIR"""
import json, sys
from PIL import Image, ImageChops, ImageFilter

src, out = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
def load(n):
    im = Image.open(f'{src}{n}.png').convert('RGBA'); a = im.getchannel('A')
    im.putalpha(a.point(lambda v: 0 if v < 10 else min(255, round((v - 10) * 255 / 245)))); return im  # drop the faint edge of the shadow plane

base = load('messy'); FW, FH = base.size
x0, y0, x1, y1 = base.getchannel('A').getbbox(); x0, y0, x1, y1 = max(0, x0 - 4), max(0, y0 - 4), min(FW, x1 + 4), min(FH, y1 + 4)
W, H = x1 - x0, y1 - y0; base = base.crop((x0, y0, x1, y1))
base.save(out + 'base.webp', quality=84, alpha_quality=90, method=6)
base.resize((800, round(800 * H / W)), Image.LANCZOS).save(out + 'base-small.webp', quality=82, method=6)
floors, geo = json.load(open(src + 'rooms.json')), {}
for key, name in dict(k='kitchen', b='bath', d='bedroom', l='living').items():
    im = load(key).crop((x0, y0, x1, y1)); mask = Image.new('L', (W, H), 0)
    for band in ImageChops.difference(im, base).split(): mask = ImageChops.lighter(mask, band)
    mask = mask.filter(ImageFilter.MedianFilter(5)).point(lambda v: 255 if v > 8 else 0)
    mask = mask.filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(1.2))
    box = mask.getbbox(); im.putalpha(ImageChops.multiply(im.getchannel('A'), mask)); im = im.crop(box)
    im.save(out + name + '.webp', quality=80, alpha_quality=85, method=6)
    geo[name] = dict(box=[round(v, 3) for v in (100 * box[0] / W, 100 * box[1] / H, 100 * (box[2] - box[0]) / W, 100 * (box[3] - box[1]) / H)],
                     floor=[[round(100 * (x * FW - x0) / W, 2), round(100 * (y * FH - y0) / H, 2)] for x, y in floors[key]])
json.dump(geo, open(out + 'geometry.json', 'w'), indent=1); print(W, H)
