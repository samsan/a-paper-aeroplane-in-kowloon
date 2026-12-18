#!/usr/bin/env python3
"""Camera of the 1989 aerial photograph, and what was measured with it -> data/survey.json (metres).

usage: survey.py data    (terrain.json, terrain.bin and plan.json must already be there)

The photograph itself is not needed: the pixel positions of the control points are written below.
"""
import json, math, sys
import numpy as np

out = sys.argv[1]
meta = json.load(open(out+'/terrain.json'))['near']
near = np.fromfile(out+'/terrain.bin', '<i2', meta['nx']*meta['nz']).reshape(meta['nz'], meta['nx'])/10
SIZE = (1942, 1466)

def ground(x, z):
    u, v = (x-meta['x'])/meta['step'], (z-meta['z'])/meta['step']
    i, j = int(v), int(u); a, b = v-i, u-j
    return float((near[i, j]*(1-b)+near[i, j+1]*b)*(1-a)+(near[i+1, j]*(1-b)+near[i+1, j+1]*b)*a)

def project(p, X):
    yaw, pitch, roll = p[3:6]
    f = np.array([math.sin(yaw)*math.cos(pitch), math.sin(pitch), -math.cos(yaw)*math.cos(pitch)])
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f); c, s = math.cos(roll), math.sin(roll)
    q = (np.atleast_2d(X)-p[:3]) @ np.array([c*r+s*u, -s*r+c*u, f]).T
    return np.stack([SIZE[0]/2+p[6]*q[:, 0]/q[:, 2], SIZE[1]/2-p[6]*q[:, 1]/q[:, 2]], 1)

# Control points, (x, z) on the ground <-> photo pixel: five corners of the city from the plan,
# seven corners of the Tung Tau Estate towers from OpenStreetMap. The towers still stand.
CONTROL = [((-100.2, 64.2), (882, 1319)), ((-113.1, -35.1), (234, 992)), ((-113.1, -42.2), (194, 970)), ((-106.6, -60.9), (128, 914)),
  ((111.4, 68.7), (1737, 692)), ((157.1, -39.5), (1325, 370)), ((171.0, -16.8), (1466, 379)), ((145.1, 28.1), (1624, 514)),
  ((160.6, 50.9), (1777, 526)), ((181.1, -81.9), (1208, 240)), ((165.1, -105.2), (1048, 236)), ((173.3, -100.8), (1095, 244))]
X = np.array([[x, ground(x, z), z] for (x, z), _ in CONTROL]); uv = np.array([c for _, c in CONTROL], float)

p = np.array([-434, 358, 318, .941, -.555, .048, 4350.]); step = np.array([1, 1, 1, .01, .01, .01, 10]); lam = 1e-2
res = lambda p: (project(p, X)-uv).ravel()
r = res(p)
for _ in range(300):        # Levenberg-Marquardt
    J = np.stack([(res(p+np.eye(7)[k]*step[k]*1e-2)-r)/1e-2 for k in range(7)], 1); A = J.T @ J
    q = p+np.linalg.solve(A+lam*np.diag(np.diag(A)), -J.T @ r)*step; rr = res(q)
    if rr @ rr < r @ r: p, r, lam = q, rr, lam*.4
    else: lam *= 3
    if lam > 1e9: break
metres = np.hypot(*r.reshape(-1, 2).T)*np.linalg.norm(p[:3])/p[6]
print('camera', p.round(3).tolist(), '\nerror at the control points, m:', metres.round(1).tolist(), 'mean', metres.mean().round(1))

