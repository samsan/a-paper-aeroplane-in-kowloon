#!/usr/bin/env python3
"""Trace the 1980s plan of the Kowloon Walled City into data/plan.json (metres).

usage: trace_plan.py PLAN.jpg OUT.json [OVERLAY.png]

PLAN.jpg is Wikimedia Commons "Streets_in_Kowloon_Walled_City.jpg" (CC BY-SA 4.0), 2337x1525.
World frame: +x = plan right (about ENE), +z = plan down (about SSE), origin at plan pixel ORIGIN.
"""
import json, random, sys
from collections import Counter, deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PX_PER_M = 8.561         # fitted with the 1989 aerial photograph and OpenStreetMap (see SOURCES.md)
ORIGIN = (1085, 690)     # plan pixel at world (0, 0)
VIEW = 2337 / 1800       # polygons below were digitised on an 1800 px wide view
HALF = 2                 # work at half resolution
M = HALF / PX_PER_M      # metres per working pixel

# Outer edge of the buildings, clockwise from the north-west corner.
ENVELOPE = [(133,130),(190,140),(240,147),(330,167),(410,183),(520,197),(590,207),(700,209),(780,205),
  (860,190),(985,158),(1090,128),(1165,108),(1240,90),(1280,75),(1365,53),(1385,64),(1422,108),(1446,205),
  (1457,268),(1418,277),(1425,330),(1436,338),(1464,344),(1486,470),(1490,550),(1500,580),(1508,655),
  (1535,665),(1560,750),(1550,790),(1570,915),(1570,985),(1470,995),(1380,1000),(1200,985),(1000,975),
  (830,985),(720,1000),(610,1010),(580,995),(470,990),(250,975),(175,955),(175,935),(200,930),(195,900),
  (160,810),(150,750),(140,700),(130,690),(130,590),(128,465),(113,462),(115,365),(120,300),(90,300),
  (90,253),(110,250)]
# The yamen compound: the one large opening in the city.
COMPOUND = [(806,372),(1038,410),(1030,560),(1018,640),(1000,798),(772,752),(790,690),(838,475),(800,440)]
# Low buildings inside it: name, storeys, polygon.
LOW = [
  ("youth-centre", 2, [(822,378),(1034,418),(1026,466),(812,428)]),
  ("yamen-west",   1, [(868,456),(915,465),(858,716),(810,705)]),
  ("yamen-rear",   1, [(925,474),(1012,492),(1005,534),(916,514)]),
  ("yamen-middle", 1, [(914,556),(999,574),(990,612),(906,595)]),
  ("yamen-front",  1, [(890,612),(942,622),(914,727),(866,716)]),
  ("yamen-east",   1, [(974,627),(1002,632),(974,744),(946,737)]),
]
SCHOOL = [(750,455),(838,475),(785,713),(700,697)]   # Lung Chun Free School building
TEMPLE = [(1080,256),(1128,246),(1146,330),(1090,342)]   # Tin Hau temple
# Centre lines of the named streets.
STREETS = {
  "Lo Yan Street":    [(985,158),(1008,250),(1046,372),(1046,440),(1043,560),(1030,690),(1007,815),(985,905),(964,912),(960,975)],
  "Kwong Ming Street":[(1243,92),(1258,150),(1265,280),(1290,430),(1312,560),(1325,650),(1330,760),(1332,870)],
  "Lung Shing Road":  [(1350,62),(1386,130),(1395,230),(1425,360),(1455,480),(1475,600),(1492,720),(1492,860),(1500,930),(1483,985)],
  "Tai Chang Street": [(376,242),(480,250),(585,258),(600,300),(560,350),(552,460),(525,540),(495,610),(500,690),(492,760),(475,880),(467,990)],
  "Lung Chun Road":   [(205,680),(300,688),(400,718),(505,738),(620,758),(720,775),(820,778),(920,800),(1010,818),(1120,836),(1220,842),(1310,860)],
  "Sai Shing Road":   [(186,142),(178,215),(150,255),(147,350),(170,365),(172,580),(172,690),(205,700),(212,805),(248,815),(246,930)],
}

def px(poly): return [(x*VIEW, y*VIEW) for x, y in poly]
def world(x, y): return (round((x-ORIGIN[0])/PX_PER_M, 2), round((y-ORIGIN[1])/PX_PER_M, 2))

