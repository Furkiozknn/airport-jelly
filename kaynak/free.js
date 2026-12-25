// The living diorama: watch the airport work, carry its planes about, pull the jelly, follow anything.
import { B, FLY, G, GY, H, PI, TAU, clamp, damp, hyp, lerp, save, wrapPi } from './core.js';
import { PZ, makeHeli, makeOps, puff, smokes } from './ops.js';
import * as W from './world.js';
import * as J from './jelly.js';
import * as Life from './life.js';
import * as View from './view.js';
import { audio } from './audio.js';
import { UI, ui } from './ui.js';

export const Free = { ops: null, heli: null, follow: null, spin: true, held: new Map(), cam: 0, fy: 0, fp: 0, fz: 1, idle: 0 };
const VIEWS = [{ yaw: .62, pitch: .5 }, { yaw: -.55, pitch: .34 }, { yaw: 0, pitch: 1.18 }, { yaw: 2.6, pitch: .46 }, { yaw: .15, pitch: .13, side: 1 }];
export function ready() { if (Free.ops) return; Free.ops = makeOps(); Free.heli = makeHeli(); const px = p => clamp(p.x / 12, -1, 1) * 12; Free.ops.say = (e, p) => { if (G.mode !== 'free') return; const n = { touch: 'chirp', takeoff: 'takeoff', dock: 'dong', push: 'push' }[e]; if (n) audio.play(n, e === 'takeoff' ? .4 : .32, px(p)); }; }
export function reset() { ready(); Free.ops.reset(); Free.heli = makeHeli(); J.resetBody(); smokes.length = 0; Free.follow = null; Free.held.clear(); }
const block = [-1, 1].flatMap(a => [-1, 1].flatMap(b => [[a * B, .6, b * B], [a * B, -H, b * B]]));
// Whole block inside a rectangle of the screen
export function home(rect, asp, o = {}, rate = 2, snap = false) { const v = { fov: 26, x: 0, y: -1.4, z: 0, yaw: View.cam.yaw, pitch: .5, ...o }; const c = View.fit({ ...v, yaw: v.yaw }, v.side ? block : ring(asp), rect, asp); View.want(c, rate, snap); Free.dist = c.dist; }
// Fits the turning circle, so the block never leaves the picture while it spins
const ring = () => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, r = B * 1.36; return [Math.cos(a) * r, i & 1 ? .8 : -H, Math.sin(a) * r]; });
export function camera(n, rect, asp) { Free.follow = null; Free.cam = n === undefined ? (Free.cam + 1) % VIEWS.length : n; Free.spin = Free.cam === 0; const v = VIEWS[Free.cam]; home(rect, asp, { ...v, yaw: View.cam.yaw + wrapPi(v.yaw - View.cam.yaw) }, 2.2); }

