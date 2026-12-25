// The two airliners and the rescue helicopter. Local axes: x forward, y up, z right.
import { Geo, KIND, arc, round } from './kit.js';
import { I34, PI, TAU, chain, clamp, lerp, mul, rx, ry, rz, sc, smooth, tr } from './core.js';
import { LIV, uvOf } from './paint.js';

const FOIL = [0, .02, .08, .2, .38, .6, .82, 1], th = t => 5 * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1015 * t ** 4);
export const foil = (x, y, z, c, k = .11, lift = .62) => [...FOIL.map(t => [x - t * c, y + th(t) * k * c + .012 * c * Math.sin(PI * t), z]), ...FOIL.slice(1, -1).reverse().map(t => [x - t * c, y - th(t) * k * c * lift + .012 * c * Math.sin(PI * t), z])];
const MIR = sc(1, 1, -1);
// x, half height, half width, centre height
const HULL = [[1.3, .004, .004, -.046], [1.293, .03, .032, -.045], [1.27, .058, .062, -.041], [1.23, .088, .092, -.034], [1.17, .119, .124, -.024], [1.09, .15, .153, -.013], [.99, .177, .177, -.005], [.87, .195, .194, 0], [.74, .2, .2, 0], [.4, .2, .2, 0], [0, .2, .2, 0], [-.4, .2, .2, 0], [-.6, .195, .196, .003], [-.78, .179, .182, .013], [-.94, .153, .157, .032], [-1.08, .121, .124, .055], [-1.2, .086, .087, .078], [-1.28, .055, .054, .094], [-1.32, .03, .03, .102]];
export const LINER = { len: 2.62, r: .2, foot: -.37, door: [.93, -.02, -.2], hatch: [.52, -.12, .17], nav: 5 };

