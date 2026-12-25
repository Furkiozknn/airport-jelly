// Things that belong to the game only: the three hoops, the storm cloud and its bolt.
import { PI, TAU, chain, rx, ry, rz, sc, tr } from './core.js';
import { Geo } from './kit.js';

export const HUE = { blue: '#1f6bff', orange: '#ff7a1c', heli: '#ffc21f' };
export function hoop(k, q = 1) { // a life ring lying flat, planes come down through it
  const g = new Geo(q), R = .98, r = .15, P = Array.from({ length: 13 }, (_, i) => { const a = -PI + i / 12 * TAU; return [R + Math.cos(a) * r, Math.sin(a) * r]; });
  for (let i = 0; i < 8; i++) { g.mat(i & 1 ? '#ffffff' : HUE[k], .1, 1, 0, i & 1 ? .22 : .5).lathe(P, 6, i / 8 * TAU, (i + 1) / 8 * TAU); } return g.done();
}
export function cloud(q = 1) { // looks towards +z
  const g = new Geo(q), L = [[0, .1, 0, .78, '#7d8fc4'], [.78, -.04, .06, .56, '#6b7cb4'], [-.8, -.02, .02, .58, '#6b7cb4'], [.38, .42, -.12, .5, '#93a5d6'], [-.36, .46, -.1, .46, '#93a5d6'], [1.22, -.12, -.02, .34, '#5f70a8'], [-1.24, -.1, 0, .36, '#5f70a8'], [.3, -.14, .42, .46, '#7486bd'], [-.34, -.14, .4, .46, '#7486bd']];
  for (const [x, y, z, r, c] of L) g.mat(c, .3, .8).in(chain(tr(x, y, z), sc(1, .82, 1)), () => g.ball(r, 18, 11)); for (const s of [-1, 1]) { g.mat('#ffffff', .15, 1, 0, .2).in(chain(tr(s * .26, .22, .74), sc(1, 1.15, .5)), () => g.ball(.15, 14, 9)); g.mat('#1b2040', .1, 1).in(chain(tr(s * .235, .19, .81), sc(1, 1.1, .45)), () => g.ball(.075, 12, 8)); g.mat('#39457a', .4, .6).in(chain(tr(s * .29, .43, .74), rz(s * .42), rx(-.2)), () => g.box(.32, .075, .08, .03)); }
  g.mat('#39457a', .4, .6).in(chain(tr(0, -.02, .86), sc(1, .6, .5)), () => g.ball(.07, 10, 7)); return g.done();
}
export function bolt(q = 1) { const g = new Geo(q); g.mat('#ffd83a', .2, 1, 0, 1); g.in(rx(0), () => g.ext([[.04, 0], [.2, 0], [.07, -.26], [.2, -.26], [-.1, -.72], [-.01, -.36], [-.13, -.36]].reverse(), .07, 0)); return g.done(); }
