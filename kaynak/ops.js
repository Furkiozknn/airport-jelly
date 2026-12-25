// A working day at the airport: landings, taxiing, bridges, bags, fuel, passengers, pushback and takeoff.
import { FLY, G, GY, NOSE, PAD, PI, R, RW, STANDS, TAU, TW, at, chain, clamp, damp, easeOut, hyp, lerp, mul, rnd, rx, ry, rz, sc, smooth, tr, wrapPi } from './core.js';
import { Mover, Path } from './paths.js';
import { LINER, HELI, poseHeli, poseLiner } from './planes.js';
import * as V from './vehicles.js';
import { BRIDGE, PARTS } from './island.js';
import { HANG } from './paint.js';
import * as W from './world.js';
import * as J from './jelly.js';

export const Y0 = GY + .36, PZ = NOSE + 1.3;                                 // height of a plane on its wheels, centre of a parked plane
const V0 = 2.7, TX = .82;
export const pose = (x, y, z, a, pitch = 0, bank = 0, s = 1) => { const m = chain(tr(x, y, z), ry(a), rz(pitch), rx(bank)); return s === 1 ? m : mul(m, sc(s)); };
export const smokes = [];
export function puff(x, y, z, c = '#ffffff', s = .2, vy = .25, life = .9, a = .5) { if (smokes.length < 160) smokes.push({ x, y, z, c, s, vy, vx: rnd(-.12, .12), vz: rnd(-.12, .12), t: 0, life, a, k: R.f() * 6 }); }

// ---------- ways ----------
const curve = (p, k) => { const o = new Path(p); o.ys = k(o); return o; };
export const arrival = s => curve([[2, 9.2], [-13.3, 9.2, 3.5], [-13.3, RW.z, 3.5], [HANG, RW.z, .85], [HANG, TW, .85], [s, TW, 1.15], [s, PZ]], o => { const a = o.near(-6.1, RW.z), b = o.near(-12, 3.6); return [[0, 4.3], [b - 3, 4.1], [b + 1.4, 3.1], [a - 1.6, Y0 + .3], [a, Y0]]; });
export const departure = s => curve([[s + 1.25, TW], [-5.05, TW, .85], [-5.05, RW.z, .85], [13.5, RW.z, 3.5], [13.5, 9.2, 3.5], [2, 9.2]], o => { const a = o.near(3.0, RW.z); return [[a, Y0], [a + 2.2, Y0 + .5], [a + 11, 4.0], [a + 18, 4.3]]; });
export const pushback = s => new Path([[s, PZ], [s, TW, 1.2], [s + 1.25, TW]], Y0);

