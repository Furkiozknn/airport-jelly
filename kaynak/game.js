// The game on stage: turns the rules into planes, hoops, ribbons, sounds and small celebrations.
import { FLY, G, GY, PAD, PI, R, RW, STANDS, TAU, at, chain, clamp, damp, easeBack, hyp, lerp, mul, rnd, ry, rz, save, sc, smooth, tr, writeSave } from './core.js';
import { Game, SHIFTS } from './rules.js';
import { Y0, pose, puff, searchlight, setBridge, smokes, wash } from './ops.js';
import { poseHeli, poseLiner } from './planes.js';
import * as V from './vehicles.js';
import * as W from './world.js';
import * as J from './jelly.js';
import * as Life from './life.js';
import * as View from './view.js';
import { audio } from './audio.js';
import { UI, ui } from './ui.js';

export const HC = { blue: [.2, .5, 1], orange: [1, .5, .1], heli: [1, .8, .15] }, PARTY = ['#19c8d0', '#ffc42e', '#ff7a1c', '#1f6bff', '#ff5f8e', '#ffffff'];
export const LOOK = [['ocean', 0, .2], ['mint', 0, .25], ['ocean', 0, .3], ['grape', 0, .25], ['ocean', 1, .25], ['mint', .18, .95], ['grape', 0, .3], ['ocean', .6, .8]];
export const Play = { g: null, shift: 0, endless: false, help: 0, fingers: new Map(), slow: 1, wait: 0, br: [1, 1], hint: '', hintT: 0, shown: '', area: null, last: 0 };
const has = b => save.seen & b, saw = b => { if (!has(b)) { save.seen |= b; writeSave(); } };

// ---------- camera and the piece of sky the player gets ----------
export function frameIt(asp, snap) {
  const tall = asp < .95, wide = asp > 2.3, o = tall ? { yaw: -PI / 2, pitch: 1.0, fov: 24, x: 0, y: 0, z: 0 } : { yaw: 0, pitch: wide ? .84 : .74, fov: 26, x: 0, y: 0, z: 0 };
  const pts = tall ? [[-13, FLY, -5.5], [-13, FLY, 8.7], [13, FLY, -5.5], [13, FLY, 8.7]] : [[-13.9, FLY, 2.1], [13.9, FLY, 2.1], [-11, 0, -11], [11, 0, -11], [-11, wide ? -1.2 : -5.2, 11], [11, wide ? -1.2 : -5.2, 11]];
  const c = View.fit(o, pts, tall ? { x0: 0, x1: 1, y0: .1, y1: .95 } : { x0: .01, x1: .99, y0: .035, y1: .985 }, asp); View.want(c, 2.6, snap); const S = (tall ? [[.02, .115], [.98, .115], [.02, .96], [.98, .96]] : [[.012, .045], [.988, .045], [.012, .66], [.988, .66]]).map(([a, b]) => View.planeAt(c, asp, a, b, FLY)), X = S.map(p => p[0]).sort((a, b) => a - b), Z = S.map(p => p[1]).sort((a, b) => a - b), zb = tall ? 0 : View.planeAt(c, asp, .5, .95, FLY)[1];
  Play.area = { x0: X[1], x1: X[2], z0: Math.max(-12, Z[1]), z1: Math.min(12.5, tall ? Z[2] : zb), rx: clamp(Math.min(-X[1], X[2]) - 1.45, 11.2, 13.2) }; if (!tall) { const q = View.planeAt(c, asp, .1, .15, FLY)[1]; Play.area.no = [[-99, View.planeAt(c, asp, .35, .08, FLY)[0], -99, q], [View.planeAt(c, asp, .92, .08, FLY)[0], 99, -99, q]]; } /* no arrivals under the score and the pause button */ if (Play.g) Play.g.setArea(Play.area);
}
export function start(shift, endless = false) {
  const same = Play.g && Play.shift === shift && Play.endless === endless; Play.help = same && Play.g.over === 'fail' ? Play.help + 1 : same ? Play.help : 0; Play.shift = shift; Play.endless = endless; Play.g = new Game({ shift, diff: save.diff, area: Play.area, seed: (R.f() * 1e6) | 0, endless, help: Play.help }); Play.fingers.clear(); Play.slow = 1; Play.wait = 0; Play.br = [1, 1]; Play.hint = ''; Play.hintT = 0; smokes.length = 0; const L = endless ? ['ocean', 0, .3] : LOOK[shift]; G.jelly = L[0]; G.nightTo = L[1]; G.wind = L[2]; G.windA = .5; J.letGo(); ui.marks([]); ui.hud(Play.g); ui.hint(null); G.paused = false; Play.over = 0;
}

