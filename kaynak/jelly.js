// The block of jelly: a lattice of springs for the body, a height field for the water on top, and the glossy shell mesh.
import { B, H, clamp } from './core.js';

// ---------- body: 9 x 4 x 9 nodes, the bottom layer sticks to the plate ----------
const NX = 9, NY = 4, NZ = 9, NN = NX * NY * NZ, ix = (i, j, k) => i + NX * (j + NY * k), SX = 2 * B / (NX - 1), SY = H / (NY - 1);
const u = new Float64Array(NN * 3), v = new Float64Array(NN * 3), f = new Float64Array(NN * 3), e = new Float64Array(NN * 3), K0 = 2300;
// Springs of one direction share their numbers, so each direction is a set of straight runs through the lattice
const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [0, 1, 1], [0, 1, -1], [1, 0, 1], [1, 0, -1], [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1]].map(([a, b, c]) => {
  const x = a * SX, y = b * SY, z = c * SX, l = Math.hypot(x, y, z), w = 1 / (l * l * l * (Math.abs(a) + Math.abs(b) + Math.abs(c))), runs = []; for (let k = Math.max(0, -c); k < NZ - Math.max(0, c); k++) for (let j = Math.max(0, -b); j < NY - Math.max(0, b); j++) runs.push(ix(0, j, k) * 3);
  return { o: ix(a, b, c) * 3, n: (NX - a) * 3, runs: new Int32Array(runs), w: [x * x * w, y * y * w, z * z * w, x * y * w, x * z * w, y * z * w] };
});
export const grab = { on: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, w: null };
const near = (x, y, z, r) => { const o = []; for (let k = 0; k < NZ; k++) for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) { const dx = -B + i * SX - x, dy = -H + j * SY - y, dz = -B + k * SX - z, w = Math.exp(-(dx * dx + dy * dy + dz * dz) / (r * r)); if (w > .02) o.push([ix(i, j, k) * 3, w]); } return o; };
export function grabAt(x, y, z) { grab.on = true; grab.x = x; grab.y = y; grab.z = z; grab.tx = grab.ty = grab.tz = 0; const w = near(x, y, z, 5.2), s = w.reduce((a, q) => a + q[1], 0); grab.w = w.map(([i, q]) => [i, q / s]); }
export const letGo = () => { grab.on = false; };
export function kick(x, y, z, px, py, pz, r = 3.4) { for (const [i, w] of near(x, y, z, r)) { v[i] += px * w; v[i + 1] += py * w; v[i + 2] += pz * w; } awake = 1; }
let awake = 0; export const energy = () => awake;
export const tune = { rate: 180 }; // steps per second; phones take fewer
export function stepBody(dt, firm, damping) {
  if (!awake && !grab.on) return false; const n = Math.max(1, Math.ceil(dt * tune.rate - .01)), h = dt / n, ks = K0 * firm, cd = 1.872 * (.5 + .5 * firm), g = Math.exp(-h * (.3 + 1.1 * damping));
  for (let s = 0; s < n; s++) {
    f.fill(0); for (let i = 0; i < NN * 3; i++) e[i] = ks * u[i] + cd * v[i];
    for (const D of dirs) { const [xx, yy, zz, xy, xz, yz] = D.w, o = D.o; for (const r of D.runs) for (let a = r, b = r + o, q = r + D.n; a < q; a += 3, b += 3) { const X = e[b] - e[a], Y = e[b + 1] - e[a + 1], Z = e[b + 2] - e[a + 2], fx = xx * X + xy * Y + xz * Z, fy = xy * X + yy * Y + yz * Z, fz = xz * X + yz * Y + zz * Z; f[a] += fx; f[a + 1] += fy; f[a + 2] += fz; f[b] -= fx; f[b + 1] -= fy; f[b + 2] -= fz; } }
    if (grab.on) { let cx = 0, cy = 0, cz = 0, W2 = 0; for (const [i, w] of grab.w) { cx += u[i] * w; cy += u[i + 1] * w; cz += u[i + 2] * w; W2 += w * w; } const kg = 16000 * (.5 + .5 * firm); cx = (grab.tx - cx) * kg; cy = (grab.ty - cy) * kg; cz = (grab.tz - cz) * kg; for (const [i, w] of grab.w) { f[i] += cx * w; f[i + 1] += cy * w; f[i + 2] += cz * w; } }
    for (let k = 0; k < NZ; k++) for (let j = 1; j < NY; j++) for (let i = 0, o = ix(0, j, k) * 3; i < NX; i++, o += 3) for (let c = o; c < o + 3; c++) { v[c] = (v[c] + f[c] * h) * g; u[c] += v[c] * h; }
  }
  let m = 0; for (let i = 0; i < NN * 3; i++) m = Math.max(m, Math.abs(u[i]), Math.abs(v[i]) * .1); awake = m > .0008 ? m : 0; if (!awake) { u.fill(0); v.fill(0); } return true;
}
export function resetBody() { u.fill(0); v.fill(0); awake = 1; grab.on = false; }
// How far a point of the resting block has moved
export function moved(x, y, z, o = [0, 0, 0]) {
  const a = clamp((x + B) / SX, 0, NX - 1.001), b = clamp((y + H) / SY, 0, NY - 1.001), c = clamp((z + B) / SX, 0, NZ - 1.001), i = a | 0, j = b | 0, k = c | 0, p = a - i, q = b - j, r = c - k; o[0] = o[1] = o[2] = 0;
  for (let n = 0; n < 8; n++) { const w = (n & 1 ? p : 1 - p) * (n & 2 ? q : 1 - q) * (n & 4 ? r : 1 - r), s = ix(i + (n & 1), j + (n >> 1 & 1), k + (n >> 2)) * 3; o[0] += u[s] * w; o[1] += u[s + 1] * w; o[2] += u[s + 2] * w; } return o;
}
// Smoothed copy, twice as fine, as half floats for the graphics card
const FX = 17, FY = 7, FZ = 17, t1 = new Float32Array(FX * NY * NZ * 3), t2 = new Float32Array(FX * FY * NZ * 3), t3 = new Float32Array(FX * FY * FZ * 3), half = new Uint16Array(FX * FY * FZ * 4), cv = new Float32Array(1), ci = new Uint32Array(cv.buffer);
const toH = x => { cv[0] = x; const b = ci[0], s = b >>> 16 & 32768, e = (b >>> 23 & 255) - 112; return e <= 0 ? s : e > 30 ? s | 31743 : s | e << 10 | b >>> 13 & 1023; };
const fine = (src, dst, n, m, stride, count, base) => { for (let c = 0; c < count; c++) { const o = base(c); for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const a = i >> 1, p = o[0] + a * stride + k; dst[o[1] + i * stride + k] = i & 1 ? (src[p] + src[p + stride]) * .5 : a === 0 || a === n - 1 ? src[p] : src[p] * .75 + (src[p - stride] + src[p + stride]) * .125; } } };
export function bodyTexture() {
  for (let r = 0; r < NY * NZ; r++) for (let i = 0; i < FX; i++) for (let k = 0; k < 3; k++) { const a = i >> 1, p = (r * NX + a) * 3 + k; t1[(r * FX + i) * 3 + k] = i & 1 ? (u[p] + u[p + 3]) * .5 : a === 0 || a === NX - 1 ? u[p] : u[p] * .75 + (u[p - 3] + u[p + 3]) * .125; }
  fine(t1, t2, NY, FY, FX * 3, NZ * FX, c => { const z = Math.floor(c / FX), x = c % FX; return [(z * NY * FX + x) * 3, (z * FY * FX + x) * 3]; });
  fine(t2, t3, NZ, FZ, FX * FY * 3, FX * FY, c => [c * 3, c * 3]);
  for (let i = 0; i < FX * FY * FZ; i++) { half[i * 4] = toH(t3[i * 3]); half[i * 4 + 1] = toH(t3[i * 3 + 1]); half[i * 4 + 2] = toH(t3[i * 3 + 2]); } return half;
}
export const BODY = { w: FX, h: FY, d: FZ };

