//@use common light dive
@group(0) @binding(3) var tJig: texture_3d<f32>;
@group(0) @binding(4) var tGnd: texture_2d<f32>;
@group(0) @binding(5) var tCau: texture_2d<f32>;
@group(0) @binding(6) var sLin: sampler;
@group(0) @binding(7) var sJig: sampler;
@group(0) @binding(8) var sRep: sampler;
@group(0) @binding(9) var tGlo: texture_2d<f32>;
fn nt(p: vec2f) -> f32 { return textureSampleLevel(tCau, sRep, p / 32., 0.).g; }
struct VO {
  @builtin(position) pos: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) bp: vec3f,
};
fn jig(p: vec3f) -> vec3f { if (F.prj.w < .5) { return vec3f(0.); } let u: vec3f = clamp(vec3f(p.x / F.sig.w * .5 + .5, 1. + p.y / F.tin.w, p.z / F.sig.w * .5 + .5), vec3f(0.), vec3f(1.)); return textureSampleLevel(tJig, sJig, (u * vec3f(16., 6., 16.) + .5) / vec3f(17., 7., 17.), 0.).xyz; }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec4f) -> VO { var o: VO; let q: vec3f = p + jig(p); o.wp = q; o.bp = p; o.n = n.xyz; o.pos = F.vp * vec4f(q, 1.); return o; }
@vertex fn vsU(@location(0) p: vec3f, @location(1) n: vec4f) -> VO { var o: VO; let q: vec3f = p + jig(p); o.wp = q; o.bp = p; o.n = n.xyz; o.pos = F.vp * vec4f(dive(q), 1.); return o; }
@vertex fn vsS(@location(0) p: vec3f, @location(1) n: vec4f) -> VO { var o: VO; let q: vec3f = p + jig(p); o.wp = q; o.bp = p; o.n = n.xyz; o.pos = F.svp * vec4f(q, 1.); return o; }
// Coloured geological layers, like a cake cut with a warm knife
fn strata(p: vec3f) -> vec3f {
  let w: f32 = nt(p.xz * .42) * .5 + nt(p.xz * 1.3 + 7.) * .16 + nt(vec2f(p.x + p.z, p.y) * vec2f(.9, .4)) * .12; let y: f32 = (p.y + F.tin.w) / F.tin.w * 5. + (w - .4) * .95;
  var c: vec3f = vec3f(.33, .13, .36); c = mix(c, vec3f(.74, .18, .4), smoothstep(.36, .42, y)); c = mix(c, vec3f(.95, .4, .33), smoothstep(.78, .84, y)); c = mix(c, vec3f(1., .8, .55), smoothstep(1.17, 1.21, y)); c = mix(c, vec3f(.98, .6, .3), smoothstep(1.3, 1.36, y)); c = mix(c, vec3f(.36, .6, .58), smoothstep(1.66, 1.7, y)); c = mix(c, vec3f(.99, .87, .66), smoothstep(1.84, 1.9, y));
  let g: f32 = nt(vec2f(p.x + p.z * .7, p.y * 6.) * vec2f(3., 2.)); return c * (.9 + .2 * g);
}
fn cau(p: vec2f) -> lo { let t: f32 = F.cam.w * .045; let a: lo = textureSample(tCau, sRep, p * .17 + vec2f(t, t * .7)).r; let b: lo = textureSample(tCau, sRep, p * .21 + vec2f(-t * .8, t * .5) + .37).r; return min(a, b) * 2.3; }
fn grain(p: vec2f) -> f32 {
#if LITE
  let b: vec4f = textureSampleLevel(tCau, sRep, p * .11, 0.); return b.g * .6 + b.b * .4;
#else
  return nt(p * 1.7) * .5 + nt(p * 5.) * .3 + nt(p * 13.) * .2;
#endif
}
fn land(i: VO, under: f32) -> vec3f {
  let N: vec3f = normalize(i.n); let p: vec3f = i.bp; let uv: vec2f = vec2f((p.x + 10.2) / 20.4, (p.z + 7.95) / 12.75);
  let g: lo4 = textureSample(tGnd, sLin, uv); let b: vec2f = abs(uv - .5); let inm: lo = 1. - smoothstep(.485, .499, max(b.x, b.y));
  let bed: f32 = grain(p.xz); var sand: vec3f = mix(vec3f(.93, .82, .62), vec3f(1., .92, .76), bed); sand = sand * (.94 + .06 * sin(p.x * 7. + bed * 9. + p.z * 3.));
  var a: vec3f = mix(sand, g.rgb, inm * smoothstep(-.42, -.12, p.y));
  if (N.y < .74) { a = mix(a, strata(p), 1. - smoothstep(.5, .74, N.y)); } a = a * a;
  var sh: lo = 1.; if (under > .5) { sh = sunSoft(i.wp, 2.2); } else { sh = sunAt(i.wp, N, 1.6); } let nl: lo = saturate(dot(N, F.sun.xyz)); let night: lo = F.sunC.w; var sun: vec3f = F.sunC.rgb * (nl * sh); var amb: vec3f = mix(F.gnd.rgb, F.sky.rgb, N.y * .5 + .5);
  let gw: vec2f = vec2f((p.x + 11.) / 22., (p.z + 11.) / 22.); var glow: vec3f = vec3f(0.); if (night > .01 && p.y > -.6) { glow = textureSampleLevel(tGlo, sLin, gw, 0.).rgb * night; }
  if (under > .5) { let d: f32 = max(-p.y, 0.); let ca: lo = cau(p.xz + F.sun.xz * d); if (p.y > .1) { return a * (sun + amb); } let cut: f32 = 1. - smoothstep(.2, .6, N.y); let k: vec3f = exp(-F.sig.rgb * d * mix(.95, .1, cut)); sun = sun * k * (.52 + F.sbc.w * 1.35 * ca * smoothstep(.02, .5, d) * (1. - cut)); amb = amb * k + F.tin.rgb * (.12 * smoothstep(0., 2., d) * (1. - night * .75)); amb = amb + F.sky.rgb * (cut * .75); return a * (sun + amb + glow * k); }
  let V: vec3f = normalize(F.cam.xyz - i.wp); let wet: lo = (1. - g.a) * inm; let R: vec3f = reflect(-V, N); let f: lo = .03 + .5 * p5(1. - saturate(dot(N, V)));
  return a * (sun + amb + glow) + env(R, .55) * (f * (.25 + wet) * F.sky.w * .6);
}
@fragment fn fs(i: VO) -> @location(0) vec4f { return show(land(i, 0.)); }
@fragment fn fsU(i: VO) -> @location(0) vec4f { return show(land(i, 1.)); }