// ---------- fingers ----------
const px = p => { const s = W.onScreen(p.x, p.y, p.z); return [s[0] * innerWidth, s[1] * innerHeight]; }, unit = () => innerHeight / (2 * Math.tan(View.cam.fov * PI / 360) * View.cam.dist);
export function pick(x, y, any) { const g = Play.g, u = unit(); let b = null, bs = Math.max(UI.touch ? 48 : 34, u * 1.5); for (const p of g.planes) { const f = g.flying(p); if (!(f || (any && (p.st === 'fall' || (p.st === 'stand' && p.ready))))) continue; let d; const q = px(p); d = hyp(q[0] - x, q[1] - y); if (p.st === 'fall') { const w = W.onScreen(p.tx, 0, p.tz); d = Math.min(d, hyp(w[0] * innerWidth - x, w[1] * innerHeight - y)) * .7; } if (p.st === 'in') d += 10; if (p.locked) d += 6; if (d < bs) { bs = d; b = p; } } return b; }
export function down(id, x, y) {
  const g = Play.g; if (!g || g.over) return false; const p = pick(x, y, true); if (!p) return false; if (p.st === 'fall') { rescue(p); return true; } if (p.st === 'stand') { launch(p.stand); return true; } if (g.begin(p.id)) { Play.fingers.set(id, { id: p.id, x, y }); return true; } return false;
}
export function move(id, x, y) {
  const f = Play.fingers.get(id), g = Play.g; if (!f) return; const p = g.get(f.id); if (!p || !p.hand) { Play.fingers.delete(id); return; } f.x = x; f.y = y; const G0 = g.rings[p.kind], r = W.onScreen(G0.x, FLY, G0.z), d = hyp(r[0] * innerWidth - x, r[1] * innerHeight - y), w = View.onPlane(x / innerWidth, y / innerHeight, FLY); if (w) g.drag(p.id, clamp(w[0], g.A.x0 - 1, g.A.x1 + 1), clamp(w[2], g.A.z0 - 1, g.A.z1 + 1));
  if (d < Math.max(UI.touch ? 40 : 28, unit() * 1.15)) { g.lock(p.id); Play.fingers.delete(id); }
}
export function up(id) { const f = Play.fingers.get(id); if (f) { Play.g.end(f.id); Play.fingers.delete(id); } }
export function rescue(p) { p = p || Play.g.planes.filter(q => q.st === 'fall').sort((a, b) => b.t / b.T - a.t / a.T)[0]; if (p && Play.g.rescue(p.id)) { saw(2); Play.slow = 1; if (Play.hint === 'tap') hint(null); return true; } return false; }
export function launch(i) { const g = Play.g; if (i === undefined) { const s = g.stands.filter(q => q.p && q.p.ready && q.p.st === 'stand').sort((a, b) => b.p.wait - a.p.wait)[0]; if (!s) return false; i = s.i; } if (g.launch(i)) { saw(4); if (Play.hint === 'bubble') hint(null); return true; } return false; }

