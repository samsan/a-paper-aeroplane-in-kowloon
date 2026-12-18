// Vehicles of Hong Kong in the late 1980s: typical shapes, no makes. Local x points forward, z to the right, the origin is on the ground.
import { LAYER } from './materials.js';
import { M, Part } from './part.js';

const ENAMEL = { mode: M.enamel }, PANE = { mode: M.window, tinted: false }, flat = (r, g = r, b = r) => ({ color: [r, g, b], tinted: false }), enamel = (r, g, b) => ({ mode: M.enamel, color: [r, g, b], tinted: false });
const BLACK = flat(.022), RUBBER = { ...flat(.03), layer: LAYER.dirty }, STEEL = { mode: M.enamel, color: [.34, .35, .36], tinted: false }, WHITE = flat(.6, .6, .56), YELLOW = flat(.55, .42, .05), AMBER = enamel(.5, .18, .02), HEAD = { mode: M.head, tinted: false }, TAIL = { mode: M.tail, tinted: false };

// value at x of a line through a few points; the round look comes from the normals
const curve = (points) => (x) => {
  let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i++;
  const [a, b] = [points[i], points[i + 1]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t;
};

// A body of sheet metal from three outlines: top and bottom seen from the side, half width seen from above. Above `belt` the sides lean in.
function shell({ top, bottom, width, belt = 9, lean = 0, height = 1, crown = .03, round = 1, arches = [], R = 0 }) {
  const T = curve(top), B = curve(bottom), W = curve(width), x0 = top[0][0], x1 = top.at(-1)[0];
  const under = (x) => arches.reduce((y, [c, r]) => (Math.abs(x - c) < R ? Math.max(y, r + Math.sqrt(R * R - (x - c) ** 2)) : y), B(x));
  const side = (x, y) => W(x) * (1 - lean * Math.max(0, (y - belt) / (height - belt)));
  const section = (x) => {
    const t = T(x), b = Math.min(under(x), t - .02), k = Math.min(1, (t - b) / .3) * round, z = (y, d) => Math.max(.02, side(x, y) - d * round);
    return [[b, z(b, .045)], [b + .05 * k, z(b, 0)], [(b + t) / 2, z((b + t) / 2, -.012)], [t - .13 * k, z(t, 0)], [t - .05 * k, z(t, .02)], [t - .012 * k, z(t, .07)], [t, z(t, .16)], [t + crown * .7, side(x, t) * .5], [t + crown, 0]].map(([y, q]) => [x, y, q]);
  };
  const stations = (fine) => {
    const list = new Set([...top, ...bottom, ...width].map((p) => p[0]).filter((x) => x >= x0 && x <= x1));
    if (fine) for (const [c] of arches) for (let i = 0; i <= 8; i++) list.add(+(c - Math.cos(i * Math.PI / 8) * (R - .001)).toFixed(3));
    return [...list].sort((a, b) => a - b);
  };
  const flip = (rows) => rows.map((r) => r.map(([x, y, z]) => [x, y, -z])).reverse();
  return {
    side, T,
    skin(p, fine, o = ENAMEL) {
      const rows = stations(fine).map(section).map((r) => (fine ? r : [0, 3, 5, 8].map((i) => r[i]))); p.sheet(rows, o).sheet(flip(rows), o);
      for (const [r, s] of [[rows.at(-1), 1], [rows[0], -1]]) for (let i = 0; i + 1 < r.length; i++) { const m = ([x, y, z]) => [x, y, -z], [a, b, c, d] = [r[i], m(r[i]), m(r[i + 1]), r[i + 1]]; if (s > 0) p.hex(a, b, c, d, o); else p.hex(b, a, d, c, o); }
    },
    // window in the side: x at the bottom and at the top of both ends, y from, y to; on both sides or on one
    window(p, [a0, a1, b0, b1, y0, y1], o = PANE, lift = .02, sides = [1, -1]) {
const cuts = [0, 1]; for (const [x] of width) { const t = (x - (a0 + a1) / 2) / ((b0 + b1 - a0 - a1) / 2); if (t > .02 && t < .98) cuts.push(t); } cuts.sort((x, y) => x - y); // bent where the body bends
      for (const s of sides) { const rows = cuts.map((t) => [0, .5, 1].map((k) => { const l = a0 + (a1 - a0) * k, x = l + (b0 + (b1 - b0) * k - l) * t, y = y0 + (y1 - y0) * k; return [x, y, (side(x, y) + .004) * s]; })); p.sheet(s > 0 ? rows : rows.reverse(), o, lift); }
    },
    // glass laid on the sloping front or back
    screen(p, from, to, inset = .1, o = PANE) {
      const n = 4, rows = []; for (let i = 0; i <= n; i++) { const x = from + (to - from) * i / n, t = T(x), w = side(x, t) - inset; rows.push([1, .6, .2, -.2, -.6, -1].map((k) => [x, t + crown * (1 - Math.abs(k) ** 1.5), w * k])); }
      p.sheet(rows, o, .012);
    },
  };
}

function wheels(p, fine, at, r, w, o = STEEL) {
  for (const x of at) for (const s of [-1, 1]) {
    const z = s * (w - .015), n = fine ? 16 : 7; p.tube([x, r, z - s * .22], [x, r, z], r, n, RUBBER); p.disc([x, r, z], r, s, n + n % 2, RUBBER);
    if (fine) { p.disc([x, r, z + s * .004], r * .64, s, 14, o); p.disc([x, r, z + s * .008], r * .5, s, 14, { ...o, color: o.color.map((v) => v * .45) }); p.disc([x, r, z + s * .014], r * .3, s, 10, o); p.tube([x, r, z], [x, r, z + s * .03], r * .16, 8, o); }
  }
}
const both = (f) => [-1, 1].forEach(f);
// a box that goes round the corners of the front (s = 1) or of the back (s = -1)
const bumper = (p, s, x, y0, y1, w, o, back = .3) => { const [a, b] = s > 0 ? [x - .05, x + .09] : [x - .09, x + .05]; p.box(a, y0, -w, b, y1, w, o); both((k) => p.box(s > 0 ? x - back : x, y0, k > 0 ? w - .05 : -w, s > 0 ? x : x + back, y1, k > 0 ? w : -w + .05, o)); };
const plate = (p, s, x, y, w = .26, h = .11) => (s > 0 ? p.box(x, y, -w, x + .012, y + h, w, WHITE, 'lb') : p.box(x - .012, y, -w, x, y + h, w, YELLOW, 'rb'));
const seams = (p, body, lines) => { for (const [x, y0, y1, w = .011] of lines) body.window(p, [x, x, x + w, x + w, y0, y1], BLACK, .01); };
const handles = (p, body, list) => { for (const [x, y] of list) body.window(p, [x, x, x + .15, x + .15, y, y + .03], STEEL, .022); };

function saloon(taxi) {
  const make = (fine) => {
    const p = new Part(), R = .37, r = .3, ends = [-1.3, 1.32];
    const body = shell({ top: [[-2.17, .72], [-2.12, .86], [-2, .915], [-1.5, .945], [.8, .94], [1.3, .905], [1.8, .85], [2.04, .79], [2.13, .68]], bottom: [[-2.17, .4], [-2, .3], [-1.7, .25], [1.75, .24], [2.0, .28], [2.13, .38]], width: [[-2.17, .72], [-2.08, .785], [-1.6, .825], [0, .84], [1.5, .825], [1.98, .78], [2.13, .7]], arches: ends.map((x) => [x, r]), R });
    const roof = shell({ top: [[-1.66, .945], [-1.02, 1.315], [-.8, 1.36], [-.35, 1.385], [.02, 1.365], [.17, 1.325], [.9, .935]], bottom: [[-1.66, .9], [.9, .9]], width: [[-1.66, .7], [-1.3, .775], [-.6, .79], [.4, .785], [.9, .7]], belt: .93, lean: .2, height: 1.385, crown: .022, round: .62 });
    body.skin(p, fine); roof.skin(p, fine, taxi ? enamel(.42, .43, .43) : ENAMEL);
    p.box(-1.95, .16, -.6, 1.95, .5, .6, BLACK, 't');
    roof.window(p, [-.3, -.3, .63, .13, .965, 1.3]); roof.window(p, [-1.1, -.84, -.37, -.37, .965, 1.3]); if (fine) roof.window(p, [-1.34, -.98, -1.15, -.9, .965, 1.24]);
    roof.screen(p, .2, .82, .075); roof.screen(p, -1.56, -1.06, .09);
    wheels(p, fine, ends, r, .815);
    if (!fine) { p.box(2.1, .56, -.66, 2.14, .72, .66, HEAD, 'lkb'); p.box(-2.18, .6, -.68, -2.16, .78, .68, TAIL, 'rfb'); p.box(2.1, .38, -.74, 2.2, .54, .74, BLACK, 'l'); p.box(-2.24, .4, -.75, -2.15, .56, .75, BLACK, 'r'); return p; }
    seams(p, body, [[-.35, .34, .93], [.66, .34, .92], [-1.02, .55, .93]]); body.window(p, [-.93, -.93, .66, .66, .33, .342], BLACK, .01); handles(p, body, [[-.28, .8], [-.98, .8]]);
    body.window(p, [-.9, -.9, .92, .92, .56, .6], { ...BLACK, color: [.05, .05, .05] }, .014); // rubbing strip
    p.box(2.1, .575, -.44, 2.142, .715, .44, BLACK, 'l'); for (let i = 0; i < 4; i++) p.box(2.14, .59 + i * .032, -.43, 2.147, .6 + i * .032, .43, STEEL, 'lkrb');                    // grille
    both((s) => { p.box(2.09, .575, s > 0 ? .45 : -.67, 2.15, .715, s > 0 ? .67 : -.45, HEAD, 'l'); p.box(2.0, .585, s > 0 ? .67 : -.755, 2.1, .705, s > 0 ? .755 : -.67, AMBER); p.box(-2.19, .6, s > 0 ? .34 : -.7, -2.15, .79, s > 0 ? .7 : -.34, TAIL, 'r'); p.box(-2.195, .6, s > 0 ? .56 : -.7, -2.16, .67, s > 0 ? .7 : -.56, AMBER, 'r');
      p.box(.56, .96, s > 0 ? .77 : -.95, .68, 1.07, s > 0 ? .95 : -.77, BLACK); });                                                                                                        // mirrors
    bumper(p, 1, 2.13, .38, .53, .755, STEEL); bumper(p, -1, -2.17, .4, .55, .765, STEEL); p.box(2.21, .42, -.74, 2.226, .48, .74, BLACK, 'l'); p.box(-2.266, .44, -.75, -2.25, .5, .75, BLACK, 'r'); plate(p, 1, 2.226, .4); plate(p, -1, -2.19, .61);
    p.tube([.86, .965, .1], [.45, 1.2, .3], .008, 4, BLACK).tube([.86, .965, -.35], [.45, 1.2, -.12], .008, 4, BLACK); p.tube([-1.95, .24, .45], [-2.24, .24, .45], .025, 6, STEEL);
    if (taxi) { p.box(-.42, 1.4, -.3, -.26, 1.53, .3, HEAD, 'b'); body.window(p, [-.25, -.25, .2, .2, .64, .78], WHITE, .016); }
    return p;
  };
  return [make(true), make(false)];
}

function van() {
  const make = (fine) => {
    const p = new Part(), R = .4, r = .32, ends = [-1.4, 1.42];
    const body = shell({ top: [[-2.28, 1.72], [-2.22, 1.86], [-2.05, 1.92], [.9, 1.94], [1.18, 1.91], [1.32, 1.85], [2.02, 1.09], [2.2, 1.0], [2.27, .86]], bottom: [[-2.28, .42], [-2.1, .32], [1.9, .28], [2.27, .4]], width: [[-2.28, .74], [-2.2, .82], [-1.9, .845], [1.6, .845], [2.1, .79], [2.27, .7]], belt: .95, lean: .13, height: 1.94, crown: .035, arches: ends.map((x) => [x, r]), R });
    body.skin(p, fine); p.box(-2.1, .18, -.62, 2.05, .6, .62, BLACK, 't');
    body.window(p, [.42, .42, 1.72, 1.2, 1.08, 1.66]); body.window(p, [-.72, -.72, .3, .3, 1.08, 1.66]); body.window(p, [-2.0, -1.95, -.84, -.84, 1.08, 1.66]); body.screen(p, 1.38, 1.96, .09);
    p.hex([-2.28, 1.12, -.6], [-2.28, 1.12, .6], [-2.275, 1.64, .55], [-2.275, 1.64, -.55], PANE, .012); wheels(p, fine, ends, r, .835);
    if (!fine) { p.box(2.25, .6, -.66, 2.28, .78, .66, HEAD, 'lkb'); p.box(-2.3, .68, -.72, -2.27, .98, .72, TAIL, 'rfb'); p.box(2.2, .36, -.78, 2.34, .52, .78, BLACK, 'l'); return p; }
    seams(p, body, [[.36, .38, 1.75], [1.5, .75, 1.07], [-.78, .4, 1.75]]); body.window(p, [-2.0, -2.0, -.8, -.8, 1.0, 1.025], BLACK, .016, [-1]); handles(p, body, [[.46, .96], [-.7, .96]]);
    for (const x of [-.22]) body.window(p, [x, x, x + .025, x + .025, 1.08, 1.66], BLACK, .026);
    p.box(2.2, .63, -.42, 2.285, .76, .42, BLACK, 'l'); for (let i = 0; i < 3; i++) p.box(2.28, .65 + i * .04, -.41, 2.292, .66 + i * .04, .41, STEEL, 'lkrb');
    both((s) => { p.box(2.2, .6, s > 0 ? .43 : -.66, 2.29, .79, s > 0 ? .66 : -.43, HEAD, 'l'); p.box(2.12, .62, s > 0 ? .66 : -.75, 2.24, .77, s > 0 ? .75 : -.66, AMBER); p.box(-2.3, .68, s > 0 ? .62 : -.76, -2.2, 1.0, s > 0 ? .76 : -.62, TAIL); p.box(1.5, 1.12, s > 0 ? .82 : -1.02, 1.6, 1.36, s > 0 ? 1.02 : -.82, BLACK); });
    bumper(p, 1, 2.26, .36, .52, .79, BLACK); bumper(p, -1, -2.28, .36, .52, .8, BLACK); plate(p, 1, 2.352, .39); plate(p, -1, -2.3, .72); p.box(-2.292, .45, -.004, -2.286, 1.85, .004, BLACK, 'r');
    p.tube([2.0, 1.12, .15], [1.62, 1.54, .4], .009, 4, BLACK).tube([2.0, 1.12, -.4], [1.62, 1.54, -.15], .009, 4, BLACK); both((s) => p.box(-1.9, 1.955, s > 0 ? .5 : -.53, .7, 1.985, s > 0 ? .53 : -.5, STEEL, 'b')); for (const x of [-1.7, -.9, -.1, .6]) p.box(x, 1.98, -.6, x + .04, 2.01, .6, STEEL, 'b');
    return p;
  };
  return [make(true), make(false)];
}

function minibus() {
  const make = (fine) => {
    const p = new Part(), R = .45, r = .37, ends = [-1.7, 1.86];
    const body = shell({ top: [[-2.98, 2.22], [-2.92, 2.38], [-2.75, 2.45], [2.3, 2.47], [2.55, 2.42], [2.68, 2.3], [2.93, 1.22], [2.99, 1.05]], bottom: [[-2.98, .5], [-2.8, .42], [2.7, .38], [2.99, .46]], width: [[-2.98, .86], [-2.9, .95], [-2.6, .985], [2.5, .985], [2.86, .94], [2.99, .84]], belt: 1.1, lean: .07, height: 2.47, crown: .06, arches: ends.map((x) => [x, r]), R });
    body.skin(p, fine); p.box(-2.8, .25, -.76, 2.7, .8, .76, BLACK, 't');
    for (const [a, b] of [[-2.75, -1.95], [-1.87, -1.05], [-.97, -.15], [-.07, .75]]) body.window(p, [a, a, b, b, 1.18, 2.08]); body.window(p, [1.72, 1.72, 2.66, 2.48, 1.18, 2.08]); body.window(p, [.83, .83, 1.64, 1.64, 1.18, 2.08], PANE, .02, [1]); body.window(p, [.83, .83, 1.64, 1.64, .56, 2.12], PANE, .02, [-1]); // folding door on the kerb side
    body.screen(p, 2.7, 2.92, .07); p.hex([-2.985, 1.3, -.66], [-2.985, 1.3, .66], [-2.98, 2.02, .62], [-2.98, 2.02, -.62], PANE, .012);
    body.window(p, [-2.9, -2.9, .8, .8, .86, 1.06], enamel(.36, .02, .02), .012); body.window(p, [1.67, 1.67, 2.86, 2.86, .86, 1.06], enamel(.36, .02, .02), .012); body.window(p, [.8, .8, 1.67, 1.67, .86, 1.06], enamel(.36, .02, .02), .012, [1]); wheels(p, fine, ends, r, .97);
    p.box(1.95, 2.5, -.42, 2.12, 2.72, .42, { ...flat(.5, .47, .36) }, 'b');
    if (!fine) { p.box(2.97, .68, -.8, 3.01, .86, .8, HEAD, 'lkb'); p.box(-3, .72, -.86, -2.97, .95, .86, TAIL, 'rfb'); p.box(2.95, .42, -.92, 3.1, .6, .92, BLACK, 'l'); return p; }
    seams(p, body, [[.79, .5, 2.14], [1.67, .5, 2.14]]); body.window(p, [1.225, 1.225, 1.25, 1.25, .56, 2.12], BLACK, .03, [-1]); for (const x of [-2.35, -1.46, -.56, .34]) body.window(p, [x, x, x + .03, x + .03, 1.18, 2.08], STEEL, .027);
    p.box(2.94, .7, -.5, 3.0, .88, .5, BLACK, 'l'); for (let i = 0; i < 4; i++) p.box(2.995, .72 + i * .042, -.49, 3.008, .733 + i * .042, .49, STEEL, 'lkrb');
    both((s) => { const z = s * .67; p.box(2.94, .68, z - .14, 3.01, .9, z + .14, HEAD, 'l'); p.box(2.88, .7, s > 0 ? .82 : -.92, 2.97, .86, s > 0 ? .92 : -.82, AMBER); p.box(-3.01, .7, s > 0 ? .72 : -.9, -2.95, 1.0, s > 0 ? .9 : -.72, TAIL, 'r'); p.tube([2.8, 1.75, s * .92], [2.98, 1.8, s * 1.16], .012, 4, BLACK); p.box(2.94, 1.55, s * 1.16 - .09, 2.99, 1.9, s * 1.16 + .09, BLACK); });
    bumper(p, 1, 2.98, .42, .6, .93, BLACK); bumper(p, -1, -2.98, .42, .6, .94, BLACK); plate(p, 1, 3.072, .45); plate(p, -1, -2.995, .74); p.tube([2.95, 1.28, .2], [2.82, 1.8, .5], .01, 4, BLACK).tube([2.95, 1.28, -.5], [2.82, 1.8, -.2], .01, 4, BLACK);
    return p;
  };
  return [make(true), make(false)];
}

function bus() {
  const make = (fine) => {
    const p = new Part(), R = .58, r = .49, ends = [-2.75, 2.9], cream = enamel(.5, .47, .36);
    const body = shell({ top: [[-5.3, 4.12], [-5.24, 4.3], [-5.05, 4.38], [4.95, 4.4], [5.16, 4.33], [5.26, 4.16]], bottom: [[-5.3, .6], [-5.1, .45], [4.9, .38], [5.26, .5]], width: [[-5.3, 1.08], [-5.22, 1.18], [-5, 1.235], [4.8, 1.235], [5.1, 1.2], [5.21, 1.12], [5.26, 1.0]], belt: 2.7, lean: .035, height: 4.4, crown: .07, arches: ends.map((x) => [x, r]), R });
    body.skin(p, fine); p.box(-5, .25, -.98, 4.8, 1.1, .98, BLACK, 't');
    for (let i = 0; i < 8; i++) { const a = -4.95 + i * 1.22; body.window(p, [a, a, a + 1.1, a + 1.1, 3.02, 3.82]); if (i > 0 && i < 7) body.window(p, [a, a, a + 1.1, a + 1.1, 1.38, 2.22], PANE, .02, i === 4 ? [1] : [1, -1]); if (fine) { for (const y of [3.56]) body.window(p, [a, a, a + 1.1, a + 1.1, y, y + .025], STEEL, .027); if (i > 0 && i < 7 && i !== 4) body.window(p, [a, a, a + 1.1, a + 1.1, 1.97, 1.995], STEEL, .027); } }
    for (const [a, b] of [[3.62, 4.72], [-.07, 1.03]]) { body.window(p, [a, a, b, b, .5, 2.3], PANE, .02, [-1]); if (fine) for (const t of [.25, .5, .75]) body.window(p, [a + (b - a) * t - .02, a + (b - a) * t - .02, a + (b - a) * t + .02, a + (b - a) * t + .02, .5, 2.3], enamel(.2, .02, .02), .03, [-1]); } // doors on the kerb side
    body.window(p, [3.62, 3.62, 4.85, 4.85, 1.38, 2.22], PANE, .02, [1]); body.window(p, [-5.0, -5.0, 4.9, 4.9, 2.42, 2.72], cream, .03); body.window(p, [-5.0, -5.0, 4.9, 4.9, 3.9, 3.98], cream, .03);
    const front = (y0, y1, w, o, lift = .012, x = 5.262) => p.hex([x, y0, w], [x, y0, -w], [x, y1, -w], [x, y1, w], o, lift); front(1.24, 2.24, .97, PANE); front(3.0, 3.86, .97, PANE); front(2.42, 2.86, .97, cream); front(2.46, 2.82, .62, BLACK, .02); front(2.5, 2.78, .58, flat(.3, .29, .22), .024);
    p.hex([-5.302, 3.05, -.8], [-5.302, 3.05, .8], [-5.302, 3.8, .78], [-5.302, 3.8, -.78], PANE, .012); wheels(p, fine, ends, r, 1.215, enamel(.36, .33, .26));
    if (!fine) { front(.72, .92, .86, HEAD); p.box(-5.33, .8, -1.1, -5.3, 1.1, 1.1, TAIL, 'rfb'); return p; }
    front(1.24, 2.24, .02, BLACK, .024); front(3.0, 3.86, .02, BLACK, .024); front(.62, 1.02, .5, BLACK); for (let i = 0; i < 6; i++) front(.66 + i * .06, .68 + i * .06, .49, STEEL, .02);
    both((s) => { for (const d of [.62, .84]) { p.box(5.25, .76, s * d - .1, 5.29, .95, s * d + .1, HEAD, 'l'); } p.box(5.2, .74, s > 0 ? .97 : -1.1, 5.262, .95, s > 0 ? 1.1 : -.97, AMBER); p.box(-5.33, .8, s > 0 ? .84 : -1.08, -5.29, 1.16, s > 0 ? 1.08 : -.84, TAIL, 'r'); p.tube([5.1, 2.1, s * 1.16], [5.36, 2.12, s * 1.36], .016, 4, BLACK); p.box(5.33, 1.78, s * 1.36 - .1, 5.39, 2.16, s * 1.36 + .1, BLACK); });
    bumper(p, 1, 5.26, .44, .62, 1.17, BLACK, .2); bumper(p, -1, -5.3, .5, .68, 1.18, BLACK, .2); plate(p, 1, 5.352, .48); plate(p, -1, -5.31, .98, .3); p.box(-5.325, .9, -.62, -5.3, 1.9, .62, { mode: M.enamel, color: [.8, .8, .8] }, 'r'); for (let i = 0; i < 7; i++) p.box(-5.332, 1.22 + i * .08, -.5, -5.324, 1.25 + i * .08, .5, BLACK, 'r');
    p.tube([5.285, 1.28, .3], [5.285, 1.95, .62], .012, 4, BLACK).tube([5.285, 1.28, -.55], [5.285, 1.95, -.23], .012, 4, BLACK);
    return p;
  };
  return [make(true), make(false)];
}

function truck() {
  const make = (fine) => {
    const p = new Part(), R = .5, r = .42, sheet = { layer: LAYER.corrugated, ...flat(.34, .36, .33) }, frame = { ...flat(.16, .17, .16) };
    const cab = shell({ top: [[1.46, 2.05], [1.52, 2.16], [1.75, 2.2], [2.5, 2.2], [2.66, 2.14], [2.74, 2.04], [3.04, 1.28], [3.12, 1.1]], bottom: [[1.46, .62], [2.9, .5], [3.12, .56]], width: [[1.46, .93], [1.6, .97], [2.7, .97], [3.0, .93], [3.12, .84]], belt: 1.2, lean: .07, height: 2.2, crown: .04, arches: [[2.3, r]], R });
    cab.skin(p, fine); cab.window(p, [1.72, 1.72, 2.84, 2.58, 1.3, 1.98]); cab.screen(p, 2.78, 3.03, .07); p.box(-3.1, .5, -.42, 2.9, .78, .42, BLACK);
    const [x0, x1, y0, y1, w] = [-3.2, 1.3, 1.02, 2.95, 1.06]; p.box(x0, y0, -w, x1, y1, w, sheet); // metal goods body
    wheels(p, fine, [2.3], r, .96); wheels(p, fine, [-1.9], r, 1.02);
    if (!fine) { p.box(3.1, .72, -.8, 3.14, .9, .8, HEAD, 'lkb'); p.box(-3.22, .84, -1, -3.18, .98, 1, TAIL, 'rfb'); return p; }
    for (const z of [w, -w]) { for (const x of [x0, x1 - .06, (x0 + x1) / 2]) p.box(x, y0 - .04, z - .03, x + .06, y1 + .03, z + .03, frame); for (const y of [y0 - .06, y1 - .02]) p.box(x0, y, z - .035, x1, y + .07, z + .035, frame); for (const x of [-1.15, .2]) p.box(x, .62, z - .05, x + 1.1, .68, z - .02, frame); }
    for (const y of [y0 - .06, y1 - .02]) p.box(x0 - .03, y, -w, x0 + .03, y + .07, w, frame); p.box(x0 - .03, y0, -.02, x0 - .012, y1, .02, BLACK, 'r'); both((s) => { p.tube([x0 - .04, y0, s * .16], [x0 - .04, y1, s * .16], .018, 5, STEEL); p.box(-2.5, .12, s > 0 ? .72 : -1.02, -2.48, .62, s > 0 ? 1.02 : -.72, RUBBER); });
    seams(p, cab, [[1.66, .7, 2.04], [2.84, .75, 1.28]]); handles(p, cab, [[1.72, 1.12]]); p.box(3.08, .74, -.46, 3.135, .9, .46, BLACK, 'l'); for (let i = 0; i < 3; i++) p.box(3.13, .77 + i * .045, -.45, 3.142, .782 + i * .045, .45, STEEL, 'lkrb');
    both((s) => { p.box(3.06, .7, s > 0 ? .5 : -.76, 3.14, .92, s > 0 ? .76 : -.5, HEAD, 'l'); p.box(3.0, .72, s > 0 ? .8 : -.93, 3.1, .88, s > 0 ? .93 : -.8, AMBER); p.box(-3.23, .82, s > 0 ? .7 : -1, -3.18, .97, s > 0 ? 1 : -.7, TAIL, 'r'); p.tube([2.8, 1.9, s * .93], [2.98, 1.9, s * 1.2], .014, 4, BLACK); p.box(2.95, 1.52, s * 1.2 - .09, 3.0, 1.96, s * 1.2 + .09, BLACK); });
    bumper(p, 1, 3.12, .44, .64, .95, enamel(.4, .4, .38), .25); plate(p, 1, 3.212, .48); plate(p, -1, -3.2, .68); p.box(-3.2, .6, -.9, -3.12, .7, .9, frame); p.tube([3.06, 1.3, .2], [2.9, 1.72, .5], .01, 4, BLACK).tube([3.06, 1.3, -.5], [2.9, 1.72, -.2], .01, 4, BLACK);
    p.tube([-.3, .62, .82], [.5, .62, .82], .2, 10, STEEL); p.box(-.6, .42, -.98, .3, .8, -.6, frame); // tank and battery box
    return p;
  };
  return [make(true), make(false)];
}

export function fleet(P) {
  Object.assign(P, { car: saloon(false), taxi: saloon(true), van: van(), minibus: minibus(), bus: bus(), truck: truck() });
}