src, out = sys.argv[1:3]
im = Image.open(src).convert('RGB')
assert im.size == (2337, 1525), im.size
W, H = im.size[0]//HALF, im.size[1]//HALF

def mask(poly):
    m = Image.new('1', (W, H)); ImageDraw.Draw(m).polygon([(x/HALF, y/HALF) for x, y in px(poly)], fill=1)
    return np.array(m)
def down(m, how): return getattr(m[:H*HALF, :W*HALF].reshape(H, HALF, W, HALF), how)(axis=(1, 3))
def morph(m, *ops):
    i = Image.fromarray((m*255).astype('uint8'))
    for kind, size in ops: i = i.filter((ImageFilter.MaxFilter if kind == '+' else ImageFilter.MinFilter)(size))
    return np.array(i) > 0

# --- colour segmentation -------------------------------------------------------------------------
hue, sat, val = np.moveaxis(np.array(im.convert('HSV')).astype(int), -1, 0)
grey = im.convert('L')
lum, lum_bg = np.array(grey).astype(int), np.array(grey.filter(ImageFilter.GaussianBlur(18))).astype(int)
purple = (hue >= 218) & (hue <= 244) & (sat >= 50) & (sat <= 125) & (val >= 85)
alley = down(morph(purple, ('+',9), ('-',9), ('-',7), ('+',7)), 'any')
streets = Image.new('1', (W, H))      # lettering hides the purple in places, but the named streets are known to be open
for line in STREETS.values():
    ImageDraw.Draw(streets).line([(x/HALF, y/HALF) for x, y in px(line)], fill=1, width=round(1.7/M), joint='curve')
alley |= np.array(streets)
red = ((hue < 12) | (hue > 246)) & (sat > 110)
ink = (lum < lum_bg-28) & (lum < 165) & ~red & ~((hue >= 215) & (hue <= 246) & (sat >= 45))
ink = down(morph(ink, ('+',7), ('-',5)), 'any')

# --- lots: regions enclosed by the drawn lines ---------------------------------------------------
inside, compound, school, temple = mask(ENVELOPE), mask(COMPOUND), mask(SCHOOL), mask(TEMPLE)
land = inside & ~alley & (~compound | school)
N4 = ((1,0),(-1,0),(0,1),(0,-1))

def components(free):
    lab, n = np.zeros((H, W), int), 0
    for y, x in zip(*np.nonzero(free)):
        if lab[y, x]: continue
        n += 1; lab[y, x] = n; q = deque([(y, x)])
        while q:
            a, b = q.popleft()
            for da, db in N4:
                u, v = a+da, b+db
                if 0 <= u < H and 0 <= v < W and free[u, v] and not lab[u, v]: lab[u, v] = n; q.append((u, v))
    return lab, n

def grow(lab, allowed, steps=10**9):
    """Spread labels into `allowed` unlabelled pixels, nearest first."""
    q = deque((y, x, 0) for y, x in zip(*np.nonzero(lab)))
    while q:
        a, b, d = q.popleft()
        if d >= steps: continue
        for da, db in N4:
            u, v = a+da, b+db
            if 0 <= u < H and 0 <= v < W and allowed[u, v] and not lab[u, v]: lab[u, v] = lab[a, b]; q.append((u, v, d+1))
    return lab

raw, n = components(land & ~ink & ~school & ~temple)
core = morph(land & ~ink, ('-', 7))                       # a lot must be at least ~1.6 m wide
size, keep = np.bincount(raw.ravel(), minlength=n+1)*M*M, np.bincount(raw[core], minlength=n+1) > 0
seeds = np.where((raw > 0) & keep[raw] & (size[raw] >= 10), raw, 0)
seeds[school], seeds[temple] = n+1, n+2
SCHOOL_ID, TEMPLE_ID = n+1, n+2
lab = grow(seeds, land)

# split over-large regions (their dividing lines were dashed or hidden by lettering)
rng = random.Random(1987)
next_id = n+3
todo = [i for i in np.unique(lab) if i and i not in (SCHOOL_ID, TEMPLE_ID)]
while todo:
    i = todo.pop(); ys, xs = np.nonzero(lab == i); area = len(ys)*M*M
    if area <= rng.uniform(75, 125): continue
    pts = np.stack([xs, ys], 1).astype(float); pts -= pts.mean(0)
    axis = np.linalg.eigh(np.cov(pts.T))[1][:, 1]
    t = pts @ axis; cut = np.quantile(t, rng.uniform(.42, .58))
    half = np.zeros((H, W), bool); half[ys[t > cut], xs[t > cut]] = True
    lab[half] = next_id; todo += [i, next_id]; next_id += 1