// ---------- touching things ----------
const things = () => { const O = Free.ops, L = O.planes.map(p => ({ id: p.id, x: p.m ? p.m[3] : p.x, y: p.m ? p.m[7] : p.y, z: p.m ? p.m[11] : p.z, r: 1.25, o: p })); const h = Free.heli; if (h.m) L.push({ id: 'heli', x: h.m[3], y: h.m[7], z: h.m[11], r: .95, o: h }); L.push({ id: 'boat', x: Life.boat.x, y: .25, z: Life.boat.z, r: .7, o: Life.boat }); for (const k in O.S) { const s = O.S[k]; L.push({ id: k, x: s.x, y: GY + .15, z: s.z, r: .42, o: s }); } return L; };
export function hit(sx, sy) { // nearest thing under the finger, else where the block is touched
  const d = W.ray(sx, sy), e = W.W.view.eye, px = 2 * Math.tan(View.cam.fov * PI / 360) / innerHeight; let b = null, bt = 1e9; for (const t of things()) { const v = [t.x - e[0], t.y - e[1], t.z - e[2]], k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (k < 0) continue; const m = hyp(v[0] - d[0] * k, v[1] - d[1] * k, v[2] - d[2] * k), r = Math.max(t.r * .72, k * px * (UI.touch ? 24 : 14)); if (m < r && k - (r - m) < bt) { bt = k - (r - m); b = { k: 'thing', ...t, d: k }; } }
  let s = null, st = 1e9; const top = (0 - e[1]) / d[1]; if (top > 0) { const x = e[0] + d[0] * top, z = e[2] + d[2] * top; if (Math.abs(x) < B && Math.abs(z) < B) { st = top; s = { k: Life_land(x, z) ? 'land' : 'water', x, y: 0, z, d: top }; } } for (const [a, i] of [[0, 0], [2, 2]]) for (const q of [-B, B]) { const t = (q - e[a]) / d[a]; if (t <= 0 || t > st) continue; const p = [0, 1, 2].map(j => e[j] + d[j] * t); if (p[1] < 0 && p[1] > -H && Math.abs(p[2 - i]) < B) { st = t; s = { k: 'side', x: p[0], y: p[1], z: p[2], d: t }; } }
  if (b && (!s || bt < st + 1.4)) return b; return s;
}
let LAND = () => false; export const landIs = f => { LAND = f; }; const Life_land = (x, z) => LAND(x, z);
// Movement on the plane that faces the camera
const lift = (id, x, y) => { const f = Free.held.get(id), v = W.W.view, L = W.W.cam, k = 2 * v.ty * f.d / innerHeight, dx = (x - f.x0) * k, dy = -(y - f.y0) * k; return [L.r[0] * dx + L.u[0] * dy, L.r[1] * dx + L.u[1] * dy, L.r[2] * dx + L.u[2] * dy]; };
export function down(id, x, y, jellyOnly) {
  const h = hit(x / innerWidth, y / innerHeight); if (!h) return ''; if (jellyOnly && h.k === 'thing') return ''; Free.idle = 0;
  if (h.k === 'thing') { Free.held.set(id, { ...h, x0: x, y0: y, mv: 0, t: performance.now() }); return 'thing'; } if (h.k === 'side') { if (J.grab.on) return 'none'; J.grabAt(h.x, h.y, h.z); Free.held.set(id, { ...h, x0: x, y0: y, mv: 0 }); audio.play('stretch', .5, h.x); return 'side'; } if (h.k === 'water') { Free.held.set(id, { ...h, x0: x, y0: y, mv: 0, lx: h.x, lz: h.z }); J.push(h.x, h.z, .5, -7); audio.play('drip', .5, h.x); return 'water'; } return '';
}
export function move(id, x, y) {
  const f = Free.held.get(id); if (!f) return; f.mv = Math.max(f.mv, hyp(x - f.x0, y - f.y0)); if (f.k === 'side') { const m = lift(id, x, y), l = hyp(...m), k = 1 / (1 + l * .16); J.grab.tx = m[0] * k; J.grab.ty = m[1] * k; J.grab.tz = m[2] * k; f.pull = l; return; }
  if (f.k === 'water') { const p = View.onPlane(x / innerWidth, y / innerHeight, 0); if (!p || Math.abs(p[0]) > B || Math.abs(p[2]) > B) return; const d = hyp(p[0] - f.lx, p[2] - f.lz); if (d > .12) { const n = Math.min(6, Math.ceil(d / .3)), s = clamp(d * 5, 1.2, 5); for (let i = 1; i <= n; i++) J.push(lerp(f.lx, p[0], i / n), lerp(f.lz, p[2], i / n), .42, s * .75 / n + .5); if (d > .5 && G.t > (f.sn || 0)) { f.sn = G.t + .22; audio.play('drip', .3, p[0]); if (d > .9) Life.splash(p[0], p[2], 2, .35); } f.lx = p[0]; f.lz = p[2]; } return; }
  if (f.k === 'thing' && f.mv > 8 && carry(f)) { const p = f.o; if (!p.held) { p.hx = p.m[3]; p.hy = p.m[7]; p.hz = p.m[11]; p.vx = p.vz = 0; audio.play('grab', .6, p.hx); if (Free.follow) Free.follow = null; ui.follow(null); } const y0 = 2.6 + (f.id === 'heli' ? .3 : 0), q = View.onPlane(x / innerWidth, y / innerHeight, y0); if (q) p.held = [clamp(q[0], -11.5, 11.5), y0, clamp(q[2], -11.5, 11.5)]; }
}
const carry = f => ['blue', 'orange', 'heli'].includes(f.id);
export function up(id, tap) {
  const f = Free.held.get(id); if (!f) return; Free.held.delete(id); if (f.k === 'side') { J.letGo(); audio.play('boing', clamp(.25 + (f.pull || 0) * .16, 0, 1), f.x); return; } if (f.k === 'thing') { if (f.o.held) { f.o.held = null; audio.play('swish', .45, f.x); } else if (tap && f.mv <= 8) follow(f.id); }
}
export function follow(id) { if (!id || Free.follow === id) { Free.follow = null; ui.follow(null); return; } Free.follow = id; Free.fy = .55; Free.fp = .3; Free.fz = 1; audio.play('tick', .7); if (id === 'boat') audio.play('horn', .4, Life.boat.x); if (id === 'heli' && Free.heli.st === 'rest') launch(); ui.follow(id); }
export function launch() { ready(); const ok = Free.heli.go(); audio.play(ok ? 'rotor' : 'tick', .5, 6.9); return ok; }

