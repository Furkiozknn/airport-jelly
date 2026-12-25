// Shared numbers, maths, state and the saved progress.
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, wrapPi = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const easeOut = t => 1 - (1 - t) ** 3, easeBack = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2, hyp = Math.hypot;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const R = { f: Math.random }, rnd = (a = 1, b) => (b === undefined ? R.f() * a : a + R.f() * (b - a));
const h2 = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
export const fbm2 = (x, y, o = 4) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); n += a; a *= .5; x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; } return s / n; };

// ---- small matrices: 3 rows of 4 for things, column-major 4x4 for the camera ----
export const I34 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
export const tr = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], sc = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export const rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; }, ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; }, rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
export const chain = (...m) => m.reduce(mul), at = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function mul4(a, b, o = new Float32Array(16)) { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
// Camera basis and projection with depth 0..1
export function look(eye, to, up = [0, 1, 0]) { const f = norm(sub(to, eye)), r = norm(cross(f, up)), u = cross(r, f); return { f, r, u, v: new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]) }; }
export const persp = (ty, asp, n, f, ox = 0, oy = 0) => new Float32Array([1 / (ty * asp), 0, 0, 0, 0, 1 / ty, 0, 0, ox, oy, -f / (f - n), -1, 0, 0, -n * f / (f - n), 0]), ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / (f - n), 0, 0, 0, -n / (f - n), 1]);

// ---- the stage: x east, z south, y up; the calm water is y = 0 ----
export const B = 11, H = 5.2, GY = .32, FLOOR = -H - .02;          // half size and height of the jelly, airport level, studio floor
export const RW = { z: 2.1, x: 8.35, hw: .8 }, TW = -.62, FLY = 3.4;   // runway centre line and half length, taxiway, flight level
export const STANDS = [-3.7, -.45, 2.8], NOSE = -4.55, PAD = { x: 6.9, z: 7.0, r: 1.3, y: .46 };

export const G = { mode: 'title', t: 0, night: 0, nightTo: 0, wind: .25, windA: .5, firm: 1, damp: 1, jelly: 'ocean', speed: 1, paused: false, reduced: false, lite: false };

const KEY = 'airportjelly.v1';
export const save = { lang: '', mute: false, diff: 0, stars: [], best: [0, 0, 0], next: 0, jelly: 'ocean', shake: true, seen: 0 };
export function loadSave() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') for (const k in save) if (typeof o[k] === typeof save[k] && Array.isArray(o[k]) === Array.isArray(save[k])) save[k] = o[k]; } catch (e) { /* storage blocked: start fresh */ }
  save.stars = Array.from({ length: 8 }, (_, i) => clamp(+save.stars[i] || 0, 0, 3) | 0); save.best = [0, 1, 2].map(i => Math.max(0, +save.best[i] || 0)); save.next = clamp(save.next | 0, 0, 8); if (![0, 1, 2].includes(save.diff)) save.diff = 0;
  if (!['ocean', 'mint', 'grape'].includes(save.jelly)) save.jelly = 'ocean'; if (save.lang !== 'tr' && save.lang !== 'en') save.lang = /^tr/i.test(navigator.language || '') ? 'tr' : 'en';
}
export function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private window */ } }
