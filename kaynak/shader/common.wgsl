alias lo = f32; alias lo2 = vec2f; alias lo3 = vec3f; alias lo4 = vec4f;
struct Frame {
  vp: mat4x4f,
  svp: mat4x4f,
  cam: vec4f,   // camera position, time
  fwd: vec4f,   // camera forward, wind
  rgt: vec4f,   // camera right times half width at distance 1, wind direction x
  upv: vec4f,   // camera up times half height at distance 1, wind direction z
  sun: vec4f,   // direction to the sun, highlight strength
  sunC: vec4f,  // sunlight, night 0..1
  sky: vec4f,   // light from above, reflection strength
  gnd: vec4f,   // light from below, exposure
  flo: vec4f,   // studio floor, its height
  bak: vec4f,   // studio backdrop, 1 when the jelly block is on stage
  sig: vec4f,   // jelly absorption per unit, half size of the block
  tin: vec4f,   // jelly body colour, height of the block
  sbx: vec4f,   // soft box: centre and half size on the ceiling
  sbc: vec4f,   // soft box light, caustic strength
  res: vec4f,   // refraction picture size, canvas size
  prj: vec4f,   // depth to distance a / (b - z), texel of the shadow map, 1 while the jelly moves
  old: mat4x4f, // camera of the refraction picture, one frame older on phones
};
@group(0) @binding(0) var<uniform> F: Frame;

fn sq(x: f32) -> f32 { return x * x; }
fn p5(x: lo) -> lo { let y: lo = x * x; return y * y * x; }
fn hash2(p: vec2f) -> f32 { let q: vec3f = fract(vec3f(p.x, p.y, p.x) * .1031); let r: vec3f = q + dot(q, vec3f(q.y, q.z, q.x) + 33.33); return fract((r.x + r.y) * r.z); }
fn noi(p: vec2f) -> f32 { let i: vec2f = floor(p); let f: vec2f = fract(p); let u: vec2f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2f(1., 0.)), u.x), mix(hash2(i + vec2f(0., 1.)), hash2(i + vec2f(1., 1.)), u.x), u.y); }
// Exposure, a soft shoulder above 0.72, display gamma of 2
fn show(c: lo3) -> vec4f {
  let x: lo3 = max(c * F.gnd.w, vec3f(0.)); let k: lo = .72;
#if LITE
  let e: lo3 = max(x - k, vec3f(0.)) / (1. - k); let s: lo3 = k + (1. - k) * (1. - 1. / (1. + e + .5 * e * e));
#else
  let s: lo3 = k + (1. - k) * (1. - exp((k - x) / (1. - k)));
#endif
  return vec4f(sqrt(vec3f(select(x.x, s.x, x.x > k), select(x.y, s.y, x.y > k), select(x.z, s.z, x.z > k))), 1.);
}
// What a glossy toy sees around it: a pale dome, a big soft box overhead and a strip light
fn env(d: vec3f, r: lo) -> lo3 {
  let up: lo = d.y;
  var c: lo3 = mix(F.bak.rgb * .62, F.sky.rgb, smoothstep(-.05, .9, up)); c = mix(F.flo.rgb * .55, c, smoothstep(-.35, .05 + r * .3, up));
  let y: f32 = max(d.y, .03); let q: vec2f = abs(d.xz / y - F.sbx.xy) - F.sbx.zw; let w: f32 = .05 + r * 1.3;
  c = c + F.sbc.rgb * ((1. - smoothstep(-w, w, q.x)) * (1. - smoothstep(-w, w, q.y)) * smoothstep(.02, .2, up) * (1. - r * .55));
  let s: lo = abs(dot(d, normalize(vec3f(.78, .28, .56))) - .93); c = c + F.sbc.rgb * (.34 * (1. - smoothstep(.02, .07 + r * .3, s)));
  return c;
}
