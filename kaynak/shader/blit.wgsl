@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) k: u32) -> VO { let p: vec2f = vec2f(f32((k << 1u) & 2u), f32(k & 2u)); var o: VO; o.pos = vec4f(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); o.uv = p; return o; }
@fragment fn fs(i: VO) -> @location(0) vec4f { return textureSample(tex, smp, i.uv); }
