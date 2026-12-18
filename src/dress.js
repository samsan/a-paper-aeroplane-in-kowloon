// What hangs on the walls: cages, awnings, air conditioners, pipes, washing, cables, signs. Pure logic, no three.js.
// The mix on each kind of front follows the photographs of 1975, 1989 and 1991 (see SOURCES.md).
import { FLOOR, OVERHANG, groundY, random } from './collision.js';
import { ROADS, along, area, edges, onStreet, rect, spot } from './layout.js';

export const STYLE = { front: 0, cage: 1, blind: 2, alley: 3, gallery: 4, estate: 5, plain: 6 };
const BAY = { 0: 2.6, 1: 2.5, 2: 3.1, 3: 2.4, 4: 3.4, 5: 3.0, 6: 4 };

const WALLS = [[.50, .48, .42], [.43, .42, .38], [.37, .37, .35], [.36, .39, .36], [.44, .40, .35], [.45, .41, .33], [.62, .61, .57], [.35, .37, .38], [.40, .39, .34], [.52, .49, .41]];
// cages, from the photograph of 1991: sea greens first, then red lead, rust and bare wood, zinc, cream
const PAINT = [[.15, .33, .28], [.11, .26, .22], [.19, .30, .25], [.09, .19, .16], [.23, .38, .33], [.14, .29, .22], [.33, .09, .06], [.36, .15, .08], [.29, .19, .12], [.36, .37, .35], [.46, .44, .37], [.27, .28, .27], [.19, .27, .31]];
const BRIGHT = [[.62, .2, .24], [.7, .4, .46], [.66, .5, .52], [.2, .3, .5], [.7, .69, .66], [.6, .16, .12], [.68, .6, .34], [.3, .44, .5]]; // washing on the roofs, pinks and reds above all, as in the photograph of 1989
const CLOTH = [[.7, .69, .66], [.42, .14, .12], [.16, .22, .34], [.62, .57, .46], [.55, .42, .42], [.32, .42, .46], [.74, .74, .72], [.13, .14, .17], [.66, .66, .64]];

// Splits a wall into bays; the shader and the kit must agree on it.
export const bays = (l, style) => Math.max(1, Math.round((l - 0.1) / BAY[style]));

