// Shape of the island and the sea floor. Shared by the terrain mesh, the painted map and the water.
import { B, GY, H, PAD, TAU, clamp, fbm2, hyp, lerp, noise2, smooth } from './core.js';
const HX = 9.75, HZ = 5.62, CZ = -1.62, CR = 2.9;
// Distance to the coast line, positive on land
export function coast(x, z) { const a = Math.atan2(z - CZ, x), qx = Math.abs(x) - (HX - CR), qz = Math.abs(z - CZ) - (HZ - CR), d = CR - (hyp(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)); return d + .13 * Math.sin(a * 7 + 1) + .09 * Math.sin(a * 13 + 4) + (noise2(x * .9 + 40, z * .9 + 9) - .5) * .36; }
export function height(x, z) {
  const d = coast(x, z), n = fbm2(x * .35 + 3, z * .35 + 8, 3); let y;
  if (d > 1.15) y = GY; else if (d > 0) { const t = d / 1.15; y = GY * (t * t * (3 - 2 * t) * .55 + t * .45); } else if (d > -.9) y = d * .13 - .37 * (d / .9) ** 2 * .8; else if (d > -2.6) y = lerp(-.413, -1.75 - n * .7, ((-.9 - d) / 1.7) ** .9 * (1 - .25 * ((-.9 - d) / 1.7)) / .75); else y = -1.75 - n * .7 - .35 * smooth(-2.5, -5, d);
  const p = hyp(x - PAD.x, z - PAD.z); y = Math.max(y, lerp(-.5, -3, smooth(1.0, 2.9, p + (noise2(x * 1.3, z * 1.3) - .5) * .5)));   // the little reef under the helipad
  return y;
}
export function contour(k, n = 260) { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 13; for (let j = 0; j < 16; j++) { const m = (lo + hi) / 2; if (coast(c * m * 1, CZ + s * m) > k) lo = m; else hi = m; } o.push([c * lo, CZ + s * lo]); } return o; }

// Terrain grid plus the four cut walls just inside the jelly. 16 bytes per vertex: position, normal
export function landMesh(nx, rows = 7) {
  const E = B - .42, R = 1.45, P = [], I = [], n = nx, id = (i, j) => j * n + i, e = .04;
  const sq = (a, b) => { const k = E - R, x = a * E, z = b * E, qx = clamp(x, -k, k), qz = clamp(z, -k, k); let dx = x - qx, dz = z - qz; if (dx && dz) { const m = Math.max(Math.abs(dx), Math.abs(dz)), l = hyp(dx, dz); dx *= m / l; dz *= m / l; } return [qx + dx, qz + dz]; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [x, z] = sq(i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1), h = height(x, z), nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = hyp(nx, 2 * e, nz); P.push([x, h, z, nx / l, 2 * e / l, nz / l]); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1); if (Math.abs(P[b][1] - P[c][1]) < Math.abs(P[a][1] - P[d][1])) I.push(a, c, b, b, c, d); else I.push(a, c, d, a, d, b); }
  const ring = []; for (let i = 0; i < n - 1; i++) ring.push(id(i, 0)); for (let j = 0; j < n - 1; j++) ring.push(id(n - 1, j)); for (let i = n - 1; i > 0; i--) ring.push(id(i, n - 1)); for (let j = n - 1; j > 0; j--) ring.push(id(0, j));
  const L = ring.length, base = P.length; for (let k = 0; k < rows; k++) for (let q = 0; q < L; q++) { const p = P[ring[q]], a = P[ring[(q + L - 1) % L]], b = P[ring[(q + 1) % L]]; let nx = -(b[2] - a[2]), nz = b[0] - a[0]; if (nx * p[0] + nz * p[2] < 0) { nx = -nx; nz = -nz; } const l = hyp(nx, nz) || 1; P.push([p[0], lerp(p[1], -H + .12, k / (rows - 1)), p[2], nx / l, 0, nz / l]); }
  for (let k = 0; k < rows - 1; k++) for (let q = 0; q < L; q++) { const r = (q + 1) % L, a = base + k * L + q, b = base + k * L + r; I.push(a, a + L, b, b, a + L, b + L); }
  const buf = new ArrayBuffer(P.length * 16), F = new Float32Array(buf), C = new Int8Array(buf); P.forEach((q, i) => { F[i * 4] = q[0]; F[i * 4 + 1] = q[1]; F[i * 4 + 2] = q[2]; for (let k = 0; k < 3; k++) C[i * 16 + 12 + k] = Math.round(q[3 + k] * 127); });
  for (let i = 0; i < I.length; i += 3) { const a = P[I[i]], b = P[I[i + 1]], c = P[I[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; if ((uy * wz - uz * wy) * a[3] + (uz * wx - ux * wz) * a[4] + (ux * wy - uy * wx) * a[5] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
  return { data: new Uint8Array(buf), index: new Uint32Array(I), count: I.length, n: P.length };
}