# Traced on the photograph after projecting it onto the terrain with that camera.
FEATURES = {
  # centre, half size, axis angle, storeys: resettlement slabs north of Tung Tau Tsuen Road
  'slabs': [[-54, -86, 21.5, 6.6, -0.17], [-1.5, -90, 24.5, 6.6, -0.2], [51, -106, 26.5, 6.6, -0.26]],
  'slabJoints': [[-27.5, -84.5], [23.5, -97.5]],
  # Roads of 1989. Tung Tau Tsuen Road hugged the north side of the city; today's road was moved north after the demolition.
  'roads': [[9, 'Tung Tau Tsuen Road', [[-274, -173], [-203, -126], [-161, -92], [-135, -71], [-112, -67], [-90, -65], [-64, -59], [-37, -56], [-8, -56], [23, -62.5], [50, -70.5], [78, -80], [100, -94], [153, -139], [197, -192]]],
    [7, 'Tung Tsing Road', [[92, -87], [97.5, -62], [101, -35], [104.5, 0], [112, 25], [116.5, 60], [118, 106], [157, 199]]],
    [6, 'Road behind the slabs', [[-161, -97], [-118, -107], [-89, -101], [-60, -97.5], [0, -101], [45, -116.5], [82, -126], [118, -113]]]],
  # cut rock face behind the slabs, sprayed with concrete; its western part is outside the picture
  'rockSlope': [[-82, -158], [-59, -135], [-22, -128], [11, -133], [45, -142], [55, -159], [47, -178], [34, -212], [16, -208], [-30, -190]],
  'workshop': [-105, -85, 25, 4.2, -0.03],                                              # long low building with skylights
  'pavilions': [[-126, 17, 4.2], [-123, 26, 4.2], [-166, 18.5, 3], [-144, 40, 3]],
  'retainingWall': [[-121, -33], [-119, 0], [-115.5, 28], [-111, 46], [-106, 47], [-102, 62]],
  'rockery': [[-151, -17, 9], [-160, -12, 5], [-146, -27, 5]],
  'ponds': [[-142, -8, 7, 4], [-152, -30, 6, 3.5]],
  'amphitheatre': [-11, 93, 10.5],
  'flatBuildings': [[17, 77, 7.5, 3.8, 0, 3.6], [-10.5, 157, 5.5, 4.5, 0.45, 4.2], [-137, -53, 3.5, 2.6, 0.4, 3.2]],
  'courts': [[61, 93, 36, 12.5], [60, 140, 32, 19]],
  'hedges': [[[25, 108], [40, 107], [97, 108]], [[40, 115], [85, 116]], [[26, 124], [33, 116], [40, 115]], [[22, 76], [60, 74], [112, 75]]],
  'footbridge': [[-92, 112], [-38, 91.5], [-24, 86]],
  'paths': [
    [8, [[-133, -62], [-129, -45], [-131, -10], [-131, 5], [-134, 22], [-130, 48], [-117, 60], [-108, 73], [-80, 76], [-40, 76], [0, 80], [12, 92], [17, 108], [16, 125], [12, 150], [14, 190]]],
    [4, [[-114, 87], [-94, 84], [-78, 89], [-68, 93], [-58, 91], [-50, 86], [-41, 91]]],
    [4, [[-20, 116], [-30, 111.6], [-42, 112.4], [-48.4, 117], [-47.6, 123], [-41, 127], [-35.6, 131], [-35.6, 137], [-41, 143], [-50, 144], [-59, 138], [-67, 130], [-68, 120], [-66, 110], [-72, 103], [-79, 98], [-88, 98], [-96, 101]]],
    [4, [[-20, 116], [-14, 124], [-13, 134], [-20, 143], [-30, 149], [-42, 148], [-52, 145.6], [-60, 142]]],
    [4, [[-20, 116], [-24, 105], [-25, 92]]],
    [3, [[-160, -25], [-146, -35], [-131, -30]]], [3, [[-170, 10], [-152, 2], [-132, 3]]], [3, [[-172, 20], [-155, 16], [-146, 30], [-131, 36]]],
    [4, [[2, 135], [-10, 139], [-20, 143]]], [5, [[18, 110], [40, 110.5], [84, 111], [100, 118]]]],
}
json.dump({'camera89': {'position': p[:3].round(2).tolist(), 'yaw': round(p[3], 4), 'pitch': round(p[4], 4), 'roll': round(p[5], 4),
  'focal': round(p[6], 1), 'size': SIZE}, **FEATURES}, open(out+'/survey.json', 'w'), separators=(',', ':'))