// ---------- water: heights on an N x N grid ----------
const RE = .5, RC = 1.7, RB = .3; export const EDGE = B - RE;
export const water = { N: 0, h: null, v: null, land: null, calm: true };
export function makeWater(N, isLand) { Object.assign(water, { N, h: new Float32Array(N * N), v: new Float32Array(N * N), land: new Uint8Array(N * N), calm: true }); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) water.land[j * N + i] = isLand((i / (N - 1) * 2 - 1) * EDGE, (j / (N - 1) * 2 - 1) * EDGE) ? 1 : 0; }
export function push(x, z, r, a) { const { N, v: V } = water, s = (N - 1) / (2 * EDGE), cx = (x + EDGE) * s, cz = (z + EDGE) * s, R = r * s * 2, i0 = Math.max(0, Math.ceil(cx - R)), i1 = Math.min(N - 1, Math.floor(cx + R)), j0 = Math.max(0, Math.ceil(cz - R)), j1 = Math.min(N - 1, Math.floor(cz + R)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = ((i - cx) ** 2 + (j - cz) ** 2) / (r * s) ** 2; V[j * N + i] += a * Math.exp(-d); } water.calm = false; }
export function stepWater(dt, damping) {
  if (water.calm) return false; const { N, h, v: V, land } = water, c = 30 * (N / 97) ** 2 * dt * 3.2, g = Math.exp(-dt * (.35 + 1.5 * damping)), back = 1.6 * dt; let m = 0;
  for (let j = 0; j < N; j++) { const up = j ? -N : 0, dn = j < N - 1 ? N : 0; for (let i = 0, o = j * N; i < N; i++, o++) V[o] = (V[o] + (h[o + up] + h[o + dn] + h[i ? o - 1 : o] + h[i < N - 1 ? o + 1 : o] - 4 * h[o]) * c - h[o] * back) * g; }
  for (let o = 0; o < N * N; o++) { h[o] += V[o] * dt; if (land[o]) { h[o] *= .86; V[o] *= .86; } if (h[o] > .9) h[o] = .9; else if (h[o] < -.7) h[o] = -.7; const a = Math.abs(h[o]); if (a > m) m = a; } if (m < .0006) { h.fill(0); V.fill(0); water.calm = true; } return true;
}
export function level(x, z) { const { N, h } = water, a = clamp((x / EDGE * .5 + .5) * (N - 1), 0, N - 1.001), b = clamp((z / EDGE * .5 + .5) * (N - 1), 0, N - 1.001), i = a | 0, j = b | 0, p = a - i, q = b - j, o = j * N + i; return (h[o] * (1 - p) + h[o + 1] * p) * (1 - q) + (h[o + N] * (1 - p) + h[o + N + 1] * p) * q; }

