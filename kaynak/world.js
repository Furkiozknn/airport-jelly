// Draws the stage: shadow picture, the picture seen through the jelly, then the final frame.
import { B, FLOOR, G, H, I34, TAU, at, clamp, damp, hyp, lerp, look, mul4, norm, ortho, persp } from './core.js';
import { openGfx } from './gfx.js';
import * as J from './jelly.js';
import { coast, landMesh } from './land.js';
import { atlas, caustic, glowData, groundMap } from './paint.js';
import { buildIsland } from './island.js';
import { liner, heli } from './planes.js';
import * as V from './vehicles.js';
import { fish } from './fishes.js';
import { bolt, cloud, hoop } from './toys.js';
import { rgb } from './kit.js';

export const W = { g: null, models: {}, stage: 1, scale: 1, view: null, stats: { draws: 0, tris: 0 } };
const MAX = 1024, mats = new Float32Array(MAX * 12), SLOT = 16, SUNK = 8, inst = new Float32Array(48 * (SLOT + SUNK) * 4), FMAX = 2600, fxB = new ArrayBuffer(FMAX * 128), fF = new Float32Array(fxB), fC = new Uint8Array(fxB), fr = new Float32Array(112), vpR = new Float32Array(16), I0 = I34();
let nm = 64, lists = [], nf = 0, nu = 0, g, buf = {}, tx = {}, pp = {}, gr = {}, shell, dirty = true, jigOn = 2, turn = 0, fresh = 2;

// ---------- light and colour ----------
export const JELLY = { ocean: { sig: [.42, .082, .068], tin: [.04, .6, .66] }, mint: { sig: [.34, .055, .2], tin: [.12, .7, .42] }, grape: { sig: [.17, .42, .1], tin: [.5, .2, .74] } };
const DAY = { sunC: [1.12, 1.02, .86], sky: [.46, .52, .6], gnd: [.34, .31, .26], flo: [1.02, .95, .82], bak: [1.0, .945, .83], ref: 1, exp: .93, box: [1.15, 1.12, 1.05], cau: .95, spec: 1 };
const NIGHT = { sunC: [.15, .19, .4], sky: [.07, .08, .2], gnd: [.03, .03, .08], flo: [.026, .023, .115], bak: [.02, .016, .1], ref: .8, exp: 1.25, box: [.26, .3, .62], cau: .35, spec: .8 };
const cur = { sig: [...JELLY.ocean.sig], tin: [...JELLY.ocean.tin] }; export const sunDir = norm([-.62, .74, .1]);
const mix = (k, n, i) => lerp(DAY[k][i], NIGHT[k][i], n);