// ---------- what happened ----------
const buzz = v => { try { if (UI.touch && navigator.vibrate) navigator.vibrate(v); } catch (e) { /* not allowed */ } }, sp = (p, t, c) => { const s = W.onScreen(p.x, p.y + .5, p.z); ui.pop(s[0] * innerWidth, s[1] * innerHeight, t, c); };
function hint(k, txt) { Play.hint = k || ''; Play.hintT = 0; if (!k) ui.hint(null); else if (txt) ui.say(txt, k === 'drag' ? 0 : 4); }
function events() {
  const g = Play.g; for (const e of g.ev.splice(0)) { const p = e.p, x = p ? p.x : e.x; switch (e.e) {
    case 'warn': audio.play('ping', .5, e.x); break; case 'enter': if (Play.shift === 0 && !Play.endless && !has(1) && !Play.hint) hint('drag', 'drag'); else if (p.kind === 'heli' && !has(32)) { saw(32); ui.say('heli', 4); } if (p.fuel0 && !has(8)) { saw(8); ui.say('fuel', 4); } break;
    case 'grab': audio.play('grab', .6, x); buzz(8); break; case 'lock': audio.play('lock', .8, x); buzz(16); { const r = g.rings[p.kind]; Life.ring(r.x, FLY, r.z, HC[p.kind], .9, 2.4, .55, .8); } if (Play.hint === 'drag') { saw(1); hint(null); } break;
    case 'final': audio.play('swish', .45, x); break; case 'hold': audio.play('hold', .5, x); if (!has(64)) { saw(64); ui.say('hold', 3); } break; case 'touch': for (let i = 0; i < 8; i++) puff(p.x - .1 + rnd(-.1, .1), GY + .05, p.z + (i & 1 ? .2 : -.2), '#ffffff', rnd(.07, .14), .18, rnd(.5, .9), .5); audio.play('chirp', .5, x); J.kick(p.x, -.5, p.z, 0, -9, 0, 3); break;
    case 'land': case 'gone': audio.play('ding' + Math.min(4, Math.floor((g.combo - 1) / 2)), .8, x); sp(p, '+' + e.pts, e.m > 1 ? 'm' + Math.min(5, e.m) : ''); Life.party(p.x, p.y + .3, p.z, e.e === 'land' ? 12 + e.m * 4 : 8, PARTY); ui.hud(g, 'land'); break; case 'push': audio.play('push', .5, x); break; case 'takeoff': audio.play('takeoff', .55, x); break; case 'ready': audio.play('bubble', .7, STANDS[p.stand]); if (!has(4)) hint('bubble', 'bubble'); break;
    case 'bump': audio.play('bump', .9, e.x); View.shake(1); buzz([20, 30, 40]); for (let i = 0; i < 12; i++) puff(e.x + rnd(-.3, .3), FLY + rnd(-.2, .3), e.z + rnd(-.3, .3), i & 1 ? '#ffffff' : '#ffd23c', rnd(.14, .3), rnd(.1, .7), rnd(.4, .8), .8); Life.ring(e.x, FLY, e.z, [1, .9, .4], .3, 2.2, .4, 1); break; case 'zap': audio.play('zap', .9, x); Play.zap = .4; View.shake(.8); buzz(40); break; case 'empty': audio.play('sput', .7, x); break;
    case 'boing': audio.play('boing', 1, x); buzz(24); break; case 'spring': J.kick(p.x, -.2, p.z, 0, -34, 0, 3.6); J.push(p.x, p.z, .7, -16); Life.splash(p.x, p.z, 14, .8); Life.ring(p.x, .06, p.z, [1, 1, 1], .3, 2.2, .5, .9); Life.party(p.x, .4, p.z, 10, PARTY); sp(p, '+50', 'm2'); break;
    case 'splash': audio.play('splash', 1, x); View.shake(.7); buzz(60); J.kick(p.x, -.3, p.z, 0, -46, 0, 4.2); J.push(p.x, p.z, .9, -26); Life.splash(p.x, p.z, 26, 1.15); Life.ring(p.x, .06, p.z, [1, 1, 1], .4, 3.2, .8, .9); ui.hud(g, 'lost'); if (Play.hint === 'tap') hint(null); break;
    case 'win': case 'fail': Play.wait = e.e === 'win' ? 1.5 : 1.7; Play.fingers.clear(); hint(null); ui.marks([]); audio.play(e.e, .9); if (e.e === 'win') for (let i = 0; i < 5; i++) Life.party(rnd(-7, 7), rnd(1, 3), rnd(-3, 6), 16, PARTY); break;
    default: } if (['fall', 'zap', 'empty'].includes(e.e)) { audio.play('fall', .7, x); if (!has(2)) hint('tap', 'tap'); else ui.say(null); } }
}
function finish() { // the shift is over: stars, score, what opens next
  const g = Play.g, st = g.stars(), first = !Play.endless && st > 0 && !save.stars[Play.shift], rec = Play.endless && g.score > save.best[save.diff]; if (Play.endless) save.best[save.diff] = Math.max(save.best[save.diff], g.score); else if (st) { save.stars[Play.shift] = Math.max(save.stars[Play.shift], st); save.next = Math.max(save.next, Math.min(8, Play.shift + 1)); } writeSave(); ui.result({ st, g, shift: Play.shift, endless: Play.endless, first, rec });
}

