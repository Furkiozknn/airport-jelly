//@use common light
@group(0) @binding(3) var tCau: texture_2d<f32>;
@group(0) @binding(4) var sRep: sampler;
@group(0) @binding(5) var tFlo: texture_2d<f32>;
@group(0) @binding(6) var sLin: sampler;
struct VO {
  @builtin(position) pos: vec4f,
  @location(0) q: vec2f,
};
@vertex fn vs(@builtin(vertex_index) k: u32) -> VO { let p: vec2f = vec2f(f32((k << 1u) & 2u), f32(k & 2u)) * 2. - 1.; var o: VO; o.pos = vec4f(p, .9999999, 1.); o.q = p; return o; }
fn slab(o: vec3f, d: vec3f, lo_: vec3f, hi: vec3f) -> f32 { let a: vec3f = (lo_ - o) / d; let b: vec3f = (hi - o) / d; let n: vec3f = min(a, b); let f: vec3f = max(a, b); return max(min(min(f.x, f.y), f.z) - max(max(max(n.x, n.y), n.z), 0.), 0.); }
// The floor around the block: light that crossed the jelly arrives tinted, the ground inside the block stops it
// alpha: how much light shimmers there
fn rug(p: vec3f, c0: vec3f) -> vec4f {
  let B: f32 = F.sig.w; let H: f32 = F.tin.w; let q: vec2f = abs(p.xz) - (B - 1.4); let e: f32 = length(max(q, vec2f(0.))) - 1.4; if (e > 8.) { return vec4f(c0, 0.); }
  let s: vec3f = normalize(F.sun.xyz + vec3f(.0003)); let night: f32 = F.sunC.w; var ink: vec3f = vec3f(0.); var core: f32 = 0.;
  for (var j: i32 = 0; j < 4; j++) { let w: vec3f = normalize(s + vec3f(cos(f32(j) * 1.7), 0., sin(f32(j) * 1.7)) * .05); ink = ink + exp(-F.sig.rgb * slab(p, w, vec3f(-B, -H, -B), vec3f(B, 0., B)) * .3) * .25; core = core + (1. - exp(-1.1 * slab(p, w, vec3f(-B + .3, -H, -B + .3), vec3f(B - .3, -H * .52, B - .3)))) * .25; }
  let near: f32 = exp(-max(e, 0.) * .55); let shd: f32 = 1. - .34 * near * near - .4 * exp(-max(e, 0.) * 5.);
  let shade: f32 = (1. - ink.r) * (1. - core * .6) * (1. - night * .7); let c: vec3f = c0 * mix(vec3f(1.), ink, .82 * (1. - night * .5)) * (1. - core * .34) + F.tin.rgb * (shade * .1); return vec4f(c * shd + F.tin.rgb * near * (.05 + night * .05), shade * shd);
}
// That floor is painted once into a small picture and only looked up afterwards
@fragment fn fsM(i: VO) -> @location(0) vec4f { let c: vec4f = rug(vec3f(i.q.x * 26., F.flo.w, -i.q.y * 26.), F.flo.rgb); return vec4f(sqrt(c.rgb / 1.5), c.a); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let d: vec3f = normalize(F.fwd.xyz + F.rgt.xyz * i.q.x + F.upv.xyz * i.q.y); let sky: vec3f = mix(F.bak.rgb, F.bak.rgb * .86, saturate(d.y * 1.6 + .15));
  if (d.y > -.004) { return show(sky); }
  let t: f32 = (F.flo.w - F.cam.y) / d.y; let p: vec3f = F.cam.xyz + d * t; let r: f32 = length(p.xz); let fall: f32 = mix(1.05, .8, smoothstep(4., 46., r)); var c: vec3f = F.flo.rgb * fall;
  if (F.bak.w > .5) {
    let m: lo4 = textureSampleLevel(tFlo, sLin, p.xz / 52. + .5, 0.); let ca: lo = textureSampleLevel(tCau, sRep, p.xz * .11 + F.cam.w * .012, 0.).r; c = (m.rgb * m.rgb * 1.5 + F.tin.rgb * (m.a * ca * F.sbc.w * .2)) * fall;
  } else { let v: f32 = sunAt(p, vec3f(0., 1., 0.), 5.); c = c * mix(.6, 1., v) * (1. - .22 * exp(-r * .9)); }
  let far: f32 = mix(9., 42., F.bak.w); let k: f32 = max(smoothstep(0., .17, -d.y), 1. - smoothstep(far * .35, far, r)); // seen flat, the distant floor melts into the wall
  return show(mix(sky, mix(c, sky, smoothstep(30., 95., t * .8)), k));
}