// ---------- the shell: water on top, rounded edges, bulging sides ----------
export function shellMesh(N, rows, k1, k2, hidden) { // k1, k2: steps of the rounded edges. hidden: true where the island always covers the water
  const P = [], I = [], rc = RC - RE, inner = EDGE - rc, ring = [], outN = [];
  const put = (x, y, z, nx, ny, nz, w) => { P.push([x, y, z, nx, ny, nz, w]); return P.length - 1; };
  const sq = (a, b) => { const x = a * EDGE, z = b * EDGE, qx = clamp(x, -inner, inner), qz = clamp(z, -inner, inner); let dx = x - qx, dz = z - qz; if (dx && dz) { const m = Math.max(Math.abs(dx), Math.abs(dz)), l = Math.hypot(dx, dz); dx *= m / l; dz *= m / l; } return [qx + dx, qz + dz, dx, dz]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [x, z] = sq(i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1); put(x, 0, z, 0, 1, 0, 1); }
  const dry = P.map(q => hidden(q[0], q[2])); for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const o = j * N + i; if (!(dry[o] && dry[o + 1] && dry[o + N] && dry[o + N + 1])) I.push(o, o + N, o + 1, o + 1, o + N, o + N + 1); }
  for (let i = 0; i < N - 1; i++) ring.push([i, 0]); for (let j = 0; j < N - 1; j++) ring.push([N - 1, j]); for (let i = N - 1; i > 0; i--) ring.push([i, N - 1]); for (let j = N - 1; j > 0; j--) ring.push([0, j]);
  for (const [i, j] of ring) { const a = i / (N - 1) * 2 - 1, b = j / (N - 1) * 2 - 1, [, , dx, dz] = sq(a, b); let nx = dx, nz = dz; if (!(Math.abs(dx) > 1e-6 && Math.abs(dz) > 1e-6)) { nx = Math.abs(a) >= Math.abs(b) ? Math.sign(a) : 0; nz = nx ? 0 : Math.sign(b); } const l = Math.hypot(nx, nz); outN.push([nx / l, nz / l]); }
  const L = ring.length, loops = []; for (let k = 1; k <= k1; k++) { const a = k / k1 * Math.PI / 2; loops.push([RE * Math.sin(a), -RE * (1 - Math.cos(a)), Math.sin(a), Math.cos(a), Math.cos(a) ** 2]); }
  for (let k = 1; k <= rows; k++) { const t = k / rows, y = -RE + (-H + RB + RE) * t; loops.push([RE + .13 * Math.sin(Math.PI * t), y, 1, -.13 * Math.PI * Math.cos(Math.PI * t) / (H - RE - RB) * -1, 0]); }
  for (let k = 1; k <= k2; k++) { const a = k / k2 * Math.PI / 2; loops.push([RE - RB * (1 - Math.cos(a)), -H + RB * (1 - Math.sin(a)), Math.cos(a), -Math.sin(a), 0]); }
  let prev = ring.map(([i, j]) => j * N + i); const edge = [];
  for (const [o, y, nr, ny, w] of loops) { const cur = ring.map(([i, j], q) => { const s = j * N + i, id = put(P[s][0] + outN[q][0] * o, y, P[s][2] + outN[q][1] * o, outN[q][0] * nr, ny, outN[q][1] * nr, w); if (w > .001) edge.push([id, s, w]); return id; }); for (let q = 0; q < L; q++) { const r = (q + 1) % L; I.push(prev[q], cur[q], prev[r], prev[r], cur[q], cur[r]); } prev = cur; }
  const n = P.length, buf = new ArrayBuffer(n * 16), F = new Float32Array(buf), C = new Int8Array(buf); P.forEach((q, i) => { F[i * 4] = q[0]; F[i * 4 + 1] = q[1]; F[i * 4 + 2] = q[2]; const l = Math.hypot(q[3], q[4], q[5]); C[i * 16 + 12] = q[3] / l * 127; C[i * 16 + 13] = q[4] / l * 127; C[i * 16 + 14] = q[5] / l * 127; C[i * 16 + 15] = q[6] * 127; });
  for (let i = 0; i < I.length; i += 3) { const a = P[I[i]], b = P[I[i + 1]], c = P[I[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; if ((uy * wz - uz * wy) * a[3] + (uz * wx - ux * wz) * a[4] + (ux * wy - uy * wx) * a[5] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
  return { data: new Uint8Array(buf), index: new Uint32Array(I), count: I.length, n, edge, dyn: new Float32Array(n * 3) };
}
export function shellHeights(S) { // wave height and slopes for the shell's vertices
  const { N, h } = water, d = S.dyn, s = (N - 1) / (2 * EDGE) * .5; for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o++) { d[o * 3] = h[o]; d[o * 3 + 1] = (h[i < N - 1 ? o + 1 : o] - h[i ? o - 1 : o]) * s; d[o * 3 + 2] = (h[j < N - 1 ? o + N : o] - h[j ? o - N : o]) * s; }
  for (const [id, q, w] of S.edge) { d[id * 3] = h[q] * w; d[id * 3 + 1] = d[q * 3 + 1] * w; d[id * 3 + 2] = d[q * 3 + 2] * w; } return d;
}