# keep one connected piece per lot; hand leftovers to their neighbours
for i in np.unique(lab)[1:]:
    part, k = components(lab == i)
    if k > 1:
        counts = np.bincount(part.ravel())[1:]
        lab[(part > 0) & (part != 1+counts.argmax())] = 0
lab = grow(lab, land)

# upper floors: 0.45 m overhang everywhere, and narrow alleys are built over completely
wide = morph(alley, ('-', 7), ('+', 9))
upper = grow(lab.copy(), ~(compound & ~school) & ~inside | alley & ~wide, 6)
upper = grow(upper, ~(compound & ~school), 2)
upper[(compound & ~school)] = 0

# --- polygons --------------------------------------------------------------------------------------
def outline(m):
    """Largest boundary loop of a pixel set, as corner points in working pixels."""
    nxt = {}
    ys, xs = np.nonzero(m)
    inm = set(zip(ys.tolist(), xs.tolist()))
    for y, x in inm:
        if (y-1, x) not in inm: nxt.setdefault((x, y), []).append((x+1, y))
        if (y, x+1) not in inm: nxt.setdefault((x+1, y), []).append((x+1, y+1))
        if (y+1, x) not in inm: nxt.setdefault((x+1, y+1), []).append((x, y+1))
        if (y, x-1) not in inm: nxt.setdefault((x, y+1), []).append((x, y))
    best = []
    while nxt:
        start = next(iter(nxt)); loop, p = [], start
        while p in nxt:
            q = nxt[p].pop()
            if not nxt[p]: del nxt[p]
            loop.append(p); p = q
            if p == start: break
        if len(loop) > len(best): best = loop
    return best

def simplify(pts, tol):
    def dp(a):
        if len(a) < 3: return a
        p, q = np.array(a[0], float), np.array(a[-1], float); d = q-p; L = np.hypot(*d) or 1
        v = np.array(a[1:-1], float)-p
        dist = np.abs(v[:, 0]*d[1]-v[:, 1]*d[0])/L
        k = int(dist.argmax())
        return [a[0], a[-1]] if dist[k] <= tol else dp(a[:k+2])[:-1] + dp(a[k+1:])
    far = max(range(len(pts)), key=lambda k: (pts[k][0]-pts[0][0])**2 + (pts[k][1]-pts[0][1])**2)
    return dp(pts[:far+1])[:-1] + dp(pts[far:]+[pts[0]])[:-1]

def square(pts):
    """Buildings have straight walls and square corners; the traced pixels have neither. Working pixels in and out."""
    P = [np.array(p, float) for p in pts]
    def cross(p, d, q, e):                                 # where two lines meet; None if nearly parallel
        k = d[0]*e[1]-d[1]*e[0]
        return None if abs(k) < .5*np.hypot(*d)*np.hypot(*e) else p + d*(((q-p)[0]*e[1]-(q-p)[1]*e[0])/k)
    skip = set()
    while len(P) > 4:                                      # short sides: a bevelled corner becomes a corner, a small step disappears
        n = len(P); order = sorted((np.hypot(*(P[(i+1) % n]-P[i])), i) for i in range(n))
        for l, i in order:
            if l > 1.9/M: return finish(P, cross)
            a, b, c, d = P[i-1], P[i], P[(i+1) % n], P[(i+2) % n]
            x = cross(a, b-a, d, c-d)
            if x is not None and np.hypot(*(x-b)) < 2.1/M and np.hypot(*(x-c)) < 2.1/M: new = x
            elif l < .9/M: new = (b+c)/2
            else: continue
            j = (i+1) % n; P[i] = new; P.pop(j); break
        else: break
    return finish(P, cross)

