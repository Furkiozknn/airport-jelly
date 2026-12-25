//@use common light
@group(0) @binding(3) var tJig: texture_3d<f32>;
@group(0) @binding(4) var tRc: texture_2d<f32>;
@group(0) @binding(5) var tRd: texture_depth_2d;
@group(0) @binding(6) var sLin: sampler;
@group(0) @binding(7) var sJig: sampler;
@group(0) @binding(8) var tGlo: texture_2d<f32>;
@group(0) @binding(9) var tCau: texture_2d<f32>;
@group(0) @binding(10) var sRep: sampler;
fn nt(p: vec2f) -> f32 { return textureSampleLevel(tCau, sRep, p / 32., 0.).g; }
struct VO {
  @builtin(position) pos: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) bp: vec4f,
  @location(3) rp: vec4f,
};
// slow swells; phones work them out per corner instead of per dot
fn swell(q: vec2f) -> vec2f { let t: f32 = F.cam.w; let a: f32 = q.x * F.rgt.w + q.y * F.upv.w; return vec2f(cos(a * 2.3 + q.y * 1.1 - t * 1.7 + sin(q.x * .7)), cos(a * 4.1 - q.x * 1.9 - t * 2.4 + sin(q.y * 1.3 + 2.))); }
fn jig(p: vec3f) -> vec3f { if (F.prj.w < .5) { return vec3f(0.); } let u: vec3f = clamp(vec3f(p.x / F.sig.w * .5 + .5, 1. + p.y / F.tin.w, p.z / F.sig.w * .5 + .5), vec3f(0.), vec3f(1.)); return textureSampleLevel(tJig, sJig, (u * vec3f(16., 6., 16.) + .5) / vec3f(17., 7., 17.), 0.).xyz; }
// n.w is 1 on the water, 0 on the sides; d: wave height and slopes
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) d: vec3f) -> VO {
  let a: vec3f = jig(p); var t: vec3f = vec3f(1., 0., 0.); if (abs(n.y) < .9) { t = normalize(vec3f(n.z, 0., -n.x)); } let b: vec3f = normalize(cross(t, n.xyz)); let e: f32 = .9;
  let u: vec3f = t * (2. * e) + jig(p + t * e) - jig(p - t * e); let v: vec3f = b * (2. * e) + jig(p + b * e) - jig(p - b * e); var m: vec3f = normalize(cross(u, v)); if (dot(m, n.xyz) < 0.) { m = -m; }
  var o: VO; o.wp = p + a + vec3f(0., d.x, 0.); o.n = normalize(m + vec3f(-d.y, 0., -d.z)); o.bp = vec4f(p, n.w); o.pos = F.vp * vec4f(o.wp, 1.); let w: vec4f = F.old * vec4f(o.wp, 1.); o.rp = vec4f(swell(p.xz), (w.x / w.w - o.pos.x / o.pos.w) * .5, (o.pos.y / o.pos.w - w.y / w.w) * .5); return o;
}
fn far(uv: vec2f) -> f32 { let q: vec2f = clamp(uv, vec2f(.001), vec2f(.999)) * F.res.xy; return F.prj.x / (F.prj.y - textureLoad(tRd, vec2i(q), 0)); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let top: lo = i.bp.w; let I: vec3f = normalize(i.wp - F.cam.xyz); let N0: vec3f = normalize(i.n); let t: f32 = F.cam.w; let q: vec2f = i.bp.xz;
  // small ripples pushed by the wind
  let wd: vec2f = vec2f(F.rgt.w, F.upv.w); let k: f32 = (.014 + .05 * F.fwd.w) * top;
#if LITE
  let s1: f32 = i.rp.x; let s2: f32 = i.rp.y; let rip: vec3f = vec3f(wd.x * s1 + .8 * s2, 0., wd.y * s1 - .6 * s2) * k; let N: vec3f = normalize(N0 + rip);
#else
  let sw: vec2f = swell(q); let s1: f32 = sw.x; let s2: f32 = sw.y; let s3: f32 = cos(q.x * 6.7 + q.y * 5.1 - t * 3.1);
  let rip: vec3f = vec3f(wd.x * s1 + .8 * s2 + .4 * s3, 0., wd.y * s1 - .6 * s2 + .5 * s3) * k;
  let N: vec3f = normalize(N0 + rip + vec3f(sin(i.bp.y * 2.1 + q.x + q.y), 0., sin(i.bp.y * 1.7 - q.x)) * (.012 * (1. - top)));
#endif
  let nv: lo = saturate(-dot(N, I)); let fr: lo = .03 + .9 * p5(1. - nv);
  // the picture behind is already bent for calm water, waves only push it around a little
  let z0: f32 = dot(i.wp - F.cam.xyz, F.fwd.xyz); let iz: f32 = max(dot(I, F.fwd.xyz), .15); let uv0: vec2f = i.pos.xy / F.res.zw + i.rp.zw; let L0: f32 = clamp((far(uv0) - z0) / iz, 0., 14.);
  let dn: vec3f = mix(vec3f(N.x * abs(N.z), N.y, N.z * abs(N.x)) * .3, vec3f(N.x, 0., N.z), top); let push: vec2f = vec2f(dot(dn, F.rgt.xyz) / dot(F.rgt.xyz, F.rgt.xyz), -dot(dn, F.upv.xyz) / dot(F.upv.xyz, F.upv.xyz)) * (.5 * .27 * min(L0, 3.2) / z0) * (-1.);
  let uv: vec2f = clamp(uv0 + push * smoothstep(0., .5, L0), vec2f(.001), vec2f(.999)); let r: vec3f = refract(I, N, .76); let hs: f32 = F.sig.w; let iv: vec3f = 1. / (abs(I) + .0001); let ex: vec3f = (vec3f(hs, 0., hs) - i.bp.xyz * sign(I)) * iv;
  let exi: f32 = max(min(min(select(ex.x, 99., abs(I.x) < .001), select(ex.z, 99., abs(I.z) < .001)), select(99., (F.tin.w + i.bp.y) * iv.y, I.y < -.001)), 0.); var L: f32 = min(L0, exi);
#if LITE
#else
  L = clamp((far(uv) - z0) / iz, 0., exi);
#endif
  let bc: lo3 = textureSampleLevel(tRc, sLin, uv, 0.).rgb; let back: lo3 = bc * bc / F.gnd.w; let night: lo = F.sunC.w;
  let deep: lo = saturate(-(i.bp.y + r.y * L * .5) / F.tin.w); let ab: lo3 = exp(-F.sig.rgb * L * mix(.34, .62, top));
  let sh: lo = mix(sunSoft(i.wp, 2.6), 1., (1. - top) * .75); let thick: lo = 1. - exp(-L * .2);
  // the body of the jelly glows where light travels through it
  let lit: lo = mix(.4, 1., sh) * (1. - night * .8); let th: lo = saturate(dot(r, -F.sun.xyz) * .5 + .5); let body: lo3 = F.tin.rgb * (thick * (.34 + .5 * (1. - deep) + .4 * th * th * th) * lit);
  var c: lo3 = back * ab * mix(.72, 1., mix(1., sh, top * .8)) + body * (F.sunC.rgb * .32 + F.sky.rgb * .45);
  // foam where the water is only a finger deep
  if (top > .5) { let sa: f32 = textureSampleLevel(tGlo, sLin, q / 22. + .5, 0.).a * 2. - .1; if (sa < 1.1) { let sd: f32 = sa + nt(q * 3.1 + t * .12) * .1 - .05; let surf: f32 = fract(-sd * 1.5 - t * .16 + nt(q * .8) * .8); let foam: f32 = (1. - smoothstep(.02, .17 + .05 * sin(t * .8 + q.x * .9 + q.y * .7), sd)) * .9 + smoothstep(.72, .97, surf) * (1. - smoothstep(.97, 1., surf)) * smoothstep(1.05, .2, sd) * step(.05, sd) * .5; c = mix(c, (F.sunC.rgb * sh * .75 + F.sky.rgb), foam * .62); } }
#if LITE
  let v2: vec4f = textureSampleLevel(tCau, sRep, (q * 2.6 + wd * t * .9) / 32., 0.); let s4: f32 = v2.g - v2.b; let spk: f32 = smoothstep(.42, .8, v2.b); let nl: i32 = 2;
#else
  let s4: f32 = nt(q * 2.6 + wd * t * .9) - nt(q * 2.6 + vec2f(3.1, 1.7) - wd.yx * t * .7); let spk: f32 = smoothstep(.42, .8, nt(q * 2.7 - wd * t * .3 + 11.)); let nl: i32 = 4;
#endif
  let NR: vec3f = normalize(N + (rip * 1.6 + vec3f(s4, 0., s4 * .7) * k * 2.4) * top);
  let R: vec3f = reflect(I, NR); c = mix(c, env(R, .05), saturate((fr * (1. - .3 * top) + .03 * top) * F.sky.w));
  let gl: f32 = log2(clamp(dot(R, vec3f(-.2, .66, -.724)), .001, 1.)); let h: f32 = log2(clamp(dot(R, F.sun.xyz), .001, 1.));
  c = c + F.sunC.rgb * (((exp2(gl * 700.) * 1.1 * spk + exp2(gl * 40.) * .045) * top * (1. - night * .3) + (exp2(h * 900.) * 5. * mix(1., spk, top) + exp2(h * 60.) * .1) * F.sun.w) * sh);
  // rounded edges catch the light, the sides carry a milky sheen
  let ed: lo = p5(1. - nv) * (1. - top); let ny: lo = N0.y; let rim: lo = smoothstep(.12, .6, ny) * (1. - smoothstep(.72, .985, ny)); let side: lo = (1. - top) * (1. - rim); c = c + F.tin.rgb * ed * .5 * lit; c = mix(c, F.tin.rgb * .55 * (F.sky.rgb + F.sunC.rgb * .35) + F.sky.rgb * .3, side * (.1 + .14 * smoothstep(-2.6, 0., i.bp.y))); c = c + (F.sbc.rgb * .5 + F.sunC.rgb * .3 * saturate(dot(N0, F.sun.xyz) + .4)) * rim * .42;
  // lamps mirrored in the night water
  if (night > .02 && top > .5) { let m: vec3f = reflect(I, normalize(N + vec3f(0., 1.2, 0.))); var g: vec3f = vec3f(0.); for (var j: i32 = 0; j < nl; j++) { let h2: f32 = f32(j * 4 / nl); let w: vec2f = q + m.xz / max(m.y, .2) * (.25 + .5 * h2) + vec2f(s2, s1) * .1 * (h2 + 1.); g = g + textureSampleLevel(tGlo, sLin, w / 22. + .5, 1.).rgb * (4. / f32(nl)); } c = c + g * night * (.05 + fr * .8); }
  return show(c);
}
