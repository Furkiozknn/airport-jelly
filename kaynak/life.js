// What always moves: boat, fish, bubbles, wind, radar, waves and the wobble of the jelly.
import { B, FLY, G, GY, H, PAD, PI, R, TAU, at, chain, clamp, damp, hyp, lerp, mul, noise2, rnd, rx, ry, rz, sc, smooth, tr } from './core.js';
import { Path } from './paths.js';
import * as W from './world.js';
import * as J from './jelly.js';
import { PARTS } from './island.js';
import { poseBoat } from './vehicles.js';
import { smokes } from './ops.js';
import { HANG } from './paint.js';
import { rgb } from './kit.js';

const lane = new Path([[-4.2, 6.3, 1.4], [4.0, 6.0, 1.4], [4.3, 9.5, 1.5], [-9.1, 9.6, 1.5], [-9.2, 6.9, 1.2]], 0, { shut: true }), GRAV = 5;
export const boat = { s: 9, v: .8, x: 0, z: 8, a: 0, wake: [], t: 0 }; export const doors = [0, 0]; const bubbles = [], fishes = Array.from({ length: 9 }, (_, i) => ({ k: i % 3, a: R.f() * TAU, r: 1.2 + R.f() * 2.2, c: [[-5.5, 7.6], [1.8, 8.4], [-1.2, 7.2]][i % 3], y: -.7 - R.f() * 1.0, v: .22 + R.f() * .25, p: R.f() * 9 })), drops = [];
export function splash(x, z, n = 16, s = 1) { for (let i = 0; i < n; i++) { const a = R.f() * TAU, v = rnd(.4, 1.6) * s; if (drops.length < 220) drops.push({ x, y: .05, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(1.4, 3.6) * s, s: rnd(.03, .1) * s, t: 0 }); } }
export const confetti = []; export function party(x, y, z, n, cols) { for (let i = 0; i < n && confetti.length < 260; i++) { const a = R.f() * TAU, v = rnd(.4, 2.2); confetti.push({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(1.2, 4), c: rgb(cols[i % cols.length]), s: rnd(.04, .085), r: R.f() * 6, w: rnd(-9, 9), t: 0, life: rnd(1.1, 2) }); } }
const flash = [], tmp = [0, 0, 0]; export const ring = (x, y, z, c, s0, s1, life = .5, a = .8) => flash.push({ x, y, z, c, s0, s1, life, a, t: 0 });

