// Geometry kit: everything on the island is built from these few shapes. One vertex is 28 bytes:
// position, normal, atlas uv, colour (alpha: night glow), roughness / coat / kind / part.
import { I34, TAU, clamp, mul, norm, cross, sub } from './core.js';

export const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const KIND = { plain: 0, paint: 1, leaf: 2, lamp: 3, glass: 4 };

// Leaves out points that hardly change a line
const thin = (p, e) => { if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], d = sub3(b, a), l = Math.hypot(...d) || 1; let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const q = sub3(p[i], a), t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l / l), h = Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); if (h > m) { m = h; k = i; } } return m < e ? [a, b] : [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)]; }, sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];

export class Geo {
  constructor(q = 1) { this.q = q; this.f = []; this.b = []; this.I = []; this.n = 0; this.m = I34(); this.st = []; this.part = 0; this.mat('#ffffff'); this.lamps = []; }
  seg(n) { return Math.max(3, Math.round(n * this.q)); }                    // detail: fewer sides on small devices
  mat(c, ro = .38, co = .8, kind = 0, em = 0) { this.c = Array.isArray(c) ? c : rgb(c); this.ro = ro; this.co = co; this.kd = kind; this.em = em; this.uvf = null; return this; }
  paint(uvf, ro = .3, co = 1, c = '#ffffff', em = 0) { this.mat(c, ro, co, KIND.paint, em); this.uvf = uvf; return this; }
  push(...ms) { this.st.push(this.m); for (const m of ms) this.m = mul(this.m, m); return this; }
  pop() { this.m = this.st.pop(); return this; }
  in(m, fn) { this.push(...(Array.isArray(m[0]) ? m : [m])); fn(this); return this.pop(); }
  v(x, y, z, nx, ny, nz, u, w) {
    const m = this.m, X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7], Z = m[8] * x + m[9] * y + m[10] * z + m[11];
    // cofactor matrix keeps normals right under stretching
    let a = (m[5] * m[10] - m[6] * m[9]) * nx + (m[6] * m[8] - m[4] * m[10]) * ny + (m[4] * m[9] - m[5] * m[8]) * nz, b = (m[2] * m[9] - m[1] * m[10]) * nx + (m[0] * m[10] - m[2] * m[8]) * ny + (m[1] * m[8] - m[0] * m[9]) * nz, c = (m[1] * m[6] - m[2] * m[5]) * nx + (m[2] * m[4] - m[0] * m[6]) * ny + (m[0] * m[5] - m[1] * m[4]) * nz;
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]), l = Math.hypot(a, b, c) * (det < 0 ? -1 : 1) || 1; a /= l; b /= l; c /= l;
    if (this.uvf) [u, w] = this.uvf(x, y, z, nx, ny, nz); this.f.push(X, Y, Z, a, b, c, u || 0, w || 0); this.b.push(this.c[0], this.c[1], this.c[2], this.em, this.ro, this.co, this.kd, this.part); return this.n++;
  }
  tri(a, b, c) { this.I.push(a, b, c); return this; }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); return this; }
  lamp(x, y, z, c, s = .1, blink = 0) { const m = this.m; this.lamps.push({ p: [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]], c: rgb(c), s, blink, part: this.part }); return this; }

  // Flat four-cornered face, corners in order around it
  face(p, uv) { const n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0]))), i = p.map((q, k) => this.v(q[0], q[1], q[2], n[0], n[1], n[2], uv ? uv[k][0] : 0, uv ? uv[k][1] : 0)); return this.quad(...i); }
  // Box around the origin with soft edges of radius r
  box(w, h, d, r = 0) {
    if (this.q < .6 && Math.max(w, h, d) < .36) r = 0; // too small to see a soft edge on a phone
    const X = w / 2, Y = h / 2, Z = d / 2; r = Math.min(r, X, Y, Z); const F = [];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, H = [X, Y, Z], n = [0, 0, 0]; n[a] = s; const id = {}; for (const p of [-1, 1]) for (const q of [-1, 1]) { const v = [0, 0, 0]; v[a] = s * H[a]; v[b] = p * (H[b] - r); v[c] = q * (H[c] - r); id[p + ',' + q] = this.v(...v, ...n); } this.quad(id['-1,-1'], id['1,-1'], id['1,1'], id['-1,1']); F.push({ a, s, id }); }
    if (r <= 0) return this; const at = (a, s) => F.find(f => f.a === a && f.s === s), vtx = (a, s, t) => { const f = at(a, s[a]), b = (a + 1) % 3, c = (a + 2) % 3; return f.id[(t && t[b] !== undefined ? t[b] : s[b]) + ',' + (t && t[c] !== undefined ? t[c] : s[c])]; };
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (const p of [-1, 1]) for (const q of [-1, 1]) { const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[a] = -1; s1[a] = 1; s0[b] = s1[b] = p; s0[c] = s1[c] = q; this.quad(vtx(b, s0), vtx(b, s1), vtx(c, s1), vtx(c, s0)); } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; this.tri(vtx(0, s), vtx(1, s), vtx(2, s)); } return this;
  }
  // Box sitting on y = 0
  slab(w, h, d, r = 0) { return this.in([1, 0, 0, 0, 0, 1, 0, h / 2, 0, 0, 1, 0], () => this.box(w, h, d, r)); }
  // Turned shape around y; profile [[radius, y], ...], sharp corners stay sharp
  lathe(p, n = 24, a0 = 0, a1 = TAU) {
    if (this.q < .6) p = thin(p, .009); n = this.seg(n); const s = []; for (let i = 0; i < p.length - 1; i++) { const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = Math.hypot(dx, dy) || 1; s.push([dy / l, -dx / l]); }
    const ring = (r, y, nr, ny) => { const o = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, c = Math.cos(a), e = Math.sin(a); o.push(this.v(r * c, y, r * e, nr * c, ny, nr * e, k / n, y)); } return o; };
    let prev = null; for (let i = 0; i < s.length; i++) { const soft = j => j >= 0 && j < s.length && s[j][0] * s[i][0] + s[j][1] * s[i][1] > .55, n0 = soft(i - 1) ? norm([s[i][0] + s[i - 1][0], s[i][1] + s[i - 1][1], 0]) : [...s[i], 0], n1 = soft(i + 1) ? norm([s[i][0] + s[i + 1][0], s[i][1] + s[i + 1][1], 0]) : [...s[i], 0], A = prev && soft(i - 1) ? prev : ring(p[i][0], p[i][1], n0[0], n0[1]), C = ring(p[i + 1][0], p[i + 1][1], n1[0], n1[1]); for (let k = 0; k < n; k++) this.quad(A[k], C[k], C[k + 1], A[k + 1]); prev = C; } return this;
  }
  cyl(r0, r1, h, n = 20, cap = 3) { const p = [[r0, 0], [r1, h]]; if (cap & 1) p.unshift([0, 0]); if (cap & 2) p.push([0, h]); return this.lathe(p, n); }
  // Cylinder with rounded rims
  drum(r, h, b = .02, n = 20) { return this.lathe([[0, 0], [r - b, 0], [r - b * .3, b * .3], [r, b], [r, h - b], [r - b * .3, h - b * .3], [r - b, h], [0, h]], n); }
  ball(r, n = 16, m = 10) { m = Math.max(4, this.seg(m)); const p = []; for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + Math.PI * i / m; p.push([Math.max(0, r * Math.cos(a)), r * Math.sin(a)]); } return this.lathe(p, n); }
  // Skin over rings of points; uv(i / rings, j / around); paint(i, j) may change the material per face
  loft(rings, { close = true, cap0 = false, cap1 = false, uv, paint } = {}) {
    const R = rings.length, N = rings[0].length, w = close ? N : N - 1, P = (i, j) => rings[clamp(i, 0, R - 1)][close ? (j + N) % N : clamp(j, 0, N - 1)], nrm = [];
    let sg = 1; { const c = rings[R >> 1].reduce((a, q) => [a[0] + q[0] / N, a[1] + q[1] / N, a[2] + q[2] / N], [0, 0, 0]); let s = 0; for (let j = 0; j < N; j++) { const n = cross(sub(P((R >> 1) + 1, j), P((R >> 1) - 1, j)), sub(P(R >> 1, j + 1), P(R >> 1, j - 1))), d = sub(P(R >> 1, j), c); s += n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; } if (close && s < 0) sg = -1; }
    for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const n = cross(sub(P(i + 1, j), P(i - 1, j)), sub(P(i, j + 1), P(i, j - 1))), l = Math.hypot(...n); nrm.push(l > 1e-9 ? [n[0] / l * sg, n[1] / l * sg, n[2] / l * sg] : [i ? 1 : -1, 0, 0]); }
    const keep = this.snap(), ids = {}, get = (i, j, k) => { const key = k + ':' + i + ':' + j; if (ids[key] === undefined) { const jj = j % N, q = rings[i][jj], n = nrm[i * N + jj], t = uv ? uv(i / (R - 1), j / w) : [0, 0]; ids[key] = this.v(q[0], q[1], q[2], n[0], n[1], n[2], t[0], t[1]); } return ids[key]; };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < w; j++) { let k = 0; if (paint) { const m = paint(i, j, R, N); this.back(keep); if (m) { this.mat(...m); k = m.join(); } } this.quad(get(i, j, k), get(i + 1, j, k), get(i + 1, j + 1, k), get(i, j + 1, k)); }
    this.back(keep); for (const [on, i, d] of [[cap0, 0, -1], [cap1, R - 1, 1]]) if (on) { const c = rings[i].reduce((a, q) => [a[0] + q[0] / N, a[1] + q[1] / N, a[2] + q[2] / N], [0, 0, 0]), o = rings[i === 0 ? 1 : R - 2].reduce((a, q) => [a[0] + q[0] / N, a[1] + q[1] / N, a[2] + q[2] / N], [0, 0, 0]), n = norm(sub(c, o)), t = uv ? uv(i ? 1 : 0, 0) : [0, 0], m = this.v(...c, ...n, ...t), e = rings[i].map(q => this.v(...q, ...n, ...t)); for (let j = 0; j < N; j++) this.tri(m, e[j], e[(j + 1) % N]); } return this;
  }
  snap() { return [this.c, this.ro, this.co, this.kd, this.em, this.uvf]; }
  back(s) { [this.c, this.ro, this.co, this.kd, this.em, this.uvf] = s; }
  // Pipe along points
  tube(pts, r, n = 8, shut = false) { if (this.q < .6 && !shut) pts = thin(pts, .006); n = this.seg(n); const L = pts.length, R = []; let up = [0, 1, 0]; for (let i = 0; i < L; i++) { const a = pts[shut ? (i + L - 1) % L : Math.max(0, i - 1)], b = pts[shut ? (i + 1) % L : Math.min(L - 1, i + 1)], t = norm(sub(b, a)); if (Math.abs(t[0] * up[0] + t[1] * up[1] + t[2] * up[2]) > .95) up = [t[1], t[2], t[0]]; const s = norm(cross(t, up)), u = cross(s, t); up = u; const rr = typeof r === 'function' ? r(i / (L - 1)) : r, q = []; for (let k = 0; k < n; k++) { const g = k / n * TAU, c = Math.cos(g) * rr, e = Math.sin(g) * rr; q.push([pts[i][0] + s[0] * c + u[0] * e, pts[i][1] + s[1] * c + u[1] * e, pts[i][2] + s[2] * c + u[2] * e]); } R.push(q); } if (shut) R.push(R[0]); return this.loft(R, { cap0: !shut, cap1: !shut }); }
  // Outline in x, y pushed out along z, both ends closed, optional soft rim
  ext(o, d, r = 0) {
    const A = o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0); if (A < 0) o = [...o].reverse(); const N = o.length, sn = o.map((p, i) => { const q = o[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }), ins = o.map((p, i) => { const a = sn[(i + N - 1) % N], b = sn[i], c = 1 + a[0] * b[0] + a[1] * b[1]; return [p[0] - (a[0] + b[0]) / c * r, p[1] - (a[1] + b[1]) / c * r]; }), T = ear(ins), z = d / 2;
    for (const s of [1, -1]) { const e = ins.map(p => this.v(p[0], p[1], z * s, 0, 0, s, p[0], p[1])); for (const t of T) this.tri(e[t[0]], e[t[1]], e[t[2]]); if (r > 0) for (let i = 0; i < N; i++) { const j = (i + 1) % N, n = sn[i], a = this.v(o[i][0], o[i][1], (z - r) * s, n[0], n[1], 0), b = this.v(o[j][0], o[j][1], (z - r) * s, n[0], n[1], 0); this.quad(e[i], e[j], b, a); } }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, n = sn[i], l = z - r; this.quad(this.v(o[i][0], o[i][1], l, n[0], n[1], 0), this.v(o[j][0], o[j][1], l, n[0], n[1], 0), this.v(o[j][0], o[j][1], -l, n[0], n[1], 0), this.v(o[i][0], o[i][1], -l, n[0], n[1], 0)); } return this;
  }
  add(g, m = I34(), part = 0) { const keep = this.m; this.m = mul(this.m, m); const base = this.n, s = this.snap(), pt = this.part; this.uvf = null; for (let i = 0; i < g.n; i++) { const f = g.f, b = g.b, o = i * 8; this.c = [b[o], b[o + 1], b[o + 2]]; this.em = b[o + 3]; this.ro = b[o + 4]; this.co = b[o + 5]; this.kd = b[o + 6]; this.part = b[o + 7] + part; this.v(f[o], f[o + 1], f[o + 2], f[o + 3], f[o + 4], f[o + 5], f[o + 6], f[o + 7]); } for (const i of g.I) this.I.push(i + base); this.back(s); this.part = pt; this.m = keep; return this; }

  // Packed buffers; every triangle is turned to face along its normals
  done() {
    const n = this.n, buf = new ArrayBuffer(n * 28), F = new Float32Array(buf), C = new Int8Array(buf), U = new Uint8Array(buf), S = new Uint16Array(buf), q = v => Math.round(clamp(v) * 255); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) { const a = i * 8, o = i * 7, p = i * 28; for (let k = 0; k < 3; k++) { const v = this.f[a + k]; F[o + k] = v; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; C[p + 12 + k] = Math.round(this.f[a + 3 + k] * 127); } S[p / 2 + 8] = Math.round(clamp(this.f[a + 6]) * 65535); S[p / 2 + 9] = Math.round(clamp(this.f[a + 7]) * 65535); for (let k = 0; k < 6; k++) U[p + 20 + k] = q(this.b[a + k]); U[p + 26] = this.b[a + 6]; U[p + 27] = this.b[a + 7]; }
    const I = this.I, out = new Uint32Array(I.length); let m = 0; for (let i = 0; i < I.length; i += 3) { let a = I[i] * 8, b = I[i + 1] * 8, c = I[i + 2] * 8; const f = this.f, x1 = f[b] - f[a], y1 = f[b + 1] - f[a + 1], z1 = f[b + 2] - f[a + 2], x2 = f[c] - f[a], y2 = f[c + 1] - f[a + 1], z2 = f[c + 2] - f[a + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; if (nx * nx + ny * ny + nz * nz < 1e-16) continue; const d = nx * (f[a + 3] + f[b + 3] + f[c + 3]) + ny * (f[a + 4] + f[b + 4] + f[c + 4]) + nz * (f[a + 5] + f[b + 5] + f[c + 5]); out[m++] = I[i]; out[m++] = d < 0 ? I[i + 2] : I[i + 1]; out[m++] = d < 0 ? I[i + 1] : I[i + 2]; }
    return { data: U, index: out.slice(0, m), count: m, n, lo, hi, lamps: this.lamps };
  }
}
function ear(p) { const id = p.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0; while (id.length > 3 && guard++ < 5000) { let cut = false; for (let i = 0; i < id.length; i++) { const a = id[(i + id.length - 1) % id.length], b = id[i], c = id[(i + 1) % id.length]; if (area(p[a], p[b], p[c]) <= 1e-12) continue; let ok = true; for (const k of id) if (k !== a && k !== b && k !== c && area(p[a], p[b], p[k]) >= 0 && area(p[b], p[c], p[k]) >= 0 && area(p[c], p[a], p[k]) >= 0) { ok = false; break; } if (ok) { out.push([a, b, c]); id.splice(i, 1); cut = true; break; } } if (!cut) id.splice(0, 1); } if (id.length === 3) out.push(id); return out; }
// Outline helpers
export const round = (w, h, r, n = 4, x = 0, y = 0) => { const o = []; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const g = (a + i / n) * TAU / 4; o.push([x + sx * (w / 2 - r) + Math.cos(g) * r, y + sy * (h / 2 - r) + Math.sin(g) * r]); } return o; };
export const arc = (r, a0, a1, n, x = 0, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