export async function openWorld(make, o) {
  g = W.g = await openGfx(make, o); const lite = g.lite, q = lite ? .55 : 1; W.lite = lite; if (lite) J.tune.rate = 120; const mesh = (name, m) => { const q = W.models[name] = { name, no: Object.keys(W.models).length, vb: g.buf('v', m.data), ib: g.buf('i', m.index), count: m.count, lamps: m.lamps || [], a: [], b: [] }; if (lite && m.count > 2400) { const [a, b] = bulk(m, name === 'island' ? .06 : .08, .17); q.ibF = g.buf('i', a); q.cF = a.length; q.ibS = g.buf('i', b); q.cS = b.length; } return q; };
  const land = lite ? landMesh(65, 5) : landMesh(181), dry = []; { const F = new Float32Array(land.data.buffer), I = land.index; for (let i = 0; i < I.length; i += 3) if (Math.max(F[I[i] * 4 + 1], F[I[i + 1] * 4 + 1], F[I[i + 2] * 4 + 1]) > -.3) dry.push(I[i], I[i + 1], I[i + 2]); } buf.land = g.buf('v', land.data); buf.landI = g.buf('i', land.index); buf.dryI = g.buf('i', new Uint32Array(dry)); buf.landN = land.count; buf.dryN = dry.length;
  const N = lite ? 49 : 97; J.makeWater(N, (x, z) => coast(x, z) > .15); shell = J.shellMesh(N, lite ? 6 : 14, lite ? 4 : 6, lite ? 2 : 3, (x, z) => coast(x, z) > .8); buf.sh = g.buf('v', shell.data); buf.shI = g.buf('i', shell.index); buf.shD = g.buf('v', shell.dyn.byteLength); g.write(buf.shD, shell.dyn);
  const isl = buildIsland(q, lite); W.palms = isl.palms; mesh('island', isl.main); mesh('sea', isl.sea); yield_(); mesh('blue', liner('blue', q)); mesh('orange', liner('orange', q)); mesh('heli', heli(q)); for (const k of ['shuttle', 'tractor', 'tug', 'tanker', 'stairs', 'boat', 'cone']) mesh(k, V[k](q)); for (let i = 0; i < 6; i++) mesh('pawn' + i, V.pawn(i, q)); for (let i = 0; i < 8; i++) mesh('case' + i, V.suitcase(i, q)); for (let i = 0; i < 3; i++) mesh('fish' + i, fish(i, q)); for (const k of ['blue', 'orange', 'heli']) mesh('hoop' + k, hoop(k, q)); mesh('cloud', cloud(q)); mesh('bolt', bolt(q));
  const cnv = (c, mips = true) => g.tex({ w: c.width, h: c.height, src: c, mips }); tx.atl = cnv(atlas(2048)); tx.gnd = cnv(groundMap(lite ? 100 : 160)); tx.glo = g.tex({ w: 256, h: 256, mips: true }); g.data(tx.glo, glowData(256)); g.mip(tx.glo); tx.cau = cnv(caustic(lite ? 128 : 256)); const S = lite ? 1024 : 2048; W.shadow = S; tx.sh = g.tex({ w: S, h: S, fmt: 'shadow', rt: true }); tx.jig = g.tex({ w: 17, h: 7, d: 17, fmt: 'rgba16f' }); tx.mat = g.tex({ w: 192, h: MAX / 64, fmt: 'rgba32f' }); g.data(tx.jig, J.bodyTexture());
  buf.f = g.buf('u', 448); buf.in = g.buf('v', inst.byteLength); buf.fx = g.buf('v', fxB.byteLength); { const I = new Uint32Array(FMAX * 6); for (let i = 0; i < FMAX; i++) I.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); buf.fxI = g.buf('i', I); }
  const sL = g.sampler({ clamp: true, aniso: lite ? 2 : 8 }), sJ = g.sampler({ clamp: true }), sR = g.sampler({}), sC = g.sampler({ cmp: true, clamp: true }); W.smp = { sL, sJ, sR, sC };
  const vb = [{ stride: 28, at: [[0, 0, 'f3'], [1, 12, 'n8'], [2, 16, 'u16'], [3, 20, 'c8'], [4, 24, 'c8']] }, { stride: 16, inst: true, at: [[5, 0, 'f4']] }], vL = [{ stride: 16, at: [[0, 0, 'f3'], [1, 12, 'n8']] }], vS = [...vL, { stride: 12, at: [[2, 0, 'f3']] }], vF = [{ stride: 32, at: [[0, 0, 'f3'], [1, 12, 'f2'], [2, 20, 'c8'], [3, 24, 'f2']] }];
  pp.sol = g.pipe({ sh: 'solid', vb, cull: 'back' }); pp.solU = g.pipe({ sh: 'solid', vs: 'vsU', fs: 'fsU', vb, to: 'rgba8', cull: 'back' }); pp.solS = g.pipe({ sh: 'solid', vs: 'vsS', vb: [{ ...vb[0], at: vb[0].at.filter(a => a[0] !== 3) }, vb[1]], to: null, depth: 'shadow', cull: 'none', bias: 2, slope: 2 });
  pp.gnd = g.pipe({ sh: 'ground', vb: vL, cull: 'back' }); pp.gndU = g.pipe({ sh: 'ground', vs: 'vsU', fs: 'fsU', vb: vL, to: 'rgba8', cull: 'back' }); pp.shell = g.pipe({ sh: 'shell', vb: vS, cull: 'back' }); pp.std = g.pipe({ sh: 'studio' }); pp.stdU = g.pipe({ sh: 'studio', to: 'rgba8' }); pp.flo = g.pipe({ sh: 'studio', fs: 'fsM', to: 'rgba8', depth: null }); pp.fx = g.pipe({ sh: 'fx', vb: vF, blend: true, write: false }); pp.fxU = g.pipe({ sh: 'fx', vs: 'vsU', vb: vF, blend: true, write: false, to: 'rgba8' });
  const T = { F: buf.f, tSh: tx.sh, sSh: sC }; // the shadow pass may not see its own target
  tx.sh0 = g.tex({ w: 1, h: 1, fmt: 'shadow', rt: true }); gr.solS = g.group('solid', { ...T, tSh: tx.sh0, tMat: tx.mat, tJig: tx.jig, tAtl: tx.atl, sLin: sL, sJig: sJ }); gr.sol = g.group('solid', { ...T, tMat: tx.mat, tJig: tx.jig, tAtl: tx.atl, sLin: sL, sJig: sJ }); gr.gnd = g.group('ground', { ...T, tJig: tx.jig, tGnd: tx.gnd, tCau: tx.cau, sLin: sL, sJig: sJ, sRep: sR, tGlo: tx.glo }); tx.flo0 = g.tex({ w: 1, h: 1, rt: true }); tx.flo = g.tex({ w: lite ? 256 : 512, h: lite ? 256 : 512, rt: true }); gr.std = g.group('studio', { ...T, tCau: tx.cau, sRep: sR, tFlo: tx.flo, sLin: sL }); gr.flo = g.group('studio', { ...T, tSh: tx.sh0, tCau: tx.cau, sRep: sR, tFlo: tx.flo0, sLin: sL }); gr.fx = g.group('fx', { F: buf.f });
  for (let i = 0; i < 64; i++) mats.set(I0, i * 12); return g;
}
const yield_ = () => {};
// Index lists without the tiny pieces. Phones skip those in the shadow picture, and also when the camera is far away
function bulk(m, ...min) {
  const F = new Float32Array(m.data.buffer), I = m.index, up = new Uint32Array(m.n).map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < I.length; i += 3) { const a = top(I[i]); up[top(I[i + 1])] = a; up[top(I[i + 2])] = a; }
  const b = new Map(); for (let i = 0; i < m.n; i++) { const k = top(i); let q = b.get(k); if (!q) b.set(k, q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let j = 0; j < 3; j++) { const v = F[i * 7 + j]; if (v < q[j]) q[j] = v; if (v > q[j + 3]) q[j + 3] = v; } } for (const q of b.values()) q.d = hyp(hyp(q[3] - q[0], q[4] - q[1]), q[5] - q[2]); return min.map(e => { const out = []; for (let i = 0; i < I.length; i += 3) if (b.get(top(I[i])).d > e) out.push(I[i], I[i + 1], I[i + 2]); return new Uint32Array(out); });
}
export function resize(w, h, rs) { // drawing size and the smaller picture behind the jelly
  w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h)); const a = Math.max(8, Math.round(w * rs)), b = Math.max(8, Math.round(h * rs)); g.size(w, h); if (tx.rc && tx.rc.w === a && tx.rc.h === b) return; if (tx.rc) { g.free(tx.rc); g.free(tx.rd); } tx.rc = g.tex({ w: a, h: b, fmt: 'rgba8', rt: true }); tx.rd = g.tex({ w: a, h: b, fmt: 'depth', rt: true }); fresh = 2;
  gr.sh = g.group('shell', { F: buf.f, tSh: tx.sh, sSh: W.smp.sC, tJig: tx.jig, tRc: tx.rc, tRd: tx.rd, sLin: W.smp.sL, sJig: W.smp.sJ, tGlo: tx.glo, tCau: tx.cau, sRep: W.smp.sR });
}