def finish(P, cross):
    n = len(P); E = [P[(i+1) % n]-P[i] for i in range(n)]; L = np.array([np.hypot(*e) for e in E]); A = np.array([np.arctan2(e[1], e[0]) for e in E])
    main = np.angle((L**2*np.exp(4j*A)).sum())/4           # main direction, modulo a quarter turn
    lines = []
    for i in range(n):
        off = (A[i]-main+np.pi/4) % (np.pi/2)-np.pi/4
        t = A[i]-off if abs(off) < np.radians(13) else A[i]
        lines.append((P[i]+E[i]/2, np.array([np.cos(t), np.sin(t)])))
    res = []
    for i in range(n):
        x = cross(*lines[i-1], *lines[i]); res.append(x if x is not None and np.hypot(*(x-P[i])) < .9/M else P[i])
    return [tuple(p) for p in res]

def covers(pts):
    d = Image.new('1', (W, H)); ImageDraw.Draw(d).polygon([(x-.5, y-.5) for x, y in pts], fill=1); return np.array(d)
squared = [0, 0]
def polygon(m, street=None):
    rough = simplify(outline(m), 0.35/M)
    if len(rough) >= 4:
        neat = square(simplify(outline(m), 0.5/M)); c = covers(neat); squared[1] += 1
        # never narrower alleys, and the same area within a few percent
        if len(neat) >= 4 and .88 < c.sum()/m.sum() < 1.14 and (street is None or (c & ~m & street).sum() <= 2): squared[0] += 1; rough = neat
    return [world(x*HALF, y*HALF) for x, y in rough]

# Storeys counted on the 1989 aerial photograph, from the street to the roof, for the lots on the outer fronts: x, z, storeys.
COUNTED = [(-103.3, -58.4, 6), (-106.5, -46.0, 8), (-108.8, -35.6, 8), (-105.8, -21.4, 6), (-105.8, -13.6, 8), (-104.4, -5.2, 7), (-104.4, 3.8, 7), (-104.6, 17.3, 10), (-97.9, 17.6, 10), (-101.3, 29.1, 10), (-100.1, 35.4, 6), (-99.3, 40.1, 10), (-96.0, 46.9, 10), (-14.3, 62.2, 13), (48.2, 62.2, 11), (30.8, 62.3, 8), (80.6, 62.5, 12), (25.7, 62.7, 9), (10.7, 62.8, 10), (21.9, 62.9, 9), (-96.2, 63.0, 7), (-90.6, 63.5, 10), (85.0, 63.6, 12), (58.7, 63.9, 11), (15.8, 63.9, 10), (91.7, 64.0, 12), (-4.8, 64.4, 10), (39.8, 65.0, 10), (-82.5, 65.1, 11), (-70.3, 65.2, 12), (63.0, 65.5, 13), (-11.2, 65.9, 11), (66.7, 65.9, 13), (4.5, 65.9, 11), (-61.3, 66.1, 12), (105.0, 66.6, 11), (-46.5, 66.8, 12), (-22.3, 67.0, 13), (-28.1, 67.2, 13), (89.2, 67.3, 12), (73.0, 67.4, 13), (-32.6, 69.3, 9)]

# Roofs read on the same photograph: the corners of the roof, projected through the known camera, fit this lot at this height.
ROOFS = [(37.4, -55.1, 7), (-27.4, -38.4, 9), (26.9, -25.2, 12), (-45.6, -15.4, 10), (37.3, -2.6, 9), (43.2, 8.9, 9), (-67.3, 13.2, 9), (-92.7, 18.5, 11), (-69.4, 32.4, 7), (-27.6, 40.4, 11), (-48.2, 41.6, 8), (30.5, 48.2, 9), (-40.7, 50.2, 11), (-93.9, 54.8, 10)]

# Everywhere else: the level of the roofs does not follow the ground. The measured inner roofs are 41 m above the datum on
# average, with a standard deviation of 4.5 m.
terrain = json.load(open(out.rsplit('/', 1)[0]+'/terrain.json'))['near']
heights = np.fromfile(out.rsplit('/', 1)[0]+'/terrain.bin', '<i2', terrain['nx']*terrain['nz']).reshape(terrain['nz'], terrain['nx'])/10
def ground(x, z): return heights[round((z-terrain['z'])/terrain['step']), round((x-terrain['x'])/terrain['step'])]

def storeys(x, z):
    if x > 63 and z < -41: return rng.randint(3, 5)     # low north-east corner
    if x > 86 and z < 25:  return rng.randint(3, 6)     # small shops on Tung Tsing Road
    roof = 41 + rng.choice((-7, -4.5, -2.5, -.5, .5, 2.5, 4.5, 7))
    return min(14, max(5, round((roof-ground(x, z))/2.8)))

