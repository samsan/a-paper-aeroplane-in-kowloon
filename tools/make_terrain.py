#!/usr/bin/env python3
"""Cut the ground out of the Lands Department's 5 m Digital Terrain Model (HK 1980 grid).

usage: make_terrain.py Whole_HK_DTM_5m.zip data/
Writes terrain.json (layout) and terrain.bin (int16 decimetres: near grid, then far grid).
"""
import io, json, math, sys, zipfile
import numpy as np

def hk80(lat, lon):
    """WGS84 -> HK 1980 grid (transverse Mercator, International 1924 ellipsoid), about 1 m accurate."""
    la, lo = math.radians(lat - 5.5/3600 * -1), math.radians(lon - 8.8/3600)
    a, f = 6378388.0, 1/297.0
    e2 = 2*f - f*f; ep = e2/(1-e2)
    la0, lo0 = math.radians(22 + 18/60 + 43.68/3600), math.radians(114 + 10/60 + 42.80/3600)
    def M(p): return a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p - (3*e2/8+3*e2**2/32+45*e2**3/1024)*math.sin(2*p)
                        + (15*e2**2/256+45*e2**3/1024)*math.sin(4*p) - (35*e2**3/3072)*math.sin(6*p))
    N = a/math.sqrt(1-e2*math.sin(la)**2); T = math.tan(la)**2; C = ep*math.cos(la)**2; A = (lo-lo0)*math.cos(la)
    e = 836694.05 + N*(A+(1-T+C)*A**3/6)
    n = 819069.80 + M(la)-M(la0) + N*math.tan(la)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24)
    return e, n

def world_to_latlon(x, z):      # inverse of fromEN/geo in src/collision.js
    a, b = x-(27.55), z-(65.83)
    return 22.33182 + (a*0.45760+b*(-0.88916))/110740, 114.19082 + (a*0.88916+b*(0.45760))/102972

src, out = sys.argv[1:3]
with zipfile.ZipFile(src) as z, z.open(z.namelist()[0]) as f:
    f = io.TextIOWrapper(f, 'ascii')
    head = {}
    for _ in range(6):
        k, v = f.readline().split(); head[k.lower()] = float(v)
    nc, nr, cell = int(head['ncols']), int(head['nrows']), head['cellsize']
    x0 = head.get('xllcorner', head.get('xllcenter', 0) - cell/2); y0 = head.get('yllcorner', head.get('yllcenter', 0) - cell/2)
    ce, cn = hk80(*world_to_latlon(0, 0)); R = 6500
    r0, r1 = int(nr-(cn+R-y0)/cell), int(nr-(cn-R-y0)/cell)
    c0, c1 = int((ce-R-x0)/cell), int((ce+R-x0)/cell)
    rows = []
    for i, line in enumerate(f):
        if i >= r1: break
        if i >= r0: rows.append(np.array(line.split()[c0:c1], dtype=np.float32))
H = np.array(rows); H[H < -50] = 0

def sample(x, z):
    e, n = hk80(*world_to_latlon(x, z))
    u, v = (e-x0)/cell-0.5-c0, (nr-(n-y0)/cell)-0.5-r0
    i, j = int(v), int(u); fv, fu = v-i, u-j
    if not (0 <= i < H.shape[0]-1 and 0 <= j < H.shape[1]-1): return 0.0
    return float((H[i, j]*(1-fu)+H[i, j+1]*fu)*(1-fv) + (H[i+1, j]*(1-fu)+H[i+1, j+1]*fu)*fv)

def grid(x0, z0, step, nx, nz): return np.array([[sample(x0+i*step, z0+j*step) for i in range(nx)] for j in range(nz)])

if __name__ == '__main__':
    print('city, rows north to south, columns west to east')
    for z in (-105, -75, -45, -15, 15, 45, 75, 105, 150, 200): print('%5d' % z, [round(sample(x, z), 1) for x in (-150, -100, -50, 0, 50, 100, 150)])
    near = dict(x=-400, z=-400, step=5, nx=161, nz=161)
    far = dict(x=-5000, z=-5000, step=50, nx=201, nz=201)
    parts = [grid(g['x'], g['z'], g['step'], g['nx'], g['nz']) for g in (near, far)]
    # The model has 1 m steps here and shows today's park; smooth it to the slope that shaped the alleys.
    k = np.exp(-(np.arange(-5, 6)*near['step']/9.0)**2/2); k /= k.sum()
    soft = np.pad(parts[0], 5, mode='edge')
    soft = np.apply_along_axis(lambda r: np.convolve(r, k, 'valid'), 1, soft); soft = np.apply_along_axis(lambda r: np.convolve(r, k, 'valid'), 0, soft)
    X, Z = np.meshgrid(near['x']+np.arange(near['nx'])*near['step'], near['z']+np.arange(near['nz'])*near['step'])
    w = np.clip((170-np.hypot(X*.85, Z))/50, 0, 1); parts[0] = parts[0]*(1-w) + soft*w
    (np.concatenate([np.round(p*10).astype('<i2').ravel() for p in parts])).tofile(out+'/terrain.bin')
    json.dump({'source': 'Lands Department, HKSAR: Digital Terrain Model 5 m', 'near': near, 'far': far}, open(out+'/terrain.json', 'w'))
    print('near min/max', parts[0].min(), parts[0].max(), '| far max', parts[1].max())