// ---------- this frame's things ----------
export const islandPart = (i, m) => mats.set(m, i * 12);
// ms: one matrix per part. jig: follows the jelly. where: 1 above, 2 inside the jelly, 3 both
export function put(name, ms, jig = 1, glow = 0, where = 1) {
  const M = W.models[name], n = ms.length === 12 && typeof ms[0] === 'number' ? 1 : ms.length; if (nm + n > MAX) return; if (n === 1 && typeof ms[0] === 'number') mats.set(ms, nm * 12); else for (let i = 0; i < n; i++) mats.set(ms[i], (nm + i) * 12); const r = [nm, jig, glow, 0]; if (where & 1) M.a.push(r); if (where & 2) M.b.push(r); nm += n;
  if (M.lamps.length && where & 1) for (const l of M.lamps) lampAt(M, l, typeof ms[0] === 'number' ? ms : ms[l.part], jig);
}
let lampK = 0; const tmp = [0, 0, 0];
function lampAt(M, l, m, jig) { const p = at(m, l.p[0], l.p[1], l.p[2]); if (jig) { J.moved(p[0], p[1], p[2], tmp); p[0] += tmp[0] * jig; p[1] += tmp[1] * jig; p[2] += tmp[2] * jig; } const b = l.blink === 1 ? (((G.t * .9 + p[0] * .13) % 1 + 1) % 1 < .16 ? 1.5 : .05) : 1, k = (l.blink === 1 ? .55 + lampK * .6 : l.blink === 2 ? .12 + lampK * .9 : lampK * .85) * b; if (k > .02) glow(p[0], p[1], p[2], l.s * (1 + lampK * .5), l.c, k); }

