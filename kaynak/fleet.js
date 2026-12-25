// The gallery: every vehicle alone on the studio table.
import { G, PI, R, TAU, chain, clamp, damp, mul, rnd, ry, rx, rz, sc, smooth, tr } from './core.js';
import { poseHeli, poseLiner } from './planes.js';
import * as V from './vehicles.js';
import * as W from './world.js';
import * as View from './view.js';
import { UI } from './ui.js';

const F0 = -.36, cart = (m, d) => mul(m, tr(-d, 0, 0));
// r: how much room it needs, y: height of its origin, c: centre
export const SET = [
  { id: 'blue', r: 1.6, y: .37, c: [0, .12], pose: (m, t, k) => poseLiner(m, t * 16 * k, smooth(.1, .9, .5 + .5 * Math.sin(t * .9)) * k, 1 - smooth(.15, .85, .5 - .5 * Math.cos(t * .6)) * k), up: (t, k) => smooth(.15, .85, .5 - .5 * Math.cos(t * .6)) * k * .22 },
  { id: 'orange', r: 1.6, y: .37, c: [0, .12], pose: (m, t, k) => poseLiner(m, t * 16 * k, smooth(.1, .9, .5 + .5 * Math.sin(t * .9 + 2)) * k, 1 - smooth(.15, .85, .5 - .5 * Math.cos(t * .6)) * k), up: (t, k) => smooth(.15, .85, .5 - .5 * Math.cos(t * .6)) * k * .22 },
  { id: 'heli', r: 1.12, y: .335, c: [-.2, .1], pose: (m, t, k) => poseHeli(m, t * 21 * k + .5), up: (t, k) => k * (.16 + .03 * Math.sin(t * 2)) },
  { id: 'shuttle', r: .62, y: 0, c: [0, .17], pose: (m, t, k) => V.poseShuttle(m, t * .5 * k, smooth(.3, .7, .5 - .5 * Math.cos(t * 1.5)) * k) },
  { id: 'tractor', r: .86, y: 0, c: [-.42, .12], pose: (m, t, k) => { const a = cart(m, .47), b = cart(m, .88); return V.poseTractor(m, a, b, t * .5 * k, Array.from({ length: 8 }, (_, i) => mul(V.bagIn(i < 4 ? a : b, i & 3), tr(0, Math.max(0, Math.sin(t * 4.2 - i * .75)) ** 2 * .07 * k, 0)))); } },
  { id: 'tug', r: .46, y: 0, c: [0, .1], pose: (m, t, k) => V.poseTug(m, t * .45 * k) },
  { id: 'tanker', r: .76, y: 0, c: [0, .16], pose: (m, t, k) => V.poseTanker(m, t * .45 * k) },
  { id: 'stairs', r: .62, y: 0, c: [0, .22], pose: (m, t, k) => V.poseStairs(m, t * .3 * k) },
  { id: 'boat', r: .84, y: .13, c: [0, .22], pose: (m, t, k) => V.poseBoat(chain(m, rz(Math.sin(t * 1.4) * .05 * k), rx(Math.sin(t * 1.1) * .06 * k)), t * 3 * k + .5), up: (t, k) => .02 * k * Math.sin(t * 1.7) }
];
export const Fleet = { i: 0, yaw: -2.5, vy: .35, pitch: .3, z: 1, on: 0, k: 0, t: 0, swap: 1, old: -1, dir: 1 };
export function show(i, dir = 1) { const n = SET.length; Fleet.old = Fleet.i; Fleet.i = (i + n) % n; Fleet.dir = dir; Fleet.swap = 0; Fleet.z = 1; Fleet.on = 0; }
export function frameIt(rect, snap) { const s = SET[Fleet.i], cx = rect.x0 + rect.x1 - 1, cy = 1 - (rect.y0 + rect.y1), w = rect.x1 - rect.x0, h = rect.y1 - rect.y0, fov = 24, ty = Math.tan(fov * PI / 360), d = s.r / ty / Math.min(w * (W.W.asp || 1.6), h * 1.5) * 1.02; View.want({ yaw: 0, pitch: Fleet.pitch, dist: clamp(d * Fleet.z, .9, 30), fov, x: 0, y: F0 + s.y * .3 + s.c[1] + .04, z: 0, px: cx, py: cy }, 6, snap); }
export function step(dt) { const f = Fleet; f.t += dt; G.t += dt; f.k = damp(f.k, f.on, 3, dt); f.swap = Math.min(1, f.swap + dt * 2.6); if (!f.drag) { f.vy = damp(f.vy, G.reduced ? 0 : .32, 1.6, dt); f.yaw += f.vy * dt; } }
export function draw() { const f = Fleet, one = (i, x, s) => { const q = SET[i], y = F0 + q.y + (q.up ? q.up(f.t, f.k) : 0), m = chain(tr(x, 0, 0), ry(f.yaw), tr(-q.c[0], y, 0), sc(s)); W.put(q.id, q.pose(m, f.t, f.k), 0); }; const u = smooth(0, 1, f.swap), d = 3.4 * SET[f.i].r + 1; if (u < 1 && f.old >= 0) one(f.old, -f.dir * u * d, 1 - u * .5); one(f.i, f.dir * (1 - u) * d, .5 + u * .5); }
export function orbit(dx, dy) { Fleet.yaw += dx * .0095; Fleet.vy = clamp(dx * .35, -4, 4); Fleet.pitch = clamp(Fleet.pitch + dy * .005, .03, 1.35); }
export const zoom = k => { Fleet.z = clamp(Fleet.z * k, .38, 1.35); };