// ---------- every frame ----------
export function step(raw) {
  const g = Play.g; let k = 1; if (Play.hint === 'tap' && !g.over) k = .3; Play.slow = damp(Play.slow, k, 9, raw); const dt = raw * Play.slow; G.t += dt; g.step(dt); if (Play.zap > 0) Play.zap -= dt; events(); if (!g.over) { const beep = g.near > .35; if (beep && G.t > (Play.beep || 0)) { Play.beep = G.t + lerp(.55, .24, g.near); audio.play('alarm', .28 + g.near * .3); } for (const p of g.planes) if (p.fuel0 && p.st === 'air' && p.fuel < 7 && G.t > (p.bp || 0)) { p.bp = G.t + lerp(.25, .8, p.fuel / 7); audio.play('low', .4, p.x); } }
  if (Play.wait > 0 && (Play.wait -= raw) <= 0) { finish(); } Life.step(raw, true); if (Math.floor(g.t * 4) !== Play.last) { Play.last = Math.floor(g.t * 4); ui.hud(g); } return dt;
}
const HB = V.poseTug, dim = c => c.map(v => v * (1 - G.night * .25));
export function draw(dt) {
  const g = Play.g, t = G.t, marks = [], N = G.night; Life.draw(dt);
  // the airport at rest
  [0, 1].forEach(i => { const s = g.stands[i].p, on = s && s.st === 'stand' ? 1 : 0; Play.br[i] = damp(Play.br[i], on ? 1.02 : -.02, 3.4, dt); setBridge(i, clamp(Play.br[i])); }); W.put('tug', V.poseTug(pose(-2.08, GY, -4.12, -PI / 2), 0)); W.put('stairs', V.poseStairs(pose(1.18, GY, -3.9, PI / 2), 0)); W.put('shuttle', V.poseShuttle(pose(3.85, GY, -4.99, PI), 0, 0)); W.put('tanker', V.poseTanker(pose(5.35, GY, -4.35, PI), 0)); { const m = pose(-5.1, GY, -4.99, 0); W.put('tractor', V.poseTractor(m, mul(m, tr(-.47, 0, 0)), mul(m, tr(-.88, 0, 0)), 0)); }
  const inH = [0, 0]; for (const p of g.planes) if (p.st === 'roll' && p.s > p.path.ex - .5) inH[p.kind === 'blue' ? 1 : 0] = 1; Life.doorTo(0, inH[0], dt); Life.doorTo(1, inH[1], dt);
  // hoops
  for (const k of ['blue', 'orange', 'heli']) { const r = g.rings[k], need = Play.endless || Play.shift === 7 || g.planes.some(p => p.kind === k && !p.dep) || g.warn.some(w => w.k === k) || g.queue.some(q => q.k === k) || SHIFTS[Play.shift].q.includes(k === 'heli' ? 'h' : k[0]); if (!need) continue; const busy = k === 'heli' ? g.planes.some(p => p.st === 'down') : g.busy(r.d || 0, null), mine = [...Play.fingers.values()].some(f => { const p = g.get(f.id); return p && p.kind === k; }), a = (r.a = damp(r.a ?? 0, 1, 4, dt)), b = (r.b = damp(r.b || 0, busy ? 1 : 0, 6, dt)), h = (r.h = damp(r.h || 0, mine ? 1 : 0, 9, dt)), s = easeBack(clamp(a)) * (1 + .05 * Math.sin(t * 3 + r.x) + h * (.16 + .07 * Math.sin(t * 9))) * (1 - b * .2); W.put('hoop' + k, chain(tr(r.x, FLY - .1 + Math.sin(t * 1.6 + r.x) * .07, r.z), ry(t * .5), sc(s)), 0, h * .5 + .06); const c = HC[k]; W.decal(r.x, FLY - .12, r.z, .9 * s, c, (.3 + h * .3) * (1 - b * .75), .25, 0); if (b > .3) W.decal(r.x, FLY, r.z, .62, [1, 1, 1], .85 * b, .9, 8, (t * .7) % 1, 0); else if (r.d) for (let i = 0; i < 1; i++) W.decal(r.x + r.d * 2.35, FLY - .55, r.z, .78, dim(c), .95 * a, .8, 7, 0, -PI / 2 * r.d); else W.decal(r.x, PAD.y + .03, r.z, 1.15, dim(c), .55 + .25 * Math.sin(t * 4), .5, 1, .86); }
  // storm
  if (g.storm) { const c = g.storm, f = Play.zap > 0 ? .7 : 0, y = FLY + .75 + Math.sin(t * 1.1) * .08; W.put('cloud', chain(tr(c.x, y, c.z), ry(View.cam.yaw), rz(Math.sin(t * .9) * .05), sc(1.12 * c.r / 1.75 * easeBack(clamp(c.on)))), 0, f); if ((t * .8) % 1 < .5 || f) W.put('bolt', chain(tr(c.x + Math.sin(Math.floor(t * .8) * 2.4) * .6, y - .45, c.z + .2), ry(View.cam.yaw), sc(1.3 * clamp(c.on))), 0, 1); W.decal(c.x, FLY - .3, c.z, c.r * .95, [.36, .42, .8], .5 * c.on, .7, 1, .9); W.decal(c.x, .5, c.z, 1.7, [.05, .07, .2], .34 * c.on, 1, 0); if (R.f() < dt * 9) puff(c.x + rnd(-1.3, 1.3), y - .5, c.z + rnd(-.4, .6), '#c9d8ff', .035, -2.6, .55, .8); }
  // planes
  for (const p of g.planes) {
    p.fan = (p.fan || R.f() * 6) + (p.pw || 0) * 26 * dt; p.pop = damp(p.pop ?? (p.dep ? 1 : 0), 1, 7, dt); const hot = p.hand ? 1 : 0; p.gl = damp(p.gl || 0, hot, 10, dt); const kind = p.kind, low = p.y < .32 && ['fall', 'sunk', 'boing'].includes(p.st), wh = p.st === 'sunk' && p.y < -.45 ? 2 : low ? 3 : 1, m = pose(p.x, p.y + (p.st === 'air' ? Math.sin(t * 2.2 + p.id) * .035 : 0), p.z, p.a, p.pitch, p.bank, (1 + p.gl * .12) * lerp(.6, 1, p.pop)), jig = p.y < .9 && !low ? 1 : 0; p.m = m; if (kind === 'heli') { W.put('heli', poseHeli(m, p.fan * .9), jig, p.gl * .5, wh); if (p.st !== 'sunk' && p.st !== 'fall') { searchlight(m, true); wash(p.x, p.y, p.z, p.pw, dt); } } else W.put(kind, poseLiner(m, p.fan, p.flap, p.gear), jig, p.gl * .5, wh);
    if (p.st === 'air' || p.st === 'in') { // ribbon
      const c = dim(HC[kind]); if (p.route.length) { const L = [[p.x, FLY, p.z]], r = p.route, st = r.length > 90 ? 2 : 1; for (let i = 0; i < r.length; i += st) L.push([r[i][0], FLY - .02, r[i][1]]); if (st === 2) L.push([r[r.length - 1][0], FLY - .02, r[r.length - 1][1]]); W.ribbon(L, p.locked ? .15 : .125, c, p.locked ? .95 : .85, .85, p.locked ? .72 : .4, 0); const e = L[L.length - 1]; if (!p.locked) W.sprite(e[0], FLY, e[2], .24 + .05 * Math.sin(t * 8), c, .95, .9, 3, 0, 0, false, .2); }
      else if (p.st === 'air' && !(p.calm > 1)) W.decal(p.x, FLY - .1, p.z, 1.28 + .06 * Math.sin(t * 5), c, .5 + .2 * Math.sin(t * 5), .35, 1, .93);
      if (p.fuel0) { const f = clamp(p.fuel / p.fuel0), q = f > .5 ? [.3, .85, .4] : f > .25 ? [1, .72, .1] : [1, .25, .15], big = f < .25 ? 1 + .08 * Math.sin(t * 14) : 1; W.decal(p.x, FLY + .45, p.z, 1.12 * big, [.05, .1, .16], .42, 1, 8, 1); W.decal(p.x, FLY + .46, p.z, 1.12 * big, q, 1, 1, 8, f, View.cam.yaw === 0 ? PI : PI + View.cam.yaw); } }
    if (p.alarm > .25 && (p.st === 'air' || p.st === 'hold')) W.decal(p.x, FLY - .05, p.z, 1.5 + .22 * Math.sin(t * 16), [1, .2, .22], .4 + .55 * p.alarm, .8, 1, .86); if (p.calm > 0 && p.st === 'air') W.sprite(p.x, FLY, p.z, 1.55, [.9, 1, 1], .5 * clamp(p.calm), .2, 6);
    if (p.st === 'fall') { const u = p.t / p.T, w = 1 - u; W.decal(p.tx, .05, p.tz, .5 + 1.9 * w, [1, .35, .25], .95, .9, 1, .84); W.decal(p.tx, .05, p.tz, .5, [1, 1, 1], .7 + .3 * Math.sin(t * 18), .9, 1, .6); if (R.f() < dt * 26) puff(p.x + rnd(-.1, .1), p.y + .1, p.z + rnd(-.1, .1), '#f4f7ff', rnd(.1, .2), .5, .9, .7); if (g.over !== 'fail') { const s = W.onScreen(p.x, p.y + .2, p.z); marks.push(['tap' + p.id, 'tap', s[0] * innerWidth, s[1] * innerHeight, p, 1 - u]); } }
    if (p.st === 'sunk' && p.y > -.9 && R.f() < dt * 8) Life.splash(p.x + rnd(-.3, .3), p.z + rnd(-.3, .3), 1, .3); if (p.st === 'stand' && p.ready && !g.over) { const s = W.onScreen(p.x, GY + 1.0, p.z); marks.push(['dep' + p.id, 'dep', s[0] * innerWidth, s[1] * innerHeight - 6, p, clamp(p.wait / 10)]); W.decal(p.x, GY + .05, p.z, 1.45 + .06 * Math.sin(t * 5), [1, 1, 1], .75, .6, 1, .92); } if (['line', 'takeoff', 'climb'].includes(p.st) && p.y < 2.5 && R.f() < dt * 24) { const s = R.f() < .5 ? -1 : 1, q = at(m, -.35, -.2, .47 * s); puff(q[0], q[1], q[2], '#ffffff', .07, .06, .5, .22); }
  }
  // arrivals about to appear
  for (const w of g.warn) { const A = g.A, ins = 1.15, x = clamp(w.x, A.x0 + ins, A.x1 - ins), z = clamp(w.z, A.z0 + ins, A.z1 - ins), k = .6 + .4 * Math.sin(t * 11), c = HC[w.k]; W.decal(x, FLY, z, 1.05, [1, 1, 1], .55 * k, .9, 3); W.decal(x, FLY + .02, z, .86, c, 1, 1, 7, 0, -w.a - PI / 2); W.decal(x, FLY, z, 1.05 + (1.9 - w.t) * .25, c, .9 * k, .8, 1, .86); }
  if (!g.over) ui.marks(marks); hints(dt);
}
function hints(dt) { // the pointing hand
  const g = Play.g, h = Play.hint; if (!h || g.over) return; Play.hintT += dt; const S = (x, y, z) => { const s = W.onScreen(x, y, z); return [s[0] * innerWidth, s[1] * innerHeight]; };
  if (h === 'drag') { const p = g.planes.find(q => g.flying(q) && !q.locked && !q.hand); if (!p || Play.fingers.size) { ui.hint(null); return; } const r = g.rings[p.kind], a = S(p.x, p.y, p.z), b = S(r.x, FLY, r.z), u = (Play.hintT * .55) % 1.25, k = smooth(.08, .85, u); ui.hint({ x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k) + Math.sin(k * PI) * 18, down: u > .06 && u < .95, a: clamp(Math.min(u * 12, (1.2 - u) * 6)), from: a, to: [lerp(a[0], b[0], k), lerp(a[1], b[1], k)] }); }
  else if (h === 'tap') { const p = g.planes.find(q => q.st === 'fall'); if (!p) { ui.hint(null); return; } const a = S(p.x, p.y, p.z), u = (Play.hintT * 3) % 1; ui.hint({ x: a[0], y: a[1], down: u > .5, a: 1 }); } else if (h === 'bubble') { const s = g.stands.find(q => q.p && q.p.ready && q.p.st === 'stand'); if (!s) { hint(null); return; } const a = S(s.p.x, GY + 1, s.p.z), u = (Play.hintT * 1.6) % 1; ui.hint({ x: a[0] + 8, y: a[1] + 4, down: u > .5, a: 1 }); }
}
