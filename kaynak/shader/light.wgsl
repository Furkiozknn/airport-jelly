@group(0) @binding(1) var tSh: texture_depth_2d;
@group(0) @binding(2) var sSh: sampler_comparison;
// Water does not need sharp shadows: fewer samples
fn sunSoft(p: vec3f, soft: f32) -> lo {
  let q: vec4f = F.svp * vec4f(p.x, p.y + .035, p.z, 1.); let c: vec3f = vec3f(q.x * .5 + .5, .5 - q.y * .5, q.z - .0009);
#if LITE
  let v: lo = textureSampleCompareLevel(tSh, sSh, c.xy, c.z);
#else
  let e: f32 = F.prj.z * soft; let v: lo = (textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(-.8, -.4) * e, c.z) + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(.4, -.8) * e, c.z) + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(.8, .4) * e, c.z) + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(-.4, .8) * e, c.z)) * .25;
#endif
  let b: vec2f = abs(c.xy - .5); return select(v, 1., max(b.x, b.y) > .495 || c.z > .999);
}
fn sunAt(p: vec3f, n: vec3f, soft: f32) -> lo {
  let q: vec4f = F.svp * vec4f(p + n * .035, 1.); let c: vec3f = vec3f(q.x * .5 + .5, .5 - q.y * .5, q.z - .0009); let e: f32 = F.prj.z * soft;
#if LITE
  let s: lo = textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(-.7, -.3) * e, c.z) + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(.6, -.6) * e, c.z) + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(.1, .8) * e, c.z); let v: lo = s / 3.;
#else
  var s: lo = 0.;
  for (var i: i32 = 0; i < 9; i++) { let a: f32 = f32(i) * 2.4 + .6; let r: f32 = sqrt((f32(i) + .5) / 9.); s = s + textureSampleCompareLevel(tSh, sSh, c.xy + vec2f(cos(a), sin(a)) * r * e * 1.25, c.z); }
  let v: lo = s / 9.;
#endif
  let b: vec2f = abs(c.xy - .5); return select(v, 1., max(b.x, b.y) > .495 || c.z > .999);
}