export function dress(plan, layout, solids) {
  const rnd = random(1989), more = random(77), pick = (a) => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const items = { cage: [], glazed: [], bars: [], ac: [], hood: [], awning: [], pipe: [], run: [], cable: [], tangle: [], tin: [], coil: [], heap: [], barrel: [], patch: [], cannon: [], basket: [], litter: [], washing: [], sheets: [], aerial: [], tank: [], junk: [], tube: [], sign: [], board: [], plant: [], rack: [], line: [], planks: [], gate: [], meter: [], lantern: [], car: [], taxi: [], van: [], minibus: [], bus: [], truck: [] };
  const walls = []; // one entry per lot: { color, seed, faces: pieces of the upper walls with their style, shops: ground floor of each lower edge }
  const jitter = (c, k = .12) => { const m = between(1 - k, 1 + k); return c.map((v) => v * m * between(1 - k * .2, 1 + k * .2)); }; // lighter or darker, hardly another hue
  const hang = [];

  plan.lots.forEach((lot, i) => {
    const { base, top } = layout.levels[i], seed = 1 + Math.floor(rnd() * 400), hall = lot.kind.startsWith('yamen') || lot.kind === 'temple';
    const wall = { color: jitter(pick(WALLS), .12), seed, faces: [], shops: [] };
    walls.push(wall);
    if (hall) return;
    const tall = top > base + OVERHANG, upper = edges(lot.upper), low = edges(lot.ground), metal = pick(PAINT);
    const open = (e, y, max = 14) => { const x = (e.a[0] + e.b[0]) / 2 + e.nx * .15, z = (e.a[1] + e.b[1]) / 2 + e.nz * .15; return solids.ray(x, y, z, e.nx, 0, e.nz, max, .3); };

    for (const e of low) {
      const clear = open(e, groundY((e.a[0] + e.b[0]) / 2 + e.nx, (e.a[1] + e.b[1]) / 2 + e.nz) + 1.5);
      const street = clear > 4 && onStreet(e);
      wall.shops.push(street ? 1 : clear > 9 ? 2 : clear > .4 ? 3 : 0);
      if (clear < .5 || e.l < 1) continue;
      const rot = Math.atan2(e.nx, e.nz), g = (t) => groundY(e.a[0] + e.tx * t + e.nx * .4, e.a[1] + e.tz * t + e.nz * .4);
      const put = (list, t, y, off, more) => list.push({ x: e.a[0] + e.tx * t + e.nx * off, y, z: e.a[1] + e.tz * t + e.nz * off, rot, ...more });
      if (street) {
        const n = bays(e.l, STYLE.front), w = e.l / n, lofts = [];
        for (let k = 0; k < n; k++) {
          const t = (k + .5) * w;
          const loft = tall && rnd() < .62, dentist = rnd() < .5, board = { sx: w * .96, sy: between(.62, .9), tile: 32 + (dentist ? pick([0, 1, 10, 23]) : Math.floor(rnd() * 24)) };
          if (loft) { // the first floor is built out over the pavement, with the shop's board along its edge
            put(rnd() < .4 ? items.glazed : rnd() < .6 ? items.bars : items.cage, t, base + FLOOR + .08, 0, { sx: w * .99, sy: between(.95, 1.02), sz: between(1.05, 1.5), color: jitter(rnd() < .4 ? [.36, .1, .08] : pick(PAINT), .15) });
            put(items.board, t, base + FLOOR - between(.35, .5), between(1, 1.16), board);
            if (rnd() < .4) put(items.plant, t + between(-.8, .8), base + FLOOR + between(.9, 1.2), .8, { sx: between(.7, 1.2), color: [1, 1, 1] });
            lofts.push([t - w / 2, t + w / 2]);
          } else {
            if (rnd() < .9) put(items.board, t, base + 2.62 + between(0, .25), .14, board);
            if (rnd() < .6) put(items.awning, t, base + 2.5, .05, { sx: w * between(.9, 1.1), sz: between(1, 1.9), color: jitter(pick([[.17, .29, .2], [.5, .5, .46], [.36, .16, .11], [.2, .3, .36]])) });
          }
          for (let f = 1; f < Math.min(4, lot.floors); f++) for (let q = 0; q < 2; q++) if (rnd() < (f === 1 ? .6 : f === 2 ? .42 : .2)) put(items.sign, t + (q ? .7 : -.7) + between(-.3, .3), base + f * FLOOR + between(.2, .9), f === 1 ? between(.9, 1.2) : between(.2, .9), { sx: between(.7, 1.6), sy: between(1.2, 2.7), tile: rnd() < .4 ? pick([0, 1, 2, 3]) : Math.floor(rnd() * 32) });
        }
        for (const [t0, t1] of lofts) { const at = (t, o) => [e.a[0] + e.tx * t + e.nx * o, e.a[1] + e.tz * t + e.nz * o]; solids.hang([at(t0, 0), at(t1, 0), at(t1, 1.15), at(t0, 1.15)], base + FLOOR - .4, base + 2 * FLOOR); }
      } else if (clear < 8) { // alley: pipes and cables along the wall, above the height of the plane
        const runs = 2 + Math.floor(rnd() * 3), y0 = Math.max(g(0), g(e.l)) + 3.35;
        for (let k = 0; k < runs; k++) put(items.run, e.l / 2, y0 + k * between(.16, .34), .08 + rnd() * .1, { sx: e.l, sy: between(.6, 1.5), sz: 1, color: jitter(pick([[.42, .43, .42], [.3, .3, .3], [.34, .22, .15], [.5, .5, .47]])) });
        if (rnd() < .8) put(items.cable, e.l / 2, y0 + between(.5, 1.6), .12, { sx: e.l, sy: between(.5, 1.2), sz: 1, color: [.045, .045, .05] });
        if (e.l > 2 && clear < 4 && rnd() < .5) { // across to the other side
          const t = between(.2, .8) * e.l, l = clear + .25;
          items.cable.push({ x: e.a[0] + e.tx * t + e.nx * l / 2, y: y0 + between(.2, 1.5), z: e.a[1] + e.tz * t + e.nz * l / 2, rot: rot + Math.PI / 2, sx: l, sy: between(.3, .9), sz: between(1, 3), color: [.04, .04, .045] });
        }
        if (clear > .8 && clear < 5 && e.l > 1) { // as in the photographs of the alleys: the way is crossed by wires at every few steps, the corners are full
          const l = clear + .2, side = (list, t, y, off, o) => put(list, t, y, off, o);
          const held = (t, y) => [-.3, clear + .4].every((o) => [.1, .7].every((h) => solids.at(e.a[0] + e.tx * t + e.nx * o, y + h, e.a[1] + e.tz * t + e.nz * o))); // a wall at both ends to hang from
          for (let t = more() * 3; t < e.l; t += 1.8 + more() * 3.6) {
            const o = { x: e.a[0] + e.tx * t + e.nx * l / 2, y: g(t) + 3.15 + more() * more() * 5, z: e.a[1] + e.tz * t + e.nz * l / 2, rot: rot + Math.PI / 2 + (more() - .5) * .5, sx: l, sy: .6 + more() * .6, sz: .7 + more() * 1.4, color: [.045, .045, .05] };
            if (held(t, o.y)) items.tangle.push(o);
          }
          const iron = () => [.3, .29, .27].map((v) => v * (.6 + more() * .9));
          if (more() < .5) { const t = e.l * (.2 + more() * .6); side(items.tin, t, g(t) + 3.3 + more() * 1.4, .02, { sx: 1.1 + more() * 1.7, sy: .7 + more() * 1.1, sz: Math.min(1.7, clear * (.5 + more() * .4)), color: iron() }); }
          if (clear > 1.6 && e.l > 1.5 && more() < .6) { // and a low one over a door, down to just above the heads: the plane has to keep to the other side
            const sx = Math.min(e.l - .2, 1.2 + more() * 1.5), t = sx / 2 + .1 + more() * (e.l - sx - .2), y = g(t) + 2.75 + more() * .4, sz = Math.min(.95, clear - 1.1), sy = .5 + more() * .5, at = (q, o) => [e.a[0] + e.tx * q + e.nx * o, e.a[1] + e.tz * q + e.nz * o];
            const way = [-.5, -.25, 0, .25, .5].every((q) => [.15, .5, .95].every((o) => [-.5, -.1, .3].every((h) => !solids.at(...((p) => [p[0], y + h, p[1]])(at(t + q * (sx + .8), sz + o)))))); // a metre left free beside it
            if (way) side(items.tin, t, y, .02, { sx, sy, sz, color: iron() }), solids.hang([at(t - sx / 2, 0), at(t + sx / 2, 0), at(t + sx / 2, sz), at(t - sx / 2, sz)], y - .46 * sy, y + .05);
          }
          for (let t = .4 + more() * 2; t < e.l - .3; t += 1.6 + more() * 4) side(items.coil, t, g(t) + 2.35 + more() * .7, .02, { sx: .8 + more() * .6, sy: .8 + more() * .7, color: [1, 1, 1] });
          if (clear > 1.15 && e.l > 1.5 && more() < .34) { const t = .7 + more() * (e.l - 1.4); side(items.heap, t, g(t) - .03, .34, { sx: .8 + more() * .5, sy: .75 + more() * .6, sz: .7 + more() * .3, color: [[.12, .12, .13], [.42, .41, .38], [.14, .2, .3], [.4, .36, .28]][Math.floor(more() * 4)] }); }
          if (clear > 1.2 && e.l > 1.4 && more() < .26) { const t = .4 + more() * (e.l - 1); side(items.barrel, t, g(t) - .02, .3, { color: [[.08, .17, .34], [.5, .5, .47], [.1, .22, .17]][Math.floor(more() * 3)] }); }
          if (clear > 1.3 && e.l > 1.6 && more() < .36) { const t = .5 + more() * (e.l - 1.2); side(items.basket, t, g(t) - .02, .33, { sx: 1, sy: .8 + more() * .4, color: [.34 + more() * .12, .24 + more() * .06, .13] }); }
          for (let t = more() * 4; t < e.l; t += 2 + more() * 5) side(items.litter, t, g(t), .35, { sx: .8 + more() * .8, sz: .7 + more() * .5, color: [1, 1, 1] });
        }
        if (rnd() < .5) put(items.pipe, between(.15, e.l - .15), g(0) - .2, .07, { sy: base + OVERHANG - g(0) + .2, sx: between(.8, 1.4), color: jitter(pick([[.45, .45, .43], [.36, .24, .17]])) });
        // folding steel gates, electricity meters, things left along the walls
        if (e.l > 1.9 && clear > .7) for (let t = between(.9, 1.6); t < e.l - .9; t += between(2.2, 4.5)) if (rnd() < .62) put(items.gate, t, g(t) - .04, .03, { sx: between(1, 1.6), sy: between(2.15, 2.4), color: jitter(pick([[.33, .34, .33], [.16, .25, .2], [.27, .18, .12], [.42, .4, .34], [.2, .25, .3], [.3, .1, .07]]), .15) });
        if (rnd() < .45) { const t = between(.3, e.l - .3); put(items.meter, t, g(t) + between(1.45, 1.75), .01, { sx: between(.8, 1.3), sy: between(.9, 1.3), color: jitter([.36, .37, .36]) }); }
        if (clear > 1.3) for (let k = 0; k < 2; k++) if (rnd() < .3) { const t = between(.3, e.l - .3); put(items.junk, t, g(t) - .05, .24, { sx: between(.35, .7), sy: between(.5, 1.1), sz: between(.35, .55), color: jitter(pick([[.3, .2, .12], [.2, .2, .19], [.3, .13, .1], [.14, .18, .24], [.42, .4, .36]]), .2) }); }
        if (rnd() < .5 && clear > 1) put(items.awning, between(.3, .7) * e.l, g(e.l / 2) + between(3.7, 4.4), .03, { sx: between(1, 1.9), sz: between(.4, .7), color: jitter([.42, .38, .33]) });
      }
    }

    if (tall) upper.forEach((e, k) => {
      const mid = base + OVERHANG + FLOOR, clear = open(e, mid), outer = clear > 11 || (clear > 4 && onStreet(e)), west = e.nx < -.7, south = e.nz > .6;
      const well = outer && Math.hypot(e.a[0] - 10, e.a[1] - 8) < 46 && Math.abs(e.a[0]) < 45; // around the yamen: balconies all the way
      const flat = () => (rnd() < .55 ? STYLE.alley : rnd() < .7 ? STYLE.front : STYLE.blind);
      let style = rnd() < .34 ? STYLE.front : rnd() < .25 ? STYLE.blind : STYLE.alley;
      if (outer) style = e.l < 2.2 ? STYLE.blind : rnd() < (west ? .62 : south ? .88 : well ? .9 : e.nx > .6 ? .92 : .84) ? STYLE.cage : west && rnd() < .8 ? STYLE.front : flat();
      // the fronts of 1975 and 1989 alternate stacks of balconies with strips of plain wall and small windows
      const faces = []; if (style === STYLE.cage && e.l > 5.6 && rnd() < .6) { const m = between(.28, .42), part = (t0, t1) => ({ ...e, a: [e.a[0] + e.tx * t0, e.a[1] + e.tz * t0], b: [e.a[0] + e.tx * t1, e.a[1] + e.tz * t1], l: t1 - t0 }); faces.push(...(rnd() < .5 ? [[part(0, e.l * m), flat()], [part(e.l * m, e.l), style]] : [[part(0, e.l * (1 - m)), style], [part(e.l * (1 - m), e.l), flat()]])); } else faces.push([e, style]);
      for (const [f, s] of faces) { wall.faces.push({ e: f, style: s }); hangOn(f, s, clear, outer, west || south); }
    });

    function hangOn(e, style, clear, outer, sunny) {
      const n = bays(e.l, style), w = e.l / n, rot = Math.atan2(e.nx, e.nz);
      const put = (list, t, y, off, more) => list.push({ x: e.a[0] + e.tx * t + e.nx * off, y, z: e.a[1] + e.tz * t + e.nz * off, rot, ...more });
      const free = (f, d) => { const y = base + f * FLOOR + 1.4, x = e.a[0] + e.tx * e.l / 2, z = e.a[1] + e.tz * e.l / 2; return !solids.at(x + e.nx * d, y, z + e.nz * d) && !solids.at(x + e.nx * d * .5, y, z + e.nz * d * .5); };
      let lowest = 0;
      for (let f = 2; f < lot.floors; f++) {
        const y = base + f * FLOOR, room = clear > 2.4 || free(f, 2.4);
        if (!free(f, .6)) continue;
        for (let c = 0; c < n; c++) {
          const t = (c + .5) * w, own = jitter(rnd() < .65 ? metal : pick(PAINT), .15), caged = style === STYLE.cage && room && rnd() < .9;
          if (caged) {
            const kind = rnd(), pale = kind < .42 && rnd() < (sunny ? .5 : .25); // parapets painted cream or left as cement
            put(kind < .25 ? items.glazed : kind < .42 ? items.cage : items.bars, t, y + .05, 0, { sx: w * (rnd() < .7 ? .995 : .9), sy: between(.97, 1.03), sz: between(.85, 1.12), color: pale ? jitter(pick([[.56, .54, .47], [.5, .5, .47], [.6, .57, .48]])) : own });
            lowest ||= y;
            if (rnd() < .22) put(items.plant, t + between(-.6, .6), y + between(.2, 1), .5, { sx: between(.5, .9), color: [1, 1, 1] });
            if (rnd() < .3) put(items.rack, t + between(-.2, .2), y + between(.75, 1.05), .78, { sx: between(.8, 1.3), color: own });
          } else if (style !== STYLE.alley && rnd() < (style === STYLE.blind ? .75 : .5)) {
            put(items.hood, t, y + (style === STYLE.blind ? 2.2 : 2.4), 0, { sx: style === STYLE.blind ? .95 : w * .8, sz: between(.35, .6), color: jitter([.5, .48, .42], .2) });
          }
          if (room && style === STYLE.front && rnd() < .14) put(items.rack, t, y + .5, .04, { sx: between(.8, 1.3), color: own });
          if (rnd() < (style === STYLE.alley ? .1 : outer && !onStreet(e) ? .13 : .2)) put(items.ac, t + (rnd() < .5 ? -1 : 1) * Math.min(.75, w * .3), y + between(.3, .6), caged ? .78 : 0, { color: jitter(pick([[.44, .42, .37], [.3, .29, .27], [.52, .5, .43]]), .2) });
          if (room && rnd() < (style === STYLE.cage ? .24 : style === STYLE.front ? .34 : .06)) put(rnd() < .5 ? items.washing : items.sheets, t + between(-.3, .3), y + between(1.9, 2.3), caged ? .75 : .05, { sx: between(.7, 1.15), color: jitter(pick(CLOTH)), phase: rnd() });
        }
      }
      if (e.l > 2 && free(3, .5)) for (let c = 0; c <= n; c++) if (rnd() < (style === STYLE.blind ? .5 : .34)) put(items.pipe, Math.min(e.l - .1, Math.max(.1, c * w + between(-.06, .06))), base + OVERHANG - (outer ? 4.5 : .2), style === STYLE.cage ? .02 : .07, { sy: top - base - OVERHANG + (outer ? 4.5 : 0), sx: between(.8, 1.3), color: jitter(pick([[.44, .44, .42], [.34, .23, .16], [.5, .48, .42]])) });
      if (lowest) hang.push({ e, y0: lowest, y1: top });
    }

    // rooftop life
    if (lot.floors < 3) return;
    const bare = (m) => { const p = spot(lot.upper, m, rnd); return p && solids.top(...p) < top + .1 ? p : null; }, size = area(lot.upper) / 60;
    for (let k = 0, n = 5 + Math.floor(rnd() * 9); k < n; k++) { const p = spot(lot.upper, .35, rnd); if (p && solids.top(...p) < top + .1) items.aerial.push({ x: p[0], y: top, z: p[1], rot: between(-.5, .5), sx: between(.8, 1.2), sy: between(.8, 1.5), sz: 1, color: [.3, .3, .29] }); }
    for (let k = 0; k < 2; k++) if (rnd() < .45) { const p = spot(lot.upper, .8, rnd); if (p && solids.top(...p) < top + .1) items.tank.push({ x: p[0], y: top, z: p[1], rot: rnd(), sx: between(.8, 1.2), sy: between(.8, 1.3), sz: between(.8, 1.2), color: jitter(pick([[.5, .52, .52], [.35, .45, .5], [.56, .53, .46]])) }); }
    for (let k = 0, n = Math.round(between(1.2, 4) * Math.min(3, size)); k < n; k++) { const p = bare(.6); if (p) items.line.push({ x: p[0], y: top, z: p[1], rot: between(-.35, .35) + (rnd() < .5 ? 1.57 : 0), sx: between(.6, 1.1), sy: between(.9, 1.05), color: jitter(pick(CLOTH)) }); }
    for (let k = 0, n = Math.round((.8 + more() * 1.8) * Math.min(3, size)); k < n; k++) { // rows of poles and lines side by side, full of washing, as in the photograph
      const p = spot(lot.upper, 1, more); if (!p) continue; const a = (more() < .5 ? 1.57 : 0) + (more() - .5) * .5, c = BRIGHT[Math.floor(more() * 8)], m = 2 + Math.floor(more() * 3);
      for (let q = 0; q < m; q++) { const x = p[0] + Math.sin(a) * q * .55, z = p[1] + Math.cos(a) * q * .55; if (solids.top(x, z) < top + .1 && solids.top(x, z) > top - .2) items.line.push({ x, y: top, z, rot: a, sx: .55 + more() * .35, sy: .8 + more() * .25, color: jitter(q % 2 ? BRIGHT[Math.floor(more() * 8)] : c) }); }
    }
    for (let k = 0, n = Math.round((3 + more() * 6) * Math.min(3, size)); k < n; k++) { const p = spot(lot.upper, .7, more), y = p && solids.top(...p); if (p && y < top + 4 && y > top - .2) items.patch.push({ x: p[0], y: y + .02, z: p[1], rot: more() * 6.3, sx: .7 + more() * 1, sy: .6 + more() * .9, sz: .7 + more() * .9, color: jitter([[.3, .3, .29], [.24, .17, .12], [.45, .45, .43], [.17, .2, .25], [.36, .2, .14], [.5, .49, .45], [.2, .24, .2]][Math.floor(more() * 7)], .25) }); }
    for (let k = 0, n = Math.round(between(.8, 3) * Math.min(3, size)); k < n; k++) { const p = bare(.8); if (p) items.planks.push({ x: p[0], y: top, z: p[1], rot: rnd() * 6.3, sx: between(.5, 1), sy: between(.7, 1.6), sz: between(.7, 1.4), color: jitter([.3, .25, .18], .3) }); }
    for (let k = 0, n = 4 + Math.floor(between(3, 9) * Math.min(3, size)); k < n; k++) { const p = spot(lot.upper, .5, rnd); if (p && solids.top(...p) < top + .1) items.junk.push({ x: p[0], y: top, z: p[1], rot: rnd() * 6.3, sx: between(.4, 1.7), sy: between(.35, 1.2), sz: between(.4, 1.5), color: jitter(pick([[.2, .15, .1], [.4, .39, .36], [.13, .16, .2], [.26, .1, .07], [.15, .15, .14], [.55, .54, .51], [.11, .14, .1], [.16, .17, .18]]), .25) }); }
    for (let k = 0; k < 3; k++) if (rnd() < .45) { const p = spot(lot.upper, .5, rnd); if (p && solids.top(...p) < top + .1) items.plant.push({ x: p[0], y: top + .1, z: p[1], rot: rnd() * 6, sx: between(.8, 1.8), color: [1, 1, 1] }); }
    for (let k = 0; k < 2; k++) if (rnd() < .6) { const p = spot(lot.upper, 1.3, rnd); if (p && solids.top(...p) < top + .1) items[k ? 'washing' : 'sheets'].push({ x: p[0], y: top + 2, z: p[1], rot: rnd() * 6.3, sx: 1.2, color: jitter(pick(CLOTH)), phase: rnd() }); }
  });

  // cages are solid for the plane; the space under them stays free
  for (const { e, y0, y1 } of hang) { const o = .85; solids.hang([e.a, e.b, [e.b[0] + e.nx * o, e.b[1] + e.nz * o], [e.a[0] + e.nx * o, e.a[1] + e.nz * o]], y0, y1); }
  // left-hand traffic and parked vehicles: typical shapes of the period, no makes
  const SIZE = { car: [2.15, .83, 1.36], taxi: [2.15, .83, 1.36], van: [2.3, .86, 1.95], minibus: [3, 1, 2.5], bus: [5.3, 1.25, 4.4], truck: [3.2, 1.06, 2.95] };
  const PAINTS = { car: [[.42, .42, .4], [.05, .055, .06], [.05, .08, .16], [.3, .26, .18], [.16, .02, .02], [.09, .14, .1]], taxi: [[.34, .02, .018]], van: [[.42, .42, .39], [.2, .25, .3], [.36, .33, .24]], minibus: [[.5, .46, .33]], bus: [[.26, .022, .02]], truck: [[.08, .16, .22], [.09, .17, .11], [.3, .28, .22]] };
  const vehicle = (kind, x, z, rot) => {
    const [hx, hz, h] = SIZE[kind], poly = rect(x, z, hx, hz, rot), y = groundY(x, z);
    if (poly.some(([a, b]) => solids.top(a, b) > groundY(a, b) + .3)) return;
    items[kind].push({ x, y: y + .04, z, rot: -rot, lean: Math.atan2(groundY(x + Math.cos(rot) * hx, z + Math.sin(rot) * hx) - groundY(x - Math.cos(rot) * hx, z - Math.sin(rot) * hx), 2 * hx), color: jitter(pick(PAINTS[kind])) });
    solids.prism(poly, y + h);
  };
  for (const r of ROADS) if (r.name) for (const side of [-1, 1]) {
    const turn = side > 0 ? Math.PI : 0;
    for (const p of along(r.pts, 17, side * r.w * .24)) if (rnd() < (r.w > 6 ? .42 : .1)) vehicle(pick(['taxi', 'car', 'car', 'van', 'minibus', r.w > 8 ? 'bus' : 'car', 'truck', 'taxi']), p.x, p.z, p.rot + turn);
    for (const p of along(r.pts, 6.6, side * (r.w / 2 - 1))) if (r.w > 6 && rnd() < .3) vehicle(pick(['car', 'van', 'truck', 'van', 'car']), p.x, p.z, p.rot + turn);
  }
  for (const [x, z] of [[32, 88], [48, 84], [52, 101], [90, 90], [91, 94]]) vehicle(rnd() < .5 ? 'van' : 'car', x, z, between(0, 6));
  // The two guns of 1802: known in the city before and after the clearance, their place in 1989 is an inference (see SOURCES.md).
  { const { at, w } = layout.gate, out = [at(0, -1)[0] - at(0, 0)[0], at(0, -1)[1] - at(0, 0)[1]], rot = Math.atan2(out[0], out[1]);
    for (const t of [-1.1, w + 1.1]) { const [x, z] = at(t, -2), y = groundY(x, z); items.cannon.push({ x, y: y - .02, z, rot, color: [1, 1, 1] }); solids.stand(rect(x, z, 1.4, .3, Math.atan2(out[1], out[0])), y + .85); } }
  for (const l of layout.lamps) if (l.kind === 'tube' || l.kind === 'bulb') items.tube.push({ x: l.x, y: l.y, z: l.z, rot: Math.atan2(l.nx, l.nz), sx: l.kind === 'bulb' ? .12 : 1, color: l.color }); else if (l.kind === 'street') items.lantern.push({ x: l.x, y: l.y, z: l.z, rot: Math.atan2(l.nx, l.nz), color: l.color });
  return { walls, items };
}
