//@use common light dive
@group(0) @binding(3) var tMat: texture_2d<f32>;
@group(0) @binding(4) var tJig: texture_3d<f32>;
@group(0) @binding(5) var tAtl: texture_2d<f32>;
@group(0) @binding(6) var sLin: sampler;
@group(0) @binding(7) var sJig: sampler;
struct VO {
  @builtin(position) pos: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) uv: vec2f,
  @location(3) col: lo4,
  @location(4) mat: lo4,
};
fn jig(p: vec3f) -> vec3f { if (F.prj.w < .5) { return vec3f(0.); } let u: vec3f = clamp(vec3f(p.x / F.sig.w * .5 + .5, 1. + p.y / F.tin.w, p.z / F.sig.w * .5 + .5), vec3f(0.), vec3f(1.)); return textureSampleLevel(tJig, sJig, (u * vec3f(16., 6., 16.) + .5) / vec3f(17., 7., 17.), 0.).xyz; }
struct PN { p: vec3f, n: vec3f };
// mat: roughness, coat, kind (1 painted, 2 leaf, 3 lamp, 4 glass), part number. ins: first matrix, follows the jelly, glow, sink
fn place(p: vec3f, n: vec3f, uv: vec2f, mat: vec4f, ins: vec4f) -> PN {
  var o: PN; if (ins.x + mat.w < .002) { o.p = p; o.n = n; } else { // most of the island never moves
  let k: i32 = (i32(ins.x) + i32(mat.w * 255. + .5)) * 3; let y: i32 = k / 192; let x: i32 = k - y * 192;
  let a: vec4f = textureLoad(tMat, vec2i(x, y), 0); let b: vec4f = textureLoad(tMat, vec2i(x + 1, y), 0); let c: vec4f = textureLoad(tMat, vec2i(x + 2, y), 0);
  let q: vec4f = vec4f(p, 1.); o.p = vec3f(dot(a, q), dot(b, q), dot(c, q)); o.n = vec3f(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)); }
  if (mat.z * 255. > 1.5 && mat.z * 255. < 2.5) { let s: f32 = uv.x * uv.x; let t: f32 = F.cam.w; let g: f32 = sin(t * 1.9 + o.p.x * 1.3 + o.p.z) * .5 + sin(t * 3.7 + o.p.z * 2.1 + uv.y * 9.) * .25 + F.fwd.w * .7; o.p = o.p + vec3f(F.rgt.w, -abs(g) * .25, F.upv.w) * (s * g * (.03 + F.fwd.w * .13)); }
  o.p = o.p + jig(o.p) * ins.y; return o;
}
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) mat: vec4f, @location(5) ins: vec4f) -> VO {
  let q: PN = place(p, n.xyz, uv, mat, ins); var o: VO; o.wp = q.p; o.n = q.n; o.pos = F.vp * vec4f(q.p, 1.); o.uv = uv; o.col = col; o.mat = vec4f(mat.x, mat.y, mat.z * 255., ins.z); return o;
}
@vertex fn vsU(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) mat: vec4f, @location(5) ins: vec4f) -> VO {
  let q: PN = place(p, n.xyz, uv, mat, ins); var o: VO; o.wp = q.p; o.n = q.n; o.pos = F.vp * vec4f(dive(q.p), 1.); o.uv = uv; o.col = col; o.mat = vec4f(mat.x, mat.y, mat.z * 255., ins.z); return o;
}
@vertex fn vsS(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(4) mat: vec4f, @location(5) ins: vec4f) -> VO {
  let q: PN = place(p, n.xyz, uv, mat, ins); var o: VO; o.wp = q.p; o.n = q.n; o.pos = F.svp * vec4f(q.p, 1.); o.uv = uv; o.col = vec4f(1.); o.mat = vec4f(0.); return o;
}
fn toy(i: VO) -> vec3f {
  let V: vec3f = normalize(F.cam.xyz - i.wp); var N: vec3f = normalize(i.n); if (dot(N, V) < -.02) { N = -N; }
  let kind: lo = i.mat.z; let paint: bool = kind > .5 && kind < 1.5; var uv: vec2f = i.uv; if (!paint) { uv = vec2f(.0015, .9985); }
  let t: lo4 = textureSample(tAtl, sLin, uv); var a: lo3 = i.col.rgb * t.rgb; a = a * a;
  var gl: lo = select(0., saturate((1. - t.a) * 2.1), paint); if (kind > 3.5) { gl = 1.; }
  let sh: lo = sunAt(i.wp, N, 1.6); let nl: lo = saturate(dot(N, F.sun.xyz)); let nv: lo = saturate(dot(N, V));
  let ao: lo = mix(1., mix(.5, 1., smoothstep(0., .42, i.wp.y - .3)), saturate(1. - N.y) * step(.25, i.wp.y) * F.bak.w);
  let hemi: lo3 = mix(F.gnd.rgb, F.sky.rgb, N.y * .5 + .5);
  let night: lo = F.sunC.w; let ro: lo = mix(i.mat.x, .06, gl); let coat: lo = max(i.mat.y, gl);
  var c: vec3f = a * (F.sunC.rgb * (nl * sh) + hemi * ao) * (1. - gl * .45);
  let R: vec3f = reflect(-V, N); let f: lo = mix(.035, .1, gl) + (.9 - ro * .6) * p5(1. - nv); c = c + env(R, ro) * (f * coat * F.sky.w * (.35 + .65 * ao));
  let h: lo = saturate(dot(R, F.sun.xyz)); let g: lo = 1. - ro; let pw: f32 = 6. + 420. * g * g * g; c = c + F.sunC.rgb * (pow(h, pw) * sh * (.05 + .9 * g * g) * coat * F.sun.w);
  let win: lo = select(0., gl, paint); let em: lo = i.col.a * (night + .16);
  c = c + a * (em * 3.2 + win * night * 2.6); if (kind > 2.5 && kind < 3.5) { c = a * (1.2 + night * 1.6); }
  return c + vec3f(1., .93, .7) * (i.mat.w * (.1 + .9 * p5(1. - nv) * 2.));
}
@fragment fn fs(i: VO) -> @location(0) vec4f { return show(toy(i)); }
// The same toys seen inside the jelly
@fragment fn fsU(i: VO) -> @location(0) vec4f { let d: f32 = max(-i.wp.y, 0.); return vec4f(show(toy(i) * exp(-F.sig.rgb * d * .55)).rgb, 1.); }