// ---------- one airliner ----------
export class Liner {
  constructor(id, stand) { this.id = id; this.stand = stand; this.name = id; this.fan = 0; this.pw = 0; this.flap = 0; this.gear = 1; this.pitch = 0; this.bank = 0; this.v = 0; this.s = 0; this.st = 'park'; this.t = 0; this.x = STANDS[stand]; this.y = Y0; this.z = PZ; this.a = PI / 2; this.held = null; this.off = 0; this.hx = this.hy = this.hz = 0; this.hb = 0; this.dx = this.dy = this.dz = 0; this.vx = this.vz = 0; this.glow = 0; this.down = false; this.ready = false; }
  set(st) { this.st = st; this.s = 0; this.t = 0; }
  along(p, s, dt, back = false) { const q = p.at(s), a = q[3] + (back ? PI : 0), k = Math.min(1, dt * 60), dy = p.y(s + .25) - p.y(s - .25), air = smooth(.02, .5, q[1] - Y0), turn = dt > 0 ? wrapPi(a - this.a) / dt : 0; this.x = q[0]; this.y = q[1]; this.z = q[2]; this.a = a; this.bank = damp(this.bank, clamp(-turn * .62 * air, -.62, .62), 3.2, dt); this.pitch = damp(this.pitch, Math.atan2(dy, .5) * .75 * (dy > 0 ? 1 : .55) + air * .07, 4, dt); return k; }
}
const speedAt = (s, K) => { if (s <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (s < K[i][0]) return lerp(K[i - 1][1], K[i][1], (s - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K[K.length - 1][1]; };

export function makeOps() {
  const O = { planes: [new Liner('blue', 0), new Liner('orange', 2)], say: () => {}, runway: null, taxi: null, tug: null, t: 0, people: [], bags: null, bridge: [0, 0], doors: [0, 0] }, [blue, orange] = O.planes;
  // vehicles and where they wait
  const S = (O.S = { tractor: new Mover(-5.1, -4.99, 0, GY), tug: new Mover(-2.08, -4.12, -PI / 2, GY), tanker: new Mover(5.35, -4.35, PI, GY), stairs: new Mover(1.18, -3.9, PI / 2, GY), shuttle: new Mover(3.85, -4.99, PI, GY) }); O.fuel = 0; O.shut = { door: 0, want: 0 }; for (const k in S) S[k].home = [S[k].x, S[k].z, S[k].a];
  O.train = new Path([[-6.2, -4.99], [-5.1, -4.99]]);
  const legs = { // built once
    tractor: [0, 1].map(k => { const x = STANDS[k] + .84; return [{ p: new Path([[-5.1, -4.99], [x, -4.99, .42], [x, -3.05]]), v: .95 }, { p: new Path([[x, -3.05], [x, -1.5, .42], [-5.42, -1.5, .42], [-5.42, -4.99, .4], [-5.1, -4.99]]), v: 1.05 }]; }),
    hook: STANDS.map(s => (s < -2.08 || s > -2.08 ? [{ p: new Path([[-2.08, -4.12], [-2.08, -4.99, .4], [-2.08 + (s < -2 ? .75 : -.75), -4.99]]), v: .7, rev: true }, { p: new Path([[-2.08 + (s < -2 ? .75 : -.75), -4.99], [s, -4.99, .38], [s, PZ - LINER.door[0] - .335]]), v: .8 }] : [])),
    home: STANDS.map(s => [{ p: new Path([[s - .03, TW], [s - .85, TW]]), v: .6, rev: true }, { p: new Path([[s - .85, TW], [s - .3, TW, .5], [s - .3, -4.99, .42], [-2.08, -4.99, .4], [-2.08, -4.12]].filter((q, i, a) => i !== 3 || Math.abs(a[2][0] + 2.08) > .1)), v: 1.05 }]),
    stairsIn: [{ p: new Path([[1.18, -3.9], [1.18, PZ - LINER.door[0], .3], [2.8 - .2 - V.STAIR.reach - .012, PZ - LINER.door[0]]]), v: .55 }], stairsOut: [{ p: new Path([[2.8 - .2 - V.STAIR.reach - .012, PZ - LINER.door[0]], [1.18, PZ - LINER.door[0], .3], [1.18, -3.9]]), v: .55, rev: true }],
    shuttleIn: [{ p: new Path([[3.85, -4.99], [1.62, -4.99]]), v: .85 }], shuttleOut: [{ p: new Path([[1.62, -4.99], [3.85, -4.99]]), v: .85, rev: true }],
    tankerIn: [{ p: new Path([[5.35, -4.35], [4.46, -4.35, .5], [4.46, -2.95]]), v: .7 }], tankerOut: [{ p: new Path([[4.46, -2.95], [4.46, -4.35, .5], [5.35, -4.35]]), v: .7, rev: true }]
  };
  const way = { arr: STANDS.map(arrival), dep: STANDS.map(departure), back: STANDS.map(pushback) }; O.way = way; const td = way.arr.map(p => p.near(-6.1, RW.z)), off = way.arr.map(p => p.near(HANG, .3)), lo = way.dep.map(p => p.near(3, RW.z)), hold = way.dep.map(p => p.near(-5.05, -.35)), lin = way.dep.map(p => p.near(-3.9, RW.z)); O.td = td;
  const wantA = way.arr.map((p, k) => [[0, V0], [td[k] - 7, V0 * .92], [td[k], 2.3], [td[k] + 6, 1.5], [off[k] - 1.7, .95], [off[k] - .5, TX], [p.len - 2.4, TX], [p.len - .5, .42], [p.len, .12]]);
  O.reset = () => { // start in the middle of a busy morning
    blue.stand = 0; blue.set('serve'); blue.t = 4; Object.assign(blue, { x: STANDS[0], y: Y0, z: PZ, a: PI / 2, pitch: 0, bank: 0, gear: 1, flap: 0, serving: 0, off: 0, held: null }); O.bridge[0] = 1; orange.set('fly'); orange.s = 9; Object.assign(orange, { gear: 0, flap: 0, off: 0, held: null, serving: 0 }); O.runway = O.taxi = O.tug = null; O.people.length = 0; for (const k in S) { const m = S[k]; [m.x, m.z, m.a] = m.home; m.done = true; m.v = 0; } O.fuel = 0; O.shut.want = O.shut.door = 0; O.bags = null; O.train = new Path([[-6.2, -4.99], [-5.1, -4.99]]);
  };

  const parked = (p, dt) => { // everything that happens at the stand
    const k = p.stand, t = p.t; p.v = 0;
    if (k < 2) { // bridge, bags
      if (p.serving === 0) { O.bridge[k] = damp(O.bridge[k], t > .6 ? 1.02 : 0, 1.7, dt); if (t > 1.6 && S.tractor.done && !O.bags) { S.tractor.go([legs.tractor[k][0]]); O.bags = { k, n: 0, t: 0, out: false, fly: Array.from({ length: 8 }, () => null), left: false }; p.serving = 1; } }
      else if (p.serving === 1) { O.bridge[k] = damp(O.bridge[k], 1.02, 1.7, dt); if (S.tractor.done && O.bags) { O.bags.t += dt; if (O.bags.t > 9.6) { S.tractor.go([legs.tractor[k][1]]); O.bags.left = true; p.serving = 2; } } }
      else if (p.serving === 2 && t > 19) { O.bridge[k] = damp(O.bridge[k], -.02, 1.9, dt); if (O.bridge[k] < .03) p.serving = 9; }
    } else { // stairs, shuttle, fuel
      if (p.serving === 0 && t > .5) { S.stairs.go(legs.stairsIn); S.shuttle.go(legs.shuttleIn); S.tanker.go(legs.tankerIn); p.serving = 1; O.wave = 0; }
      else if (p.serving === 1) { if (S.tanker.done) O.fuel = Math.min(1, O.fuel + dt / 9); if (S.stairs.done && S.shuttle.done) { O.shut.want = 1; O.wave += dt; const n = Math.floor(O.wave / .55); if (n > (O.sent || 0) && O.sent < 16) { O.sent++; walk(p, O.sent <= 8); } if (O.wave > 13.5) { O.shut.want = 0; p.serving = 2; O.sent = 0; } } else O.sent = 0; }
      else if (p.serving === 2 && !O.people.length && O.fuel >= 1) { S.stairs.go(legs.stairsOut); S.shuttle.go(legs.shuttleOut); S.tanker.go(legs.tankerOut); O.fuel = 0; p.serving = 3; }
      else if (p.serving === 3 && S.stairs.done) p.serving = 9;
    }
    if (p.serving === 9 && !O.tug && S.tug.done) { O.tug = p; S.tug.go(legs.hook[k]); p.serving = 10; } else if (p.serving === 10 && S.tug.done && !O.taxi) { O.taxi = p; p.set('push'); O.say('push', p); }
  };
  const walk = (p, down) => { const dx = STANDS[2] - .2, z = PZ - LINER.door[0], top = [dx - .05, GY + V.STAIR.top, z], foot = [dx - V.STAIR.reach - .45, GY + .02, z], bus = [1.62 + rnd(-.05, .05), GY + .08, -4.8], P = [top, [dx - .2, GY + V.STAIR.top, z], foot, [foot[0] - .12, GY, z - .16], [bus[0], GY, -4.72], bus]; if (!down) P.reverse(); O.people.push({ P, i: 0, t: 0, k: R.f() * 6 | 0, h: 0 }); };

  O.step = dt => {
    O.t += dt; for (const p of O.planes) {
      p.t += dt; const busy = p.st !== 'serve' && p.st !== 'park'; p.pw = damp(p.pw, p.st === 'fly' || p.st === 'out' ? 1 : p.st === 'land' ? .75 : p.st === 'push' ? .35 : 0, .9, dt); p.fan += p.pw * 26 * dt; const lock = p.held || p.off > .02; if (lock && busy) { p.glow = damp(p.glow, p.held ? 1 : 0, 10, dt); continue; } p.glow = damp(p.glow, p.held ? 1 : 0, 10, dt); const k = p.stand;
      if (p.st === 'serve') parked(p, dt);
      else if (p.st === 'push') { const q = way.back[k], left = q.len - p.s; p.v = damp(p.v, Math.min(.55, left * 1.4 + .04), 2.2, dt); p.s = Math.min(q.len, p.s + p.v * dt); p.along(q, p.s, dt, true); const n = pt(p, LINER.door[0] + .335); S.tug.x = n[0]; S.tug.z = n[1]; S.tug.a = p.a + PI; S.tug.roll += p.v * dt; if (p.s > q.len - .01) { O.tug = null; S.tug.go(legs.home[k]); p.set('out'); p.v = 0; p.wait = 1.6; } }
      else if (p.st === 'out') { const q = way.dep[k]; if (p.wait > 0) { p.wait -= dt; continue; } let want = p.s < lin[k] ? TX : 9; if (p.s > hold[k] - .5 && p.s < hold[k] + .05) { const other = O.planes.find(o => o !== p), soon = other.st === 'land' && other.s < off[other.stand] - .4 && other.s > td[other.stand] - 17; if (soon || (O.runway && O.runway !== p)) want = 0; else O.runway = p; } if (p.s > STANDS[k] - way.dep[k].at(p.s)[0] && O.taxi === p && p.x < Math.min(STANDS[k] - 1.2, -5)) O.taxi = null; p.v = want === 9 ? Math.min(V0 + .3, p.v + (p.s > lin[k] ? 1.05 : .5) * dt) : damp(p.v, want, want ? 1.6 : 6, dt); p.s += p.v * dt; p.along(q, p.s, dt); p.flap = damp(p.flap, p.s > hold[k] - 1 && p.s < lo[k] + 7 ? .5 : 0, 1.4, dt); p.gear = damp(p.gear, p.s > lo[k] + 2.6 ? 0 : 1, 1.7, dt); if (O.runway === p && p.s > lo[k] + 3) O.runway = null; if (p.s > lin[k] && p.s < lin[k] + 3 && !p.roar) { p.roar = 1; O.say('takeoff', p); } if (p.s >= q.len) { p.roar = 0; O.taxi = O.taxi === p ? null : O.taxi; p.stand = p.id === 'blue' ? 1 - p.stand : 2; p.set('land'); p.v = V0; p.down = false; } }
      else if (p.st === 'fly' || p.st === 'land') { const q = way.arr[k]; let want = speedAt(p.s, wantA[k]); if (p.st === 'fly') { p.st = 'land'; } if (p.s > off[k] - .4 && p.s < off[k] + .2 && O.taxi && O.taxi !== p) want = 0; if (p.s > td[k] - 4) O.runway = O.runway || p; if (p.s > off[k] - .4 && O.runway === p) O.runway = null; if (p.s > off[k] + .1) O.taxi = O.taxi || p; p.v = damp(p.v, want, want ? 2.4 : 7, dt); p.s = Math.min(q.len, p.s + p.v * dt); p.along(q, p.s, dt); p.gear = damp(p.gear, p.s > td[k] - 9 ? 1 : 0, 1.6, dt); p.flap = damp(p.flap, p.s > td[k] - 10 && p.s < off[k] ? 1 : 0, 1.3, dt); if (!p.down && p.s > td[k]) { p.down = true; O.say('touch', p); touch(p); } if (p.s > q.len - .01) { p.set('serve'); p.serving = 0; if (O.taxi === p) O.taxi = null; O.say('dock', p); } }
    }
    for (const k in S) S[k].step(dt); if (S.tractor.path) O.train = S.tractor.path; O.shut.door = damp(O.shut.door, O.shut.want, 4, dt); if (O.bags && O.bags.left && S.tractor.done) O.bags = null;
    for (let i = O.people.length - 1; i >= 0; i--) { const q = O.people[i], a = q.P[q.i], b = q.P[q.i + 1], l = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || .01; q.t += dt * .42 / l; q.h += dt * 9; if (q.t >= 1) { q.t = 0; if (++q.i >= q.P.length - 1) O.people.splice(i, 1); } }
  };
  const pt = (p, d) => [p.x + Math.cos(p.a) * d, p.z - Math.sin(p.a) * d];

  // Drawing: planes with the hand's pull mixed in, vehicles, people, bags
  O.draw = dt => {
    for (const p of O.planes) { const m = placeHeld(p, dt); W.put(p.id, poseLiner(m, p.fan, p.flap, p.gear), p.y < 1 && !p.held && p.off < .01 ? 1 : 0, p.glow); p.m = m; exhaust(p); }
    O.bridge.forEach((e, k) => setBridge(k, e)); const u = S.tug; W.put('tug', V.poseTug(pose(u.x, GY, u.z, u.a), u.roll)); const s = S.stairs; W.put('stairs', V.poseStairs(pose(s.x, GY, s.z, s.a), s.roll)); const h = S.shuttle; W.put('shuttle', V.poseShuttle(pose(h.x, GY, h.z, h.a), h.roll, O.shut.door)); const f = S.tanker; W.put('tanker', V.poseTanker(pose(f.x, GY, f.z, f.a), f.roll));
    if (O.fuel > 0 && O.fuel < 1) { const x = STANDS[2]; W.ribbon([[4.31, GY + .1, -2.93], [4.05, GY + .02, -2.9], [x + .98, GY + .05, -3.0], [x + .82, GY + .3, -3.05], [x + .78, Y0 - .1, -3.06]], .014, [.12, .14, .18], 1, 1, 1, 0, 3); }
    drawTrain(O, dt); for (const q of O.people) { const a = q.P[q.i], b = q.P[q.i + 1], y = lerp(a[1], b[1], q.t) + Math.abs(Math.sin(q.h)) * .012; W.put('pawn' + q.k, pose(lerp(a[0], b[0], q.t), y, lerp(a[2], b[2], q.t), Math.atan2(a[2] - b[2], b[0] - a[0]), 0, Math.sin(q.h) * .07)); }
  };
  O.reset(); return O;
}
// Mix of the scheduled place and the hand. p.off: how far from the schedule, 1 when held
export function placeHeld(p, dt) {
  if (p.held) { p.off = damp(p.off, 1, 9, dt); const k = 1 - Math.exp(-9 * dt), ox = p.hx, oz = p.hz; p.hx += (p.held[0] - p.hx) * k; p.hy += (p.held[1] - p.hy) * k; p.hz += (p.held[2] - p.hz) * k; if (dt > 0) { p.vx = damp(p.vx, (p.hx - ox) / dt, 8, dt); p.vz = damp(p.vz, (p.hz - oz) / dt, 8, dt); } } else if (p.off > 0) { p.off = Math.max(0, p.off - dt / 1.7); p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt); if (p.off === 0) p.vx = p.vz = 0; }
  if (p.off <= 0) return pose(p.x, p.y, p.z, p.a, p.pitch, p.bank); const w = p.held ? easeOut(p.off) : smooth(0, 1, p.off), arc = p.held ? 0 : Math.sin(PI * (1 - w)) * .7 * clamp(hyp(p.hx - p.x, p.hz - p.z) * .3), f = Math.cos(p.a), g = -Math.sin(p.a), fwd = p.vx * f + p.vz * g, side = p.vx * -g + p.vz * f; p.sb = damp(p.sb || 0, clamp(side * .16, -.7, .7), 7, dt); p.sp = damp(p.sp || 0, clamp(-fwd * .05, -.3, .3), 7, dt);
  return pose(lerp(p.x, p.hx, w), lerp(p.y, p.hy, w) + arc, lerp(p.z, p.hz, w), p.a, lerp(p.pitch, p.sp + .04, w), lerp(p.bank, p.sb, w));
}
const touch = p => { for (let i = 0; i < 9; i++) puff(p.x - .1 + rnd(-.1, .1), GY + .05, p.z + (i & 1 ? .2 : -.2), '#ffffff', rnd(.07, .14), .18, rnd(.5, .9), .5); J.kick(p.x, -.5, p.z, 0, -7, 0, 3); };
function exhaust(p) { if (p.pw < .5 || p.y > 2.2 || !G.lively) return; if (R.f() < .25) { const s = R.f() < .5 ? -1 : 1, q = at(p.m, -.2, -.2, .47 * s); puff(q[0], q[1], q[2], '#ffffff', .05, .05, .4, .12); } }
export function setBridge(k, e, islandOnly) { // 0: folded against the terminal, 1: at the door of a parked plane
  const b = BRIDGE[k], dx = STANDS[k] - .2 - b.x, dz = PZ - LINER.door[0] - b.z, a1 = Math.atan2(-dz, dx), l1 = hyp(dx, dz), u = smooth(0, 1, e), a = lerp(-1.42, a1, u), l = lerp(.93, l1, smooth(.35, 1, e)); const m = chain(tr(b.x, b.y, b.z), ry(a)); W.islandPart(PARTS.bridge[k], m); W.islandPart(PARTS.bridge[k] + 1, mul(m, tr(l - .945, 0, 0)));
}
const bagT = .5;
function drawTrain(O, dt) {
  const T = O.S.tractor, s = T.path ? T.s : O.train.len, P = T.path || O.train, q = d => { const v = s - d; if (v >= 0) { const e = P.at(v); return pose(e[0], GY, e[2], e[3]); } const e = P.at(0); return pose(e[0] + Math.cos(e[3]) * v, GY, e[2] - Math.sin(e[3]) * v, e[3]); }, m = q(0), a = q(.47), b = q(.88), B = O.bags; let bags = null;
  if (B) { const x = STANDS[B.k] + .2, z = PZ - LINER.hatch[0], hy = Y0 + LINER.hatch[1]; bags = Array.from({ length: 8 }, (_, i) => { const home = V.bagIn(i < 4 ? a : b, i & 3); if (B.left) return home; const t = B.t - .4 - i * bagT, r = B.t - 5.1 - i * bagT, u = r > 0 ? 1 - clamp(r / .55) : clamp(t / .55); if (u <= 0) return home; if (u >= 1) return mul(tr(x, hy, z), sc(.001)); const y = lerp(home[7], hy, u) + Math.sin(PI * u) * .3; return chain(tr(lerp(home[3], x, u), y, lerp(home[11], z, u)), ry(u * 5), rz(u * 3), sc(u > .8 ? 1 - (u - .8) * 4 : 1)); }); }
  W.put('tractor', V.poseTractor(m, a, b, T.roll, bags));
}
// ---------- helicopter ----------
export function makeHeli() { const y0 = PAD.y - HELI.foot - .012, H = { x: PAD.x, y: y0, z: PAD.z, a: 2.4, rot: 0, pw: 0, st: 'rest', t: 0, s: 0, v: 0, pitch: 0, bank: 0, glow: 0, p: new Path([[PAD.x, PAD.z], [1.5, 8.6, 2.6], [-11.6, 8.2, 4], [-11.6, -8.8, 4], [11.4, -8.8, 4], [11.4, 3.4, 2.6], [PAD.x, PAD.z]]) };
  H.go = () => { if (H.st === 'rest') { H.st = 'up'; H.t = 0; return true; } if (H.st === 'fly') H.short = true; return false; };
  H.step = dt => { H.t += dt; H.pw = damp(H.pw, H.st === 'rest' ? 0 : 1, H.st === 'rest' ? .7 : 1.3, dt); H.rot = (H.rot + H.pw * 24 * dt) % TAU; const top = 3.5, h0 = H.p.at(.2)[3]; if (H.st === 'rest') { H.y = y0; H.v = 0; } else if (H.st === 'up') { if (H.t > 1.4) { const u = smooth(1.4, 4.4, H.t); H.y = lerp(y0, top * .75, u); H.a += wrapPi(h0 - H.a) * (1 - Math.exp(-1.2 * u * dt)); if (H.t > 4.4) { H.st = 'fly'; H.s = 0; H.v = .1; } } } else if (H.st === 'fly') { const left = H.p.len - H.s; H.v = damp(H.v, Math.min(2.3, .25 + left * .8), 1.1, dt); H.s = Math.min(H.p.len, H.s + H.v * dt); const q = H.p.at(H.s), a0 = H.a; H.x = q[0]; H.z = q[2]; H.a += wrapPi(q[3] - H.a) * (1 - Math.exp(-3 * dt)); const tn = dt ? wrapPi(H.a - a0) / dt : 0; H.bank = damp(H.bank, clamp(-tn * .5, -.45, .45), 3, dt); H.y = damp(H.y, top + Math.sin(G.t * 1.3) * .06, .8, dt); if (left < .01) { H.st = 'down'; H.t = 0; H.y1 = H.y; } } else if (H.st === 'down') { const u = smooth(0, 3.2, H.t); H.y = lerp(H.y1, y0, u); H.bank *= Math.exp(-3 * dt); if (H.t > 3.2) { H.st = 'rest'; H.t = 0; J.kick(PAD.x, -.4, PAD.z, 0, -4, 0, 2.6); } } H.pitch = damp(H.pitch, -.13 * clamp(H.v / 2) * (H.st === 'fly' ? 1 : 0), 2.5, dt); wash(H.x, H.y, H.z, H.pw, dt); };
  H.draw = dt => { const m = placeHeld(Object.assign(H, { held: H.held || null, off: H.off || 0, hx: H.hx || 0, hy: H.hy || 0, hz: H.hz || 0, vx: H.vx || 0, vz: H.vz || 0 }), dt); H.m = m; W.put('heli', poseHeli(m, H.rot), H.st === 'rest' && !H.off ? 1 : 0, H.glow); searchlight(m, H.st !== 'rest'); }; return H; }
export function searchlight(m, on) { if (!on || G.night < .3) return; const a = at(m, .41, -.25, 0), f = at(m, 1.1, -3.4, Math.sin(G.t * .7) * .8); const t = (a[1] - .1) / (a[1] - f[1]), b = [lerp(a[0], f[0], t), .1, lerp(a[2], f[2], t)]; W.beam(a, b, .75, [1, .95, .75], .34 * G.night); W.decal(b[0], .36, b[2], .85, [1, .95, .75], .4 * G.night, 0, 0, 0); }
let wt = 0; export function wash(x, y, z, pw, dt) { if (pw < .4 || y > 4.4) return; wt += dt; if (wt > .11) { wt = 0; const k = pw * smooth(4.4, 1, y); if (k > .05) { const a = R.f() * TAU, r = .5 + R.f() * .7; J.push(x + Math.cos(a) * r, z + Math.sin(a) * r, .3, -2.4 * k); } } }
