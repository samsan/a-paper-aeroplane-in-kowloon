#!/usr/bin/env python3
"""Packs the files of fetch_assets.sh for the page: materials (albedo; normal xy + roughness), leaf cards, sky.

usage: pack_assets.py DOWNLOADS assets
"""
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw

src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
SIZE = 1024
# name, source, how much of the source's own colour to keep (the rest comes from the tint in the shader), metres per tile
LAYERS = [
  ('plaster', 'white_plaster_rough_01', .3, 1.6), ('render', 'plastered_wall_04', .35, 3.2), ('concrete', 'concrete_wall_008', .4, 2.7),
  ('dirty', 'dirty_concrete', .5, 3), ('cracked', 'cracked_concrete_wall', .4, 1.6), ('rust', 'rusty_metal_02', 1, 1.2),
  ('corrugated', 'worn_corrugated_iron', .6, 1.8), ('shutter', 'painted_metal_shutter', .3, 2), ('brick', 'brick_wall_10', .25, 1.9),
  ('rooftile', 'grey_roof_tiles', .5, 3), ('asphalt', 'asphalt_02', .6, 3), ('pavement', 'concrete_pavement', .6, 1.8),
  ('granite', 'granite_tile', .6, 2.3), ('grass', 'leafy_grass', 1, 2), ('path', 'grass_path_2', 1, 1.6), ('bark', 'japanese_camphor_bark', .7, 1.8),
  ('shotcrete', 'concrete_layers', .4, 3), ('jungle', 'forest_leaves_03', 1, 2.3)]