# Snap the hand-drawn street lines to the middle of the alley.
front0 = lab > 0
front, room, d = front0, np.zeros((H, W)), 0
while d < 12:
    d += 1; room[~front] = d
    front = morph(front, ('+', 3))
def centred(line):
    pts, res = px(line), []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]+pts[-1:]):
        steps = max(1, round(np.hypot(x1-x0, y1-y0)/PX_PER_M/2.5))
        for t in np.arange(steps)/steps:
            x, y = int((x0+(x1-x0)*t)/HALF), int((y0+(y1-y0)*t)/HALF)
            near = [(room[v, u]-0.25*np.hypot(u-x, v-y), u, v) for v in range(y-9, y+10) for u in range(x-9, x+10)]
            _, u, v = max(near); res.append((u*HALF, v*HALF))
    return [world(*p) for p in res]

lots = []
for i in np.unique(lab)[1:]:
    m = lab == i
    g, u = polygon(m, (room > 2) & ~front0), polygon(upper == i)
    if len(g) < 3 or len(u) < 3: continue
    ys, xs = np.nonzero(m); cx, cz = world(xs.mean()*HALF, ys.mean()*HALF)
    area = len(ys)*M*M
    f, kind = storeys(cx, cz), 'block'
    if area < 22: f = max(3, f-3)
    f = next((n for mx, mz, n in COUNTED+ROOFS if np.hypot(mx-cx, mz-cz) < 1.5), f)
    if i == SCHOOL_ID: f, kind = 9, 'school'
    if i == TEMPLE_ID: f, kind, u = 1, 'temple', g
    lots.append({'kind': kind, 'floors': f, 'ground': g, 'upper': u})
for name, f, poly in LOW:
    g = [world(*p) for p in px(poly)]
    lots.append({'kind': name, 'floors': f, 'ground': g, 'upper': g})

json.dump({
  'source': 'Traced from Wikimedia Commons "Streets in Kowloon Walled City.jpg", CC BY-SA 4.0',
  'envelope': [world(*p) for p in px(ENVELOPE)],
  'compound': [world(*p) for p in px(COMPOUND)],
  'streets': {k: centred(v) for k, v in STREETS.items()},
  'lots': lots,
}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))

# --- report ------------------------------------------------------------------------------------------
e = np.array([world(*p) for p in px(ENVELOPE)])
print('lots', len(lots), '| extent %.0f x %.0f m' % tuple(np.ptp(e, axis=0)), '| built %.2f ha' % ((lab > 0).sum()*M*M/1e4),
      '| site %.2f ha' % (inside.sum()*M*M/1e4), '| alleys %.2f ha' % ((alley & inside).sum()*M*M/1e4))
print('lot area m2, percentiles 5/50/95:', np.percentile(np.bincount(lab.ravel())[np.unique(lab)[1:]]*M*M, [5, 50, 95]).round())
print('squared polygons: %d of %d' % tuple(squared))
print('storeys:', sorted(Counter(l['floors'] for l in lots).items()))
free = (lab == 0)
for name, line in STREETS.items():
    pts = px(line); blocked = total = 0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        for t in np.linspace(0, 1, 40):
            x, y = int((x0+(x1-x0)*t)/HALF), int((y0+(y1-y0)*t)/HALF); total += 1
            blocked += not free[max(0, y-4):y+5, max(0, x-4):x+5].any()
    print(f'  {name}: {blocked}/{total} samples blocked')
if len(sys.argv) > 3:
    col = np.random.default_rng(3).integers(60, 235, (lab.max()+1, 3)); col[0] = 255
    ov = np.array(im.resize((W, H)))*0.45 + col[lab]*0.55
    d = Image.fromarray(ov.astype('uint8')); dr = ImageDraw.Draw(d)
    for l in lots: dr.polygon([(round((x*PX_PER_M+ORIGIN[0])/HALF), round((z*PX_PER_M+ORIGIN[1])/HALF)) for x, z in l['ground']], outline=(0, 0, 0))
    for v in STREETS.values(): dr.line([(x/HALF, y/HALF) for x, y in px(v)], fill=(255, 0, 0), width=2)
    d.resize((1800, 1800*H//W)).save(sys.argv[3])