// ---------- light, smoke and ink ----------
let R3 = [1, 0, 0], U3 = [0, 1, 0], E3 = [0, 0, 1], F3 = [0, 0, -1];
function corner(o, x, y, z, u, v, r, gg, b, a, k, w) { fF[o] = x; fF[o + 1] = y; fF[o + 2] = z; fF[o + 3] = u; fF[o + 4] = v; const c = (o + 5) * 4; fC[c] = r; fC[c + 1] = gg; fC[c + 2] = b; fC[c + 3] = a; fF[o + 6] = k; fF[o + 7] = w; }
// under: drawn into the picture behind the jelly. Those are stored from the end of the buffer
const slot = under => (nf + nu >= FMAX ? -1 : (under ? FMAX - ++nu : nf++) * 32), B8 = v => Math.max(0, Math.min(255, v * 255)) | 0;
export function sprite(x, y, z, s, c, a = 1, cover = 1, kind = 0, v = 0, rot = 0, under = false, near = 0) { const o = slot(under); if (o < 0) return; if (near) { const dx = E3[0] - x, dy = E3[1] - y, dz = E3[2] - z, l = near / (hyp(dx, dy, dz) || 1); x += dx * l; y += dy * l; z += dz * l; } const k = Math.cos(rot) * s, e = Math.sin(rot) * s, r = B8(c[0] * a), q = B8(c[1] * a), b = B8(c[2] * a), al = B8(a * cover); for (let i = 0; i < 4; i++) { const u = i === 0 || i === 3 ? -1 : 1, w = i < 2 ? -1 : 1, p = u * k - w * e, t = u * e + w * k; corner(o + i * 8, x + R3[0] * p + U3[0] * t, y + R3[1] * p + U3[1] * t, z + R3[2] * p + U3[2] * t, u, w, r, q, b, al, kind, v); } }
export const glow = (x, y, z, s, c, a) => sprite(x, y, z, s, c, a, 0, 0, 0, 0, false, .18);
// Lying on the ground or the water
export function decal(x, y, z, s, c, a = 1, cover = 1, kind = 1, v = .8, rot = 0) { const o = slot(false); if (o < 0) return; const k = Math.cos(rot) * s, e = Math.sin(rot) * s, r = B8(c[0] * a), q = B8(c[1] * a), b = B8(c[2] * a), al = B8(a * cover); for (let i = 0; i < 4; i++) { const u = i === 0 || i === 3 ? -1 : 1, w = i < 2 ? -1 : 1; corner(o + i * 8, x + u * k - w * e, y, z + u * e + w * k, u, w, r, q, b, al, kind, v); } }
// Ribbon through points facing the camera
export function ribbon(P, w, c, a = 1, cover = 1, v = .5, flow = 0, kind = 2) { let L = flow, px, py, pz, pl; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[Math.min(P.length - 1, i + 1)], o = P[Math.max(0, i - 1)], dx = q[0] - o[0], dy = q[1] - o[1], dz = q[2] - o[2], ex = E3[0] - p[0], ey = E3[1] - p[1], ez = E3[2] - p[2]; let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const l = w / (hyp(sx, sy, sz) || 1); sx *= l; sy *= l; sz *= l; if (i) { const s = slot(false); if (s < 0) return; const n = L + hyp(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]), k0 = P[i - 1][3] ?? 1, k1 = p[3] ?? 1, f = (t, m) => B8(c[t] * a * m), z = m => B8(a * cover * m); corner(s, ...pl[0], L, 1, f(0, k0), f(1, k0), f(2, k0), z(k0), kind, v); corner(s + 8, p[0] + sx, p[1] + sy, p[2] + sz, n, 1, f(0, k1), f(1, k1), f(2, k1), z(k1), kind, v); corner(s + 16, p[0] - sx, p[1] - sy, p[2] - sz, n, -1, f(0, k1), f(1, k1), f(2, k1), z(k1), kind, v); corner(s + 24, ...pl[1], L, -1, f(0, k0), f(1, k0), f(2, k0), z(k0), kind, v); L = n; } pl = [[p[0] + sx, p[1] + sy, p[2] + sz], [p[0] - sx, p[1] - sy, p[2] - sz]]; } }
// Cone of light from a to b
export function beam(a, b, w, c, k) { const o = slot(false); if (o < 0) return; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e = [E3[0] - a[0], E3[1] - a[1], E3[2] - a[2]]; let s = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]; const l = hyp(...s) || 1; s = s.map(v => v / l); const r = B8(c[0] * k), q = B8(c[1] * k), z = B8(c[2] * k); [[a, -.12, -1, 0], [a, .12, 1, 0], [b, 1, 1, 1], [b, -1, -1, 1]].forEach(([p, t, u, v], i) => corner(o + i * 8, p[0] + s[0] * w * t, p[1] + s[1] * w * t, p[2] + s[2] * w * t, u, v, r, q, z, 0, 9, 0)); }