lin = lambda v: np.where(v <= .04045, v/12.92, ((v+.055)/1.055)**2.4)
srgb = lambda v: np.where(v <= .0031308, v*12.92, 1.055*np.clip(v, 0, None)**(1/2.4)-.055)
load = lambda name: np.asarray(Image.open(f'{src}/{name}.jpg').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), np.float32)/255
def blur(m, r):              # shrink and enlarge: Pillow's own blur does not take float images
    i = Image.fromarray(m.astype(np.float32)); return np.asarray(i.resize((m.shape[1]//r, m.shape[0]//r), Image.BOX).resize(i.size, Image.BICUBIC))
save = lambda a, name, q: Image.fromarray((np.clip(a, 0, 1)*255+.5).astype('uint8')).save(f'{out}/{name}', quality=q, subsampling=0)

for name, file, keep, metres in LAYERS:
    a, n, arm = lin(load(file+'_diff')), load(file+'_nor_gl'), load(file+'_arm')
    a = a*(.45+.55*arm[..., :1])
    grey = a @ np.array([.2126, .7152, .0722], np.float32)
    a = a*keep+grey[..., None]*(1-keep)
    if keep < 1: a = a/a.mean()*.4           # tintable: mean 0.4 whatever the source
    save(srgb(np.clip(a, 0, 1)), name+'.a.jpg', 88)
    save(np.dstack([n[..., 0], n[..., 1], arm[..., 1]]), name+'.n.jpg', 92)
json.dump([{'name': n, 'metres': m} for n, _, _, m in LAYERS], open(out+'/layers.json', 'w'))

def twig(atlas):             # the ficus source has eight single leaves: grow a twig with them
    alpha, single = np.asarray(atlas)[..., 3] > 128, []
    for y0, y1 in ((0, 512), (512, 1024)):
        on = np.flatnonzero(alpha[y0:y1].sum(0) > 12)
        for run in np.split(on, np.flatnonzero(np.diff(on) > 4)+1):
            ys = np.flatnonzero(alpha[y0:y1, run[0]:run[-1]+1].sum(1) > 6)
            if len(run) > 60: single.append(atlas.crop((run[0]-3, y0+ys[0]-3, run[-1]+4, y0+ys[-1]+4)))
    rng = random.Random(4); card = Image.new('RGBA', (SIZE, SIZE), (74, 88, 34, 0)); draw = ImageDraw.Draw(card); ends = []
    def branch(x, y, angle, length, width):
        for k in range(8):
            nx, ny = x+math.sin(angle)*length/8, y-math.cos(angle)*length/8
            draw.line([(x, y), (nx, ny)], fill=(92, 80, 58, 255), width=width)
            x, y = nx, ny; angle += rng.uniform(-.12, .12); ends.append((x, y, angle+rng.choice((-1, 1))*rng.uniform(.5, 1.1)))
            if width > 5 and k in (1, 2, 4, 5, 6): branch(x, y, angle+(1 if k % 2 else -1)*rng.uniform(.6, 1), length*.5, 4)
        ends.append((x, y, angle))
    branch(512, 1010, 0, 780, 9); rng.shuffle(ends)
    for x, y, angle in ends:
        l = rng.choice(single); k = rng.uniform(.38, .55); l = l.resize((int(l.width*k), int(l.height*k)), Image.LANCZOS)
        side = 2*l.height; tile = Image.new('RGBA', (side, side), (74, 88, 34, 0)); tile.paste(l, ((side-l.width)//2, 0))   # stalk at the centre
        tile = tile.rotate(-math.degrees(angle), Image.BICUBIC); dark = rng.uniform(.7, 1.1)
        tile = Image.merge('RGBA', [c.point(lambda v: min(255, int(v*dark))) for c in tile.split()[:3]]+[tile.split()[3]])
        card.paste(tile, (int(x-side/2), int(y-side/2)), tile)
    return card

for name in ('jacaranda', 'ficus'):          # leaves: spread the colour under the transparent parts, so edges do not go dark
    rgb = Image.open(f'{src}/{name}_diff.jpg').convert('RGB'); al = Image.open(f'{src}/{name}_alpha.jpg').convert('L')
    acc = np.asarray(rgb, np.float32); w = (np.asarray(al, np.float32)/255 > .5).astype(np.float32)
    best, have = acc*w[..., None], w.copy()
    for r in (4, 16, 64, 256):
        b = np.dstack([blur(acc[..., c]*w, r) for c in range(3)]); k = blur(w, r); m = (have < .5) & (k > 1e-3)
        best[m] = (b/np.maximum(k, 1e-3)[..., None])[m]; have[m] = 1
    best[have < .5] = (acc*w[..., None]).sum((0, 1))/w.sum()
    leaf = Image.fromarray(np.dstack([np.clip(best, 0, 255), np.asarray(al)]).astype('uint8'), 'RGBA')
    (twig(leaf) if name == 'ficus' else leaf).save(f'{out}/{name}.webp', quality=90, exact=True)

def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n')+2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); i = j+1; img = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        assert d[i] == 2 and d[i+1] == 2; i += 4
        for c in range(4):
            x = 0
            while x < w:
                k = d[i]; i += 1
                if k > 128: img[y, c, x:x+k-128] = d[i]; i += 1; x += k-128
                else: img[y, c, x:x+k] = np.frombuffer(d, np.uint8, k, i); i += k; x += k
    img = img.transpose(0, 2, 1).astype(np.float32)
    return img[..., :3]*np.exp2(img[..., 3:]-136)

# Sky: turn the sun to the middle, lower it to the elevation of the scene's sun, cut the disc off (the shader draws its own).
ELEVATION = 27.7
sky = read_hdr(src+'/sky.hdr'); h, w = sky.shape[:2]; lum = sky.sum(2)
sy, sx = np.unravel_index(np.argmax(blur(lum, 4)), lum.shape)
el = 90-(sy+.5)/h*180; print('sun in the HDR: elevation %.1f, peak %.0f, median sky %.2f' % (el, lum.max(), np.median(lum[:h//2])))
sky = np.roll(sky, w//2-sx, 1)
H = h//2; want = 90-(np.arange(H)+.5)/H*90                                     # elevation of each output row
row = (90-np.interp(want, [0, ELEVATION, 90], [0, el, 90]))/180*h-.5
y0 = np.clip(row.astype(int), 0, h-2); f = (row-y0)[:, None, None]; sky = sky[y0]*(1-f)+sky[y0+1]*f
cos = np.sin(np.radians(want))*np.cos(np.radians(want))[:]; weight = (cos*(np.pi/2/H)*(2*np.pi/w))[:, None, None]
sky = np.minimum(sky, np.median(sky)*14)
irr = (sky*weight).sum((0, 1)); sky /= irr @ np.array([.2126, .7152, .0722]); print('irradiance of the sky, rgb', (sky*weight).sum((0, 1)).round(2), 'max', sky.max().round(2))
TOP = 3.0; dither = np.random.default_rng(1).uniform(-.8, .8, sky.shape)/255
save((np.clip(sky/TOP, 0, 1))**.25+dither, 'sky.jpg', 96)
small = sky.reshape(8, H//8, 32, w//32, 3).mean((1, 3)); json.dump({'top': TOP, 'elevation': ELEVATION, 'low': small.round(3).tolist()}, open(out+'/sky.json', 'w'))
