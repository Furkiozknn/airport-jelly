// Cameras: the fixed game view, the free orbit, the follow camera and the turntable.
import { FLY, PI, TAU, at, clamp, damp, hyp, lerp, wrapPi } from './core.js';
import * as W from './world.js';

export const cam = { yaw: .6, pitch: .62, dist: 46, x: 0, y: -1, z: 0, fov: 26, px: 0, py: 0, roll: 0, near: 4 };
const goal = { ...cam }; let rate = 3, shakeT = 0, shakeA = 0;
export const want = (o, r = 3, snap = false) => { Object.assign(goal, o); rate = r; goal.yaw = cam.yaw + wrapPi(goal.yaw - cam.yaw); if (snap) Object.assign(cam, goal); };
export const target = () => goal; export const shake = (a, t = .35) => { shakeA = Math.max(shakeA, a); shakeT = Math.max(shakeT, t); };
export function eyeOf(c) { const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), ty = Math.tan(c.fov * PI / 360), asp = W.W.asp || 1.6, f = [-Math.sin(c.yaw) * cp, -sp, -Math.cos(c.yaw) * cp], r = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)], u = [-Math.sin(c.yaw) * sp, cp, -Math.cos(c.yaw) * sp], ox = -c.px * ty * asp * c.dist, oy = -c.py * ty * c.dist, to = [c.x + r[0] * ox + u[0] * oy, c.y + u[1] * oy, c.z + r[2] * ox + u[2] * oy]; return { eye: [to[0] - f[0] * c.dist, to[1] - f[1] * c.dist, to[2] - f[2] * c.dist], to, ty, near: c.near ?? clamp(c.dist * .12, .25, 6), far: 260, f, r, u }; }
export function update(dt, t, mayShake) { const k = 1 - Math.exp(-rate * dt); for (const q of ['yaw', 'pitch', 'x', 'y', 'z', 'fov', 'px', 'py']) cam[q] += (goal[q] - cam[q]) * k; cam.dist = Math.exp(lerp(Math.log(cam.dist), Math.log(goal.dist), k)); cam.near = clamp(cam.dist * .12, .25, 6); const v = eyeOf(cam); if (shakeT > 0) { shakeT -= dt; if (mayShake) { const a = shakeA * clamp(shakeT / .35) * cam.dist * .004; for (let i = 0; i < 3; i++) { const o = (Math.sin(t * 71 + i * 2.1) + Math.sin(t * 113 + i * 4.7)) * .5 * a; v.eye[i] += o; v.to[i] += o; } } if (shakeT <= 0) shakeA = 0; } return v; }

// Distance and pan that put the given points exactly into a rectangle of the screen (0..1, y down)
export function fit(o, pts, rect, asp) {
  const c = { ...cam, ...o, px: 0, py: 0, dist: o.dist || 45 }, ty = Math.tan(c.fov * PI / 360), cx = (rect.x0 + rect.x1) - 1, cy = 1 - (rect.y0 + rect.y1), w = rect.x1 - rect.x0, h = rect.y1 - rect.y0; W.W.asp = asp;
  for (let n = 0; n < 14; n++) { const v = eyeOf(c); let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const p of pts) { const q = [p[0] - v.eye[0], p[1] - v.eye[1], p[2] - v.eye[2]], z = q[0] * v.f[0] + q[1] * v.f[1] + q[2] * v.f[2], X = (q[0] * v.r[0] + q[1] * v.r[1] + q[2] * v.r[2]) / (z * ty * asp), Y = (q[0] * v.u[0] + q[1] * v.u[1] + q[2] * v.u[2]) / (z * ty); a = Math.min(a, X); b = Math.max(b, X); d = Math.min(d, Y); e = Math.max(e, Y); } const s = Math.max((b - a) / (2 * w), (e - d) / (2 * h)); c.px += cx - (a + b) / 2; c.py += cy - (d + e) / 2; const nd = c.dist * lerp(1, s, .9); c.px *= 1; c.dist = nd; }
  return { yaw: c.yaw, pitch: c.pitch, dist: c.dist, px: c.px, py: c.py, x: c.x, y: c.y, z: c.z, fov: c.fov };
}
// Point of a level plane under a place of the screen
export function onPlane(sx, sy, y) { const d = W.ray(sx, sy), e = W.W.view.eye; if (Math.abs(d[1]) < 1e-4) return null; const t = (y - e[1]) / d[1]; return t > 0 ? [e[0] + d[0] * t, y, e[2] + d[2] * t, t] : null; }
// The same for a camera that is not on stage yet
export function planeAt(c, asp, sx, sy, y) { const old = W.W.asp; W.W.asp = asp; const v = eyeOf(c); W.W.asp = old; const a = (sx * 2 - 1) * v.ty * asp, b = (1 - sy * 2) * v.ty, d = [0, 1, 2].map(i => v.f[i] + v.r[i] * a + v.u[i] * b), t = (y - v.eye[1]) / d[1]; return [v.eye[0] + d[0] * t, v.eye[2] + d[2] * t]; }
