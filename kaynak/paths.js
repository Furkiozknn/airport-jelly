// Rounded ways on the ground and in the air, and things that drive along them.
import { TAU, clamp, hyp, lerp, smooth } from './core.js';

export class Path {
  // pts: [x, z, corner radius]; ys: [[distance, height], ...] or one height
  constructor(pts, ys = 0, { shut = false, r = .6 } = {}) {
    const P = [], n = pts.length, step = .07; const add = (x, z) => { const l = P[P.length - 1]; if (!l || hyp(l[0] - x, l[1] - z) > 1e-4) P.push([x, z]); };
    for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; if (!shut && (i === 0 || i === n - 1)) { add(b[0], b[1]); continue; } let ax = a[0] - b[0], az = a[1] - b[1], cx = c[0] - b[0], cz = c[1] - b[1]; const la = hyp(ax, az), lc = hyp(cx, cz); ax /= la; az /= la; cx /= lc; cz /= lc; const half = Math.acos(clamp(ax * cx + az * cz, -1, 1)) / 2; if (half > 1.55) { add(b[0], b[1]); continue; } const R = Math.min(b[2] ?? r, Math.min(la, lc) * (shut || (i > 1 && i < n - 2) ? .499 : .98) * Math.tan(half)), t = R / Math.tan(half), k = Math.max(3, Math.ceil(R * (Math.PI - 2 * half) / (step * 2.4)));
      const mx = ax + cx, mz = az + cz, ml = hyp(mx, mz), d = R / Math.sin(half), ox = b[0] + mx / ml * d, oz = b[1] + mz / ml * d, a0 = Math.atan2(b[1] + az * t - oz, b[0] + ax * t - ox); let a1 = Math.atan2(b[1] + cz * t - oz, b[0] + cx * t - ox); while (a1 - a0 > Math.PI) a1 -= TAU; while (a0 - a1 > Math.PI) a1 += TAU; for (let q = 0; q <= k; q++) { const g = lerp(a0, a1, q / k); add(ox + Math.cos(g) * R, oz + Math.sin(g) * R); } }
    if (shut) add(P[0][0], P[0][1]); this.P = P; this.shut = shut; const L = (this.L = [0]); for (let i = 1; i < P.length; i++) L.push(L[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); this.len = L[L.length - 1]; this.ys = ys; this.k = 0;
  }
  // Distance along the way of its point closest to (x, z); straight pieces only have corners at their ends
  near(x, z) { const { P, L } = this; let b = 0, m = 1e9; for (let i = 0; i < P.length - 1; i++) { const p = P[i], ex = P[i + 1][0] - p[0], ez = P[i + 1][1] - p[1], l = L[i + 1] - L[i], t = clamp(((x - p[0]) * ex + (z - p[1]) * ez) / (l * l)), d = hyp(p[0] + ex * t - x, p[1] + ez * t - z); if (d < m) { m = d; b = L[i] + t * l; } } return b; }
  y(s) { const Y = this.ys; if (typeof Y === 'number') return Y; if (s <= Y[0][0]) return Y[0][1]; for (let i = 1; i < Y.length; i++) if (s < Y[i][0]) return lerp(Y[i - 1][1], Y[i][1], smooth(Y[i - 1][0], Y[i][0], s)); return Y[Y.length - 1][1]; }
  // [x, y, z, heading]
  at(s) {
    const { P, L } = this, n = P.length; if (this.shut) { s %= this.len; if (s < 0) s += this.len; } const q = s; let i = this.k; if (i > n - 2 || L[i] > s) i = 0; while (i < n - 2 && L[i + 1] < s) i++; this.k = i; const a = P[i], b = P[i + 1], l = L[i + 1] - L[i], t = (s - L[i]) / l, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
    // heading eased between neighbouring pieces
    const h = j => { const c = P[this.shut ? (j + n - 1) % (n - 1) : clamp(j, 0, n - 2)], d = P[(this.shut ? (j + n - 1) % (n - 1) : clamp(j, 0, n - 2)) + 1]; return Math.atan2(-(d[1] - c[1]), d[0] - c[0]); }, h0 = h(i); let o = t < .5 ? h(i - 1) : h(i + 1), k = Math.abs(t - .5); if (t < 0 || t > 1) k = 0; let dh = o - h0; dh = ((dh + Math.PI) % TAU + TAU) % TAU - Math.PI; if (Math.abs(dh) > 1.2) dh = 0; return [x, this.y(q), z, h0 + dh * k];
  }
}

// Follows a list of legs: { p: path, v: speed, rev: backwards, hold: () => may go on }
export class Mover {
  constructor(x, z, a, y) { this.x = x; this.y = y; this.z = z; this.a = a; this.v = 0; this.s = 0; this.roll = 0; this.legs = []; this.i = 0; this.acc = 1.6; this.done = true; this.path = null; }
  go(legs) { this.legs = legs; this.i = 0; this.s = legs[0].from || 0; this.v = 0; this.done = false; return this; }
  step(dt) {
    if (this.done) { this.v = 0; return false; } const g = this.legs[this.i], p = g.p, left = p.len - this.s, top = g.v || .8, want = Math.min(top, Math.sqrt(2 * this.acc * Math.max(0, left)) + .02); this.v += clamp(want - this.v, -4 * dt * this.acc, dt * this.acc); this.s += this.v * dt; this.roll += this.v * dt * (g.rev ? -1 : 1);
    if (this.s >= p.len - .004) { this.s = p.len; } const q = p.at(this.s); this.path = p; this.x = q[0]; this.z = q[2]; this.a = q[3] + (g.rev ? Math.PI : 0); if (this.s >= p.len) { this.v = 0; if (++this.i >= this.legs.length) this.done = true; else this.s = 0; } return true;
  }
}