export function liner(id, q = 1) {
  const g = new Geo(q), L = LIV[id], n = Math.max(12, Math.round(28 * q)), fus = id === 'blue' ? 'fusB' : 'fusO', fin = id === 'blue' ? 'finB' : 'finO', hull = q < .7 ? HULL.filter((_, i) => ![2, 5, 9, 11, 14, 17].includes(i)) : HULL, light = '#e9eef4', grey = '#c3cbd6', dark = '#2a3140';
  g.paint(null, .22, 1); g.loft(hull.map(([x, h, w, y]) => Array.from({ length: n }, (_, k) => { const a = k / n * TAU; return [x, y - Math.cos(a) * h, Math.sin(a) * w]; })), { cap1: true, uv: (s, t) => uvOf(fus, (1.3 - hull[Math.round(s * (hull.length - 1))][0]) / 2.62, t) });
  // belly fairing
  g.mat(L.main, .28, 1); g.in(tr(-.02, -.1, 0), () => g.in(sc(.5, .125, .2), () => g.ball(1, 18, 10)));
  for (const s of [0, 1]) g.in(s ? I34() : MIR, () => {
    const mk = (a, col) => [col, a, 1], sec = [foil(.36, -.105, .1, .66, .12), foil(.27, -.1, .24, .53, .115), foil(.06, -.078, .56, .37, .105), foil(-.17, -.052, .92, .25, .1), foil(-.34, -.033, 1.17, .165, .1), foil(-.375, -.026, 1.215, .14, .1)];
    g.mat(light, .3, 1).loft(sec, { paint: (i, j) => (j < 1 || j > 12 ? mk(.18, '#f8fafc') : i > 3 ? mk(.25, L.main) : j > 6 ? mk(.35, '#cfd6e0') : mk(.3, light)) });
    g.mat(L.pop, .22, 1).loft([foil(-.375, -.026, 1.215, .14, .1).map(p => p), ...[[-.4, .012, 1.248, .13], [-.44, .08, 1.268, .11], [-.5, .17, 1.283, .08]].map(([x, y, z, c]) => FOIL.map(t => [x - t * c, y, z - th(t) * .05 * c - .002]).concat(FOIL.slice(1, -1).reverse().map(t => [x - t * c, y, z + th(t) * .05 * c + .002])))], { cap1: true });
    if (q > .6) for (const [x, z, l] of [[-.06, .34, .3], [-.17, .6, .25], [-.27, .86, .19]]) g.mat('#d5dbe4', .35, .9).in([tr(x - l * .25, -.105 + z * .055, z), sc(l * .5, .022, .016)], () => g.ball(1, 8, 6)); // flap rails
    // engine
    g.in(tr(.3, -.205, .47), () => { const e = (p, n) => g.in(rz(PI / 2), () => g.lathe(p.map(([r, x]) => [r, x]), n)), N = 26;
      g.mat('#e6ebf1', .12, 1); e([[.071, .015], [.083, .024], [.0945, .012], [.098, -.012]], N); g.mat(L.main, .2, 1); e([[.098, -.012], [.1015, -.09], [.098, -.17], [.088, -.245], [.0765, -.29]], N); g.mat('#8d96a5', .3, .8); e([[.0765, -.29], [.069, -.29], [.06, -.2]], N); g.mat('#6d7686', .3, .9); e([[.052, -.2], [.05, -.31], [.036, -.345], [.031, -.345], [.0, -.41]], 18); g.mat(dark, .7, .3); e([[.071, .015], [.071, -.05], [0, -.055]], N);
      if (q > .6) { g.mat('#ffffff', .3, 1); e([[.1022, -.05], [.1032, -.055], [.1032, -.085], [.1022, -.09]], N); }
      g.mat('#dfe5ec', .3, .9).loft([[.02, .09], [-.1, .12], [-.27, .118], [-.38, .1]].map(([x, y], i) => [[x, y - .035, .0], [x, y - .02, .012 - i * .001], [x, y + .025, .012 - i * .001], [x, y + .03, 0], [x, y + .025, -.012 + i * .001], [x, y - .02, -.012 + i * .001]])); });
    // tailplane
    g.mat(L.main, .28, 1).loft([foil(-.93, .085, .06, .3, .1), foil(-1.08, .1, .28, .2, .1), foil(-1.2, .113, .47, .12, .1), foil(-1.215, .114, .485, .1, .09)], { cap1: true });
  });
  // fin: root fairing and painted sides
  const fx = -1.41, fy = .13, fw = .62, fh = .62, o = [[-.7, .165], [-.84, .215], [-.94, .3], [-1.14, .68], [-1.17, .705], [-1.335, .705], [-1.355, .69], [-1.27, .14]];
  g.paint((x, y) => uvOf(fin, clamp((-.8 - x) / fw + .05), clamp(1 - (y - fy) / fh)), .25, 1).ext(q > .6 ? o : [o[0], o[2], o[3], o[5], o[7]], .034, q > .6 ? .012 : 0);
  if (q > .6) { g.mat('#39424f', .4, .7); for (const [x, y] of [[.5, .2], [-.12, .2], [.2, -.198]]) g.in([tr(x, y, 0), rz(y > 0 ? .35 : -.35)], () => g.box(.05, .045, .008, .003)); g.mat('#8d96a5', .3, .9).in([tr(-1.315, .1, 0), rz(PI / 2)], () => g.cyl(.022, .017, .02, 12)); g.mat('#1c2330', .5, .8); g.in(tr(.52, -.17, .11), () => g.box(.15, .012, .006)); }
  g.lamp(-.4, .0, -1.25, '#ff3b30', .075); g.lamp(-.4, .0, 1.25, '#2ee66b', .075); g.lamp(-1.34, .1, 0, '#ffffff', .07); g.lamp(-.05, .215, 0, '#ff4a3a', .11, 1); g.lamp(.99, -.27, 0, '#fff3cf', .12, 2);
  g.mat('#ff3b30', .2, 1, KIND.lamp).in(tr(-.05, .203, 0), () => g.ball(.014, 8, 6)); g.mat('#ff3b30', .2, 1, KIND.lamp).in(tr(-.395, -.005, -1.24), () => g.ball(.013, 8, 6)); g.mat('#2ee66b', .2, 1, KIND.lamp).in(tr(-.395, -.005, 1.24), () => g.ball(.013, 8, 6));
  // 1, 2 fans
  for (const s of [0, 1]) { g.part = 1 + s; g.mat('#aab3c1', .28, .9); const bl = q > .6 ? 14 : 8; for (let k = 0; k < bl; k++) g.in(rx(k / bl * TAU), () => { const w = .5 / bl; g.quad(...[[0, .018, -w * .05], [.006, .068, -w * .16], [-.014, .068, w * .17], [-.012, .018, w * .07]].map(p => g.v(...p, .82, 0, .55))); }); g.mat('#39424f', .3, 1).in([tr(-.012, 0, 0), rz(-PI / 2)], () => g.lathe([[.024, 0], [.019, .02], [.009, .036], [0, .041]], 14)); g.mat('#ffffff', .3, 1); g.tri(g.v(.0285, .002, .001, 1, 0, 0), g.v(.013, .0165, .003, .8, .6, 0), g.v(.015, .009, .0135, .8, .3, .5)); }
  // 3, 4 flaps, hinged at their front edge
  for (const s of [0, 1]) g.in(s ? I34() : MIR, () => { g.part = 3 + s; g.mat('#d7dee7', .3, 1).loft([[-.02, 0, 0, .135], [-.098, .0145, .225, .115], [-.178, .031, .5, .088]].map(([x, y, z, c]) => foil(x, y, z, c, .13)), { cap0: true, cap1: true }); });
  // 5 nose gear, 6, 7 main gear; origin at the hinge
  const wheel = (r, w) => { g.in(rx(PI / 2), () => { g.mat('#23272f', .75, .3).in(tr(0, -w / 2, 0), () => g.drum(r, w, r * .28, 14)); g.mat('#e6ebf1', .25, 1).in(tr(0, -w / 2 - .0015, 0), () => g.drum(r * .52, w + .003, r * .1, 10)); }); };
  g.part = 5; g.mat('#cfd6df', .25, 1).in(tr(0, -.17, 0), () => g.cyl(.011, .013, .17, 8)); g.in([tr(.014, -.11, 0), rz(-.5)], () => g.cyl(.006, .006, .11, 6)); for (const z of [-.02, .02]) g.in(tr(0, -.172, z), () => wheel(.036, .02)); g.mat('#fff6d8', .2, 1, KIND.lamp).in(tr(.018, -.085, 0), () => g.ball(.0115, 8, 6));
  for (const s of [0, 1]) g.in(s ? I34() : MIR, () => { g.part = 6 + s; g.mat('#cfd6df', .25, 1).in(tr(0, -.17, 0), () => g.cyl(.014, .017, .18, 8)); g.in([tr(0, -.12, -.002), rx(.55)], () => g.cyl(.007, .007, .12, 6)); g.in([tr(0, -.17, -.032), rx(PI / 2)], () => g.cyl(.008, .008, .064, 6)); for (const z of [-.026, .026]) g.in(tr(0, -.172, z), () => wheel(.05, .028)); });
  g.part = 0; return g.done();
}
// Matrices of the eight parts. fan: angle, flap and gear 0..1
export function poseLiner(m, fan, flap, gear) {
  const f = s => mul(m, chain(tr(.303, -.205, .47 * s), rx(fan * s))), fl = s => mul(m, chain(tr(-.225 - flap * .03, -.103 - flap * .016, .25 * s), rz(flap * .62))), u = 1 - gear, up = smooth(0, 1, u), hide = u > .985 ? .001 : 1;
  return [m, f(-1), f(1), fl(-1), fl(1), mul(m, chain(tr(.93, -.162, 0), rz(up * 1.62), sc(hide))), mul(m, chain(tr(-.07, -.148, -.2), rx(-up * 1.5), sc(hide))), mul(m, chain(tr(-.07, -.148, .2), rx(up * 1.5), sc(hide)))];
}