export function begin(view) { nm = 64; nf = nu = 0; for (const k in W.models) { const m = W.models[k]; m.a.length = m.b.length = 0; } const L = look(view.eye, view.to, view.up); W.view = view; W.cam = L; R3 = L.r; U3 = L.u; E3 = view.eye; F3 = L.f; lampK = G.night; }
export const onScreen = (x, y, z) => { const m = W.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5, w]; };
export function setCamera(view, asp) { const L = look(view.eye, view.to, view.up); W.vp = mul4(persp(view.ty, asp, view.near, view.far), L.v); W.asp = asp; return L; }
// Ray through a point of the screen (0..1)
export function ray(sx, sy) { const v = W.view, L = W.cam, a = (sx * 2 - 1) * v.ty * W.asp, b = (1 - sy * 2) * v.ty; return norm([L.f[0] + L.r[0] * a + L.u[0] * b, L.f[1] + L.r[1] * a + L.u[1] * b, L.f[2] + L.r[2] * a + L.u[2] * b]); }

export function render(dt) {
  const n = G.night, st = W.stage, v = W.view, L = W.cam, asp = g.w / g.h, J0 = JELLY[G.jelly]; for (let i = 0; i < 3; i++) { cur.sig[i] = damp(cur.sig[i], J0.sig[i], 5, dt); cur.tin[i] = damp(cur.tin[i], J0.tin[i], 5, dt); }
  const sd = st ? sunDir : norm([-.45, .8, .42]), sv = look([sd[0] * 40, sd[1] * 40, sd[2] * 40], [0, st ? .4 : 0, 0], [0, 0, -1]), sp = st ? ortho(15.2, 12.6, 20, 62) : ortho(3.2, 3.2, 30, 50); setCamera(v, asp); fr.set(W.vp, 0); fr.set(mul4(sp, sv.v), 16);
  const tw = v.ty * asp, set = (i, a, b, c, d) => { fr[32 + i * 4] = a; fr[33 + i * 4] = b; fr[34 + i * 4] = c; fr[35 + i * 4] = d; }, wd = G.windA; set(0, ...v.eye, G.t % 3600); set(1, ...L.f, G.wind); set(2, L.r[0] * tw, L.r[1] * tw, L.r[2] * tw, Math.cos(wd)); set(3, L.u[0] * v.ty, L.u[1] * v.ty, L.u[2] * v.ty, Math.sin(wd)); set(4, ...sd, lerp(DAY.spec, NIGHT.spec, n)); set(5, mix('sunC', n, 0), mix('sunC', n, 1), mix('sunC', n, 2), n); set(6, mix('sky', n, 0), mix('sky', n, 1), mix('sky', n, 2), lerp(DAY.ref, NIGHT.ref, n)); set(7, mix('gnd', n, 0), mix('gnd', n, 1), mix('gnd', n, 2), lerp(DAY.exp, NIGHT.exp, n)); W.floor = st ? FLOOR : -.36; set(8, mix('flo', n, 0), mix('flo', n, 1), mix('flo', n, 2), st ? FLOOR : -.36); set(9, mix('bak', n, 0), mix('bak', n, 1), mix('bak', n, 2), st ? 1 : 0); set(10, ...cur.sig, B); set(11, ...cur.tin, H); set(12, -.45, -1.12, .5, .2); set(13, mix('box', n, 0), mix('box', n, 1), mix('box', n, 2), lerp(DAY.cau, NIGHT.cau, n)); set(14, tx.rc.w, tx.rc.h, g.w, g.h); const a = v.far * v.near / (v.far - v.near), b = v.far / (v.far - v.near); if (J.energy() || J.grab.on) jigOn = 2; set(15, a, b, 1 / W.shadow, jigOn > 0 ? 1 : 0);
  // the island always comes first
  const isl = W.models.island, sea = W.models.sea; if (st) { isl.a.push([0, 1, 0, 0]); sea.b.push([0, 1, 0, 0]); for (const l of isl.lamps) if (lampK > .01 || l.blink === 1) lampAt(isl, l, mats.subarray(l.part * 12, l.part * 12 + 12), 1); }
  let c = 0; for (const k in W.models) { const m = W.models[k]; m.oa = m.no * (SLOT + SUNK); m.ob = m.oa + SLOT; if (m.a.length > SLOT) m.a.length = SLOT; if (m.b.length > SUNK) m.b.length = SUNK; for (let i = 0; i < m.a.length; i++) inst.set(m.a[i], (m.oa + i) * 4); for (let i = 0; i < m.b.length; i++) inst.set(m.b[i], (m.ob + i) * 4); c = m.ob + SUNK; } // every model keeps its place
  // Phones and slow computers redraw the shadows and the picture behind the jelly in turns; the shell shifts the older picture into place
  if (st !== W.was) { W.was = st; fresh = 2; } const alt = (g.lite || W.thrift) && W.alt !== 0 && !fresh, odd = turn++ & 1; let dv = 0; for (let i = 0; i < 16; i++) dv += Math.abs(W.vp[i] - vpR[i]); const doR = st && (!alt || odd || dv > .8), doS = !alt || !odd; if (fresh) fresh--; if (doR) vpR.set(W.vp); fr.set(vpR, 96);
  let sc; if (doR) { const m = jigOn > 0 ? 1.7 : .5; let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (let i = 0; i < 8; i++) { const s = onScreen(i & 1 ? B + m : -B - m, i & 2 ? m : -H - .3, i & 4 ? B + m : -B - m); if (!(s[2] > .5)) { x0 = y0 = 0; x1 = y1 = 1; break; } x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); } const w = tx.rc.w, h = tx.rc.h, a = clamp(Math.floor(x0 * w) - 3, 0, w - 1), b = clamp(Math.floor(y0 * h) - 3, 0, h - 1); sc = [a, b, clamp(Math.ceil(x1 * w) + 3, a + 1, w) - a, clamp(Math.ceil(y1 * h) + 3, b + 1, h) - b]; }
  g.write(buf.f, fr); g.data(tx.mat, mats.subarray(0, Math.ceil(nm / 64) * 64 * 12).length ? pad(Math.ceil(nm / 64)) : mats, Math.ceil(nm / 64)); g.write(buf.in, inst.subarray(0, c * 4)); if (nf) g.write(buf.fx, fF.subarray(0, nf * 32)); if (nu) g.write(buf.fx, fF.subarray((FMAX - nu) * 32), (FMAX - nu) * 128);
  if (jigOn > 0) { g.data(tx.jig, J.bodyTexture()); jigOn--; } if (!J.water.calm || dirty) { J.shellHeights(shell); g.write(buf.shD, shell.dyn); dirty = !J.water.calm; }
  const s = W.stats; s.draws = s.tris = 0; const afar = hyp(hyp(v.eye[0] - v.to[0], v.eye[1] - v.to[1]), v.eye[2] - v.to[2]) > 17, solids = (p, under, shade) => { for (const k in W.models) { const m = W.models[k], q = under ? m.b.length : m.a.length, n = shade && m.cS || afar && m.cF || m.count; if (!q) continue; p.vb(0, m.vb); p.vb(1, buf.in, (under ? m.ob : m.oa) * 16); p.ib(shade && m.ibS || afar && m.ibF || m.ib); p.draw(n, q); s.draws++; s.tris += n / 3 * q; } }, land = (p, all) => { p.vb(0, buf.land); p.ib(all ? buf.landI : buf.dryI); const q = all ? buf.landN : buf.dryN; p.draw(q); s.draws++; s.tris += q / 3; };
  const key = n * 9 + cur.sig[0] * 13 + cur.sig[1] * 7 + cur.tin[0] * 31 + cur.tin[1] * 17, doF = st && !(Math.abs(key - W.rug) < 1e-4); if (doF) W.rug = key;
  g.frame(() => {
    if (doF) g.pass({ to: tx.flo, clear: [0, 0, 0, 1] }, p => { p.pipe(pp.flo); p.group(gr.flo); p.draw(3); });
    if (doS) g.pass({ to: null, depth: tx.sh }, p => { p.pipe(pp.solS); p.group(gr.solS); solids(p, false, true); });
    if (doR) g.pass({ to: tx.rc, clear: [0, 0, 0, 1], depth: tx.rd, sc }, p => { p.pipe(pp.gndU); p.group(gr.gnd); land(p, true); p.pipe(pp.solU); p.group(gr.sol); solids(p, true); p.pipe(pp.stdU); p.group(gr.std); p.draw(3); if (nu) { p.pipe(pp.fxU); p.group(gr.fx); p.vb(0, buf.fx); p.ib(buf.fxI); p.draw(nu * 6, 1, (FMAX - nu) * 6); } });
    g.pass({ to: 'canvas', clear: [0, 0, 0, 1] }, p => { p.pipe(pp.sol); p.group(gr.sol); solids(p, false); if (st) { p.pipe(pp.gnd); p.group(gr.gnd); land(p, false); p.pipe(pp.shell); p.group(gr.sh); p.vb(0, buf.sh); p.vb(1, buf.shD); p.ib(buf.shI); p.draw(shell.count); s.draws++; s.tris += shell.count / 3; } p.pipe(pp.std); p.group(gr.std); p.draw(3); if (nf) { p.pipe(pp.fx); p.group(gr.fx); p.vb(0, buf.fx); p.ib(buf.fxI); p.draw(nf * 6); s.draws++; } });
  });
}
// The matrix texture holds 64 matrices per row, three texels each
const row = new Float32Array(192 * 4 * (MAX / 64)); const pad = r => { row.set(mats.subarray(0, r * 64 * 12)); return row; };
export const flush = () => { dirty = true; jigOn = 2; };
