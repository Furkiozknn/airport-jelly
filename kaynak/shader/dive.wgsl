// Where a point under calm water appears to be, seen from the camera: Snell's law solved for the surface point
fn dive(p: vec3f) -> vec3f {
  if (p.y > -.004) { return p; }
  let E: vec3f = F.cam.xyz; let w: vec2f = p.xz - E.xz; let D: f32 = max(length(w), .001); let d: f32 = -p.y; var s: f32 = D * E.y / (E.y + d);
  for (var i: i32 = 0; i < 3; i++) { let a: f32 = s / sqrt(s * s + E.y * E.y) / 1.3; s = D - d * a / sqrt(1. - a * a); }
  let S: vec3f = vec3f(E.x + w.x / D * s, 0., E.z + w.y / D * s); let e: f32 = F.sig.w - max(abs(S.x), abs(S.z)); return mix(p, S + normalize(S - E) * length(p - S), smoothstep(-2.6, 3.4, e));
}