// ---------- helicopter ----------
export const HELI = { foot: -.335 };
export function heli(q = 1) {
  const g = new Geo(q), n = Math.max(12, Math.round(26 * q)), Y = '#ffc91f', dark = '#2a3140', red = '#e8432e';
  const S = [[.56, .012, .012, -.075], [.545, .06, .062, -.072], [.51, .108, .108, -.062], [.44, .16, .155, -.045], [.34, .2, .19, -.022], [.2, .226, .21, -.004], [.04, .232, .212, .002], [-.12, .22, .2, .006], [-.27, .182, .166, .03], [-.4, .124, .112, .066], [-.5, .078, .07, .094]], ring = (x, h, w, y) => Array.from({ length: n }, (_, k) => { const a = k / n * TAU, c = -Math.cos(a), s = Math.sin(a), e = .84; return [x, y + Math.sign(c) * Math.abs(c) ** e * h, Math.sign(s) * Math.abs(s) ** e * w]; });
  const glass = ['#7fd0dc', .05, 1, KIND.glass, .35]; g.mat(Y, .22, 1).loft(S.map(s => ring(...s)), { paint: (i, j) => { const v = (j + .5) / n, up = Math.abs(v - .5); return i < 4 && up < .335 && !(i >= 3 && up > .3) ? glass : i < 5 && up > .4 ? [red, .25, 1] : i === 4 && up < .3 && up > .06 ? glass : null; } });
  // window frames, doors, rescue lettering
  for (const s of [-1, 1]) { g.mat(dark, .3, 1).tube([[.5, .02, .085 * s], [.42, .085, .1 * s], [.3, .165, .11 * s], [.2, .206, .098 * s]], .006, 5); g.paint((x, y) => uvOf('heli', clamp(s > 0 ? (x + .28) / .52 : 1 - (x + .28) / .52), clamp((.11 - y) / .24)), .25, 1); const p = []; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 4; j++) { const x = -.28 + i * .52 / 6 * .98, y = .11 - j * .24 / 4, k = Math.max(0, S.findIndex(q => q[0] <= x)), a = S[k - 1], b = S[k], t = (a[0] - x) / (a[0] - b[0]), H = lerp(a[1], b[1], t), W = lerp(a[2], b[2], t), c = lerp(a[3], b[3], t), e = clamp(Math.abs(y - c) / H, 0, 1), z = W * (1 - e ** (2 / .84)) ** (.84 / 2) + .004; p.push(g.v(x, y, z * s, 0, (y - c) * 1.2, s)); } for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const k = i * 5 + j; g.quad(p[k], p[k + 5], p[k + 6], p[k + 1]); } }
  // tail boom, fin, engine housing
  g.mat(Y, .22, 1).tube([[-.42, .085, 0], [-.6, .108, 0], [-.85, .13, 0], [-1.06, .15, 0]], t => lerp(.082, .036, t ** .8), 14); g.mat(red, .25, 1).tube([[-.74, .1205, 0], [-.8, .1258, 0]], t => .0625 - .004 * t, 14); g.mat(red, .25, 1).ext([[-.96, .16], [-1.13, .43], [-1.215, .43], [-1.17, .15], [-1.2, -.02], [-1.14, -.03], [-1.02, .11]], .03, .011); g.mat('#ffffff', .25, 1).ext([[-1.085, .355], [-1.13, .43], [-1.215, .43], [-1.203, .355]].map(p => p), .0325, .004);
  for (const s of [-1, 1]) g.mat(Y, .22, 1).in([tr(-.92, .125, .1 * s), sc(1, 1, 1)], () => { g.box(.095, .012, .17, .005); g.mat(red, .25, 1).in(tr(-.005, .012, .088 * s), () => g.box(.12, .08, .012, .005)); });
  g.mat('#f3f5f7', .28, 1).in([tr(-.07, .24, 0), sc(.27, .078, .12)], () => g.ball(1, 18, 10)); g.mat(dark, .4, .8); for (const s of [-1, 1]) g.in([tr(-.29, .245, .055 * s), rz(PI / 2 + .1), rx(.2 * s)], () => g.cyl(.03, .024, .07, 12, 0)); for (const s of [-1, 1]) g.in([tr(.12, .25, .05 * s), rz(-1.2)], () => g.cyl(.03, .03, .02, 12)); g.mat('#9aa4b2', .25, 1).in(tr(-.02, .29, 0), () => g.cyl(.02, .016, .1, 10));
  // skids
  for (const s of [-1, 1]) { g.mat('#39424f', .35, .9).tube([[.46, -.262, .2 * s], [.41, -.31, .2 * s], [.34, -.322, .2 * s], [-.34, -.322, .2 * s]], .0125, 8); for (const x of [.2, -.18]) g.tube([[x, -.19, .1 * s], [x, -.25, .165 * s], [x, -.322, .2 * s]], .0105, 7); }
  g.mat('#dfe5ec', .2, 1).in([tr(.39, -.235, 0), rz(-1.1)], () => { g.lathe([[0, -.03], [.03, -.024], [.042, .012], [.036, .014]], 14); g.mat('#fff3c4', .15, 1, KIND.lamp).in(tr(0, .009, 0), () => g.cyl(.036, .036, .002, 14)); }); g.mat(dark, .4, .7).in(tr(.37, -.21, 0), () => g.box(.03, .05, .03, .005));
  g.lamp(.42, -.25, 0, '#fff3c4', .17, 2); g.lamp(-1.2, .43, 0, '#ff4a3a', .09, 1); g.lamp(0, -.02, -.24, '#ff3b30', .05); g.lamp(0, -.02, .24, '#2ee66b', .05);
  g.part = 1; g.mat('#dfe5ec', .25, 1).in(tr(0, -.012, 0), () => g.drum(.04, .032, .01, 14)); for (let k = 0; k < 4; k++) g.in(ry(k / 4 * TAU), () => { g.mat('#5b6575', .3, .9).in(tr(.075, .004, 0), () => g.box(.09, .012, .028, .004)); g.mat('#39424f', .35, .9).loft([[.1, .02, 0], [.45, .026, -.003], [.74, .024, -.012]].map(([x, w, y]) => [[x, y + .004, -w], [x, y + .01, 0], [x, y + .004, w], [x, y - .002, 0]]), { cap0: true, cap1: true }); g.mat(Y, .3, 1).loft([[.655, .0255, -.0085], [.72, .0252, -.0115]].map(([x, w, y]) => [[x, y + .0045, -w], [x, y + .0112, 0], [x, y + .0045, w], [x, y - .0028, 0]])); });
  g.part = 2; g.mat('#dfe5ec', .25, 1).in(rx(PI / 2), () => g.drum(.018, .03, .005, 10)); for (let k = 0; k < 3; k++) g.in([rz(k / 3 * TAU), tr(.09, 0, .012)], () => { g.mat('#39424f', .35, .9).box(.15, .03, .008, .003); g.mat(red, .3, 1).in(tr(.06, 0, 0), () => g.box(.02, .0305, .0085, .003)); });
  g.part = 0; return g.done();
}
export const poseHeli = (m, rot) => [m, mul(m, chain(tr(-.02, .4, 0), rz(-.03), ry(rot))), mul(m, chain(tr(-1.13, .3, .045), rz(-rot * 2.3)))];
