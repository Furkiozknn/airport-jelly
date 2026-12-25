// Small fish that circle inside the jelly.
import { Geo } from './kit.js';
import { PI, rx, ry, rz, sc, tr } from './core.js';
export const FISH = ['#ff8a1f', '#ffd23c', '#ff5f8e'];
export function fish(i, q = 1) { const g = new Geo(q), X = [.13, .11, .06, 0, -.07, -.12], h = [.004, .026, .05, .056, .034, .014], w = [.003, .014, .024, .025, .013, .005]; g.mat(FISH[i], .25, 1).loft(X.map((x, k) => Array.from({ length: 9 }, (_, j) => { const a = j / 9 * PI * 2; return [x, -Math.cos(a) * h[k], Math.sin(a) * w[k]]; })), { cap1: true, paint: k => (k === 2 ? ['#ffffff', .25, 1] : null) }); g.mat(FISH[(i + 1) % 3], .3, .9).ext([[-.11, 0], [-.19, .055], [-.17, 0], [-.19, -.055]], .008); g.ext([[.03, .045], [-.03, .09], [-.05, .04]], .007); g.mat('#1c2330', .2, 1); for (const s of [-1, 1]) g.in(tr(.092, .008, s * .015), () => g.ball(.0085, 6, 5)); return g.done(); }