export function step(dt, busy) {
  J.stepBody(dt, G.firm, G.damp); J.stepWater(dt, G.damp); boat.t += dt; boat.s = (boat.s + boat.v * dt) % lane.len; const q = lane.at(boat.s); boat.x = q[0]; boat.z = q[2]; boat.a = q[3]; boat.y = damp(boat.y || 0, J.level(q[0], q[2]), 6, dt); boat.tick = (boat.tick || 0) + dt; if (boat.tick > .06) { boat.tick = 0; const f = [Math.cos(q[3]), -Math.sin(q[3])]; J.push(q[0] + f[0] * .55, q[2] + f[1] * .55, .26, .62); J.push(q[0] - f[0] * .6, q[2] - f[1] * .6, .2, -.55); boat.wake.unshift([q[0] - f[0] * .58, .035, q[2] - f[1] * .58, 1]); if (boat.wake.length > 34) boat.wake.pop(); }
  // the wind keeps the water alive
  if (G.t > (G.gust || 0)) { G.gust = G.t + rnd(.25, .8) / (1 + G.wind * 3); const a = R.f() * TAU, r = rnd(6, 10); J.push(clamp(Math.cos(a) * r * 1.3, -10, 10), clamp(Math.sin(a) * r * 1.3, -10, 10), rnd(.4, .9), rnd(-.8, .8) * (.25 + G.wind * 1.4)); }
  if (bubbles.length < (G.lite ? 14 : 34) && R.f() < dt * 5) bubbles.push({ x: rnd(-9.8, 9.8), y: rnd(-4.6, -1.6), z: rnd(4.4, 10.2), s: rnd(.03, .11), v: rnd(.1, .3), p: R.f() * 9, still: R.f() < .4 });
  for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.y += b.still ? Math.sin(G.t + b.p) * dt * .02 : b.v * dt; b.t = (b.t || 0) + dt; if (b.y > -.06 || b.t > 34) { if (!b.still) J.push(b.x, b.z, .16, .6); bubbles.splice(i, 1); } }
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy -= 8.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < 0 && d.vy < 0) { J.push(d.x, d.z, .14, -1.2 * d.s * 10); drops.splice(i, 1); } }
  for (let i = confetti.length - 1; i >= 0; i--) { const c = confetti[i], k = Math.exp(-1.6 * dt); c.t += dt; c.vx *= k; c.vz *= k; c.vy = c.vy * k - 2.6 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += c.w * dt; if (c.t > c.life) confetti.splice(i, 1); }
  for (let i = smokes.length - 1; i >= 0; i--) { const s = smokes[i]; s.t += dt; s.x += (s.vx + Math.cos(G.windA) * G.wind * .35) * dt; s.y += s.vy * dt; s.z += (s.vz + Math.sin(G.windA) * G.wind * .35) * dt; if (s.t > s.life) smokes.splice(i, 1); } for (let i = flash.length - 1; i >= 0; i--) if ((flash[i].t += dt) > flash[i].life) flash.splice(i, 1);
}
let sockA = .4, sockK = .5; const hex = {};
const col = c => (typeof c === 'string' ? hex[c] || (hex[c] = rgb(c)) : c);
export function draw(dt, noBoat) {
  // windsock and radar
  sockA = damp(sockA, -G.windA, 2, dt); sockK = damp(sockK, G.wind, 1.5, dt); let m = chain(tr(.9, GY + .6, 3.62), ry(sockA + Math.sin(G.t * 1.3) * .08)); const drp = lerp(-1.25, -.05, clamp(sockK * 1.6)); for (let i = 0; i < 5; i++) { const f = Math.sin(G.t * (5 + sockK * 6) - i * 1.1) * .1 * (.3 + sockK); m = mul(m, rz(i === 0 ? drp * .45 + f : drp * .2 + f)); if (i === 0) m = mul(m, tr(.03, 0, 0)); W.islandPart(PARTS.sock + i, m); m = mul(m, tr(.088, 0, 0)); }
  W.islandPart(PARTS.radar, chain(tr(5.55, GY + 2.8, -5.6), ry(G.t * 1.6))); for (const k of [0, 1]) { const u = 1 - .82 * smooth(0, 1, doors[k]), top = GY + .94; W.islandPart(PARTS.door[k], chain(tr(0, top, 0), sc(1, u, 1), tr(0, -top, 0))); }
  if (!noBoat) { const f = [Math.cos(boat.a), -Math.sin(boat.a)], h0 = J.level(boat.x + f[0] * .5, boat.z + f[1] * .5), h1 = J.level(boat.x - f[0] * .5, boat.z - f[1] * .5); W.put('boat', poseBoat(chain(tr(boat.x, boat.y + .015 + Math.sin(G.t * 1.7) * .012, boat.z), ry(boat.a), rz(clamp((h0 - h1) * .8 + .035, -.3, .3)), rx(Math.sin(G.t * 1.3) * .05)), G.t * 3.2)); const w = boat.wake; if (w.length > 3) for (const s of [-1, 1]) W.ribbon(w.map((p, i) => { const a = w[Math.max(0, i - 1)], b = w[Math.min(w.length - 1, i + 1)], dx = a[0] - b[0], dz = a[2] - b[2], l = hyp(dx, dz) || 1, o = (.1 + i * .021) * s; return [p[0] - dz / l * o, .03 + J.level(p[0], p[2]), p[2] + dx / l * o, (1 - i / w.length) ** 1.3 * (i ? 1 : .3)]; }), .055, [1, 1, 1], .55 * (1 - G.night * .5), 1, 1, 0, 3); }
  for (const f of fishes) { const a = f.a + G.t * f.v, x = f.c[0] + Math.cos(a) * f.r, z = clamp(f.c[1] + Math.sin(a) * f.r * .62, 4.6, 10.2), y = f.y + Math.sin(G.t * .7 + f.p) * .16; W.put('fish' + f.k, chain(tr(x, y, z), ry(-a - PI / 2 + Math.sin(G.t * 7 + f.p) * .13), sc(1.5)), 1, 0, 2); }
  for (const b of bubbles) W.sprite(b.x + Math.sin(G.t * 1.3 + b.p) * .05, b.y, b.z, b.s, [.9, 1, 1], .75 * clamp(b.t * 2), .35, 6, 0, 0, true);
  const dk = 1 - G.night * .55; for (const d of drops) W.sprite(d.x, d.y, d.z, d.s, [.86 * dk, 1 * dk, 1 * dk], .85, .8, 6); for (const s of smokes) { const u = s.t / s.life, c = col(s.c); W.sprite(s.x, s.y, s.z, s.s * (1 + u * 1.7), [c[0] * dk, c[1] * dk, c[2] * dk], s.a * (1 - u) * clamp(u * 9), 1, 4, s.k, s.k); } for (const c of confetti) { const u = c.t / c.life, w = Math.abs(Math.cos(c.r * 1.3)); W.sprite(c.x, c.y, c.z, c.s * (.55 + .45 * w), c.c, 1 - u * u, 1, 3, 0, c.r); } for (const f of flash) { const u = f.t / f.life; W.decal(f.x, f.y, f.z, lerp(f.s0, f.s1, 1 - (1 - u) ** 2), col(f.c), f.a * (1 - u), .4, 1, .8); }
}
export function doorTo(k, open, dt) { doors[k] = damp(doors[k], open, open ? 5 : 2, dt); }
