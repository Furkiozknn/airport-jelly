//@use common dive
struct VO {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) col: lo4,
  @location(2) @interpolate(flat) k: vec2f,
};
@vertex fn vs(@location(0) p: vec3f, @location(1) uv: vec2f, @location(2) col: vec4f, @location(3) k: vec2f) -> VO { var o: VO; o.pos = F.vp * vec4f(p, 1.); o.uv = uv; o.col = col; o.k = k; return o; }
@vertex fn vsU(@location(0) p: vec3f, @location(1) uv: vec2f, @location(2) col: vec4f, @location(3) k: vec2f) -> VO { var o: VO; o.pos = F.vp * vec4f(dive(p), 1.); o.uv = uv; o.col = col; o.k = k; return o; }
// Light, smoke, bubbles and ink. Colours are display colours, already multiplied by their strength; alpha 0 adds, alpha 1 covers
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let k: f32 = i.k.x; let v: f32 = i.k.y; let u: vec2f = i.uv; let r: f32 = length(u); let w: f32 = fwidth(r) * 1.2 + .0001; let disc: f32 = 1. - smoothstep(1. - w, 1., r); var a: f32 = 1.; var c: vec3f = i.col.rgb;
  if (k < .5) { a = sq(saturate(1. - r)); }                                                     // 0 soft light
  else if (k < 1.5) { a = smoothstep(v - w, v, r) * disc; }                                     // 1 ring, v: inner radius
  else if (k < 2.5) { let d: f32 = fract(u.x * 1.7 - F.cam.w * 1.4); a = (1. - smoothstep(.6, 1., abs(u.y))) * mix(v, 1., smoothstep(0., .14, d) * (1. - smoothstep(.5, .64, d))); c = c + (i.col.a - c) * .5 * (1. - smoothstep(0., .4, abs(u.y + .3))); }   // 2 jelly ribbon, v: how solid between the dashes
  else if (k < 3.5) { a = disc; }                                                               // 3 dot
  else if (k < 4.5) { let n: f32 = noi(u * 2.2 + v * 17.) * .7 + noi(u * 5. - v * 9.) * .3; a = saturate((1. - r) * 1.6 + (n - .5) * 1.1) * (1. - smoothstep(.7, 1., r)); }   // 4 puff, v: seed
  else if (k < 5.5) { let q: vec2f = abs(u); a = sq(saturate(1. - r)) * .6 + sq(saturate(1. - q.x * 9. - q.y)) + sq(saturate(1. - q.y * 9. - q.x)); }   // 5 star
  else if (k < 6.5) { a = disc * .12 + smoothstep(.62, .95, r) * disc * .5 + (1. - smoothstep(.1, .26, length(u - vec2f(-.34, .38)))) * .85; }   // 6 bubble
  else if (k < 7.5) { let y: f32 = u.y * .5 + .5; let d: f32 = fract(y * 3. - F.cam.w * 1.1 + abs(u.x) * .55); a = smoothstep(0., .12, d) * (1. - smoothstep(.42, .55, d)) * (1. - smoothstep(.7, 1., abs(u.x))) * smoothstep(0., .25, y) * (1. - smoothstep(.75, 1., y)); }   // 7 chevrons
  else if (k < 8.5) { let g: f32 = atan2(u.x, u.y) / 6.2831853; a = smoothstep(.72 - w, .72, r) * disc * step(select(g + 1., g, g >= 0.), v); }   // 8 dial, v: how full
  else if (k < 9.5) { a = sq(saturate(1. - abs(u.x))) * sq(saturate(1. - u.y)) * saturate(u.y * 8.); }   // 9 beam
  return vec4f(c * a, i.col.a * a);
}