const SIZE = { blue: 8.6, orange: 8.6, heli: 6.8, boat: 5.6, tractor: 4.2, tug: 3.8, tanker: 4.2, stairs: 3.8, shuttle: 4 };
export function step(raw) { const dt = G.paused ? 0 : raw * G.speed; G.t += G.paused ? 0 : raw * Math.min(2, G.speed); let left = dt; while (left > 1e-6) { const d = Math.min(.034, left); Free.ops.step(d); Free.heli.step(d); left -= d; } Life.step(raw); for (const k of [0, 1]) Life.doorTo(k, Math.abs(Free.ops.planes[0].x - (k ? 7.45 : -7.45)) < 1 && Free.ops.planes[0].z < 1.5 ? 1 : 0, raw); Free.idle += raw;
  if (Free.follow) { const t = things().find(q => q.id === Free.follow), o = t.o, a = t.id === 'boat' ? Life.boat.a : o.a, sway = Math.sin(G.t * .16) * .55; if (!Free.held.size && Free.idle > 1.5) Free.fy = damp(Free.fy, .6 + sway, .5, raw); View.want({ yaw: a - PI / 2 + Free.fy, pitch: Free.fp, dist: SIZE[t.id] * Free.fz * (UI.tall ? 1.5 : 1), fov: 34, x: t.x, y: Math.max(t.y, .3) + .12, z: t.z, px: 0, py: 0 }, 3.2); } else if (Free.spin && !Free.held.size && !G.reduced && Free.idle > .4) { View.target().yaw += raw * .075; } }
export function draw(dt) { Life.draw(dt); Free.ops.draw(G.paused ? 0 : dt * G.speed); Free.heli.draw(dt); }
export function orbit(dx, dy) { Free.idle = 0; if (Free.follow) { Free.fy -= dx * .006; Free.fp = clamp(Free.fp + dy * .004, .04, 1.3); return; } Free.spin = false; const g = View.target(); g.yaw -= dx * .0062; g.pitch = clamp(g.pitch + dy * .0046, .05, 1.45); }
export function zoom(k) { Free.idle = 0; if (Free.follow) { Free.fz = clamp(Free.fz * k, .45, 2.4); return; } const g = View.target(); g.dist = clamp(g.dist * k, 11, (Free.dist || 60) * 1.7); }
