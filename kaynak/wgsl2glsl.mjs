// Build step: turns the game's own WGSL into GLSL ES 3.00 for browsers without WebGPU.
// It understands the subset used in shader/*.wgsl: every let/var/const carries its type, no pointers, no swizzle writes.
const TYPES = { f32: 'float', i32: 'int', u32: 'uint', bool: 'bool', vec2f: 'vec2', vec3f: 'vec3', vec4f: 'vec4', vec2i: 'ivec2', vec3i: 'ivec3', vec4i: 'ivec4', vec2u: 'uvec2', mat2x2f: 'mat2', mat3x3f: 'mat3', mat4x4f: 'mat4' };
const LOW = { lo: 'float', lo2: 'vec2', lo3: 'vec3', lo4: 'vec4' };
const TEX = { 'texture_2d<f32>': ['t2', 'sampler2D'], 'texture_3d<f32>': ['t3', 'highp sampler3D'], texture_depth_2d: ['td', 'highp sampler2D'], sampler: ['s'], sampler_comparison: ['sc'] };

const split = s => { const out = []; let d = 0, q = ''; for (const c of s) { if ('(<['.includes(c)) d++; if (')>]'.includes(c)) d--; if (c === ',' && d === 0) { out.push(q); q = ''; } else q += c; } if (q.trim()) out.push(q); return out.map(x => x.trim()).filter(Boolean); };
function type(t, frag) {
  t = t.trim(); const a = /^array<\s*(\w+)\s*,\s*(\w+)\s*>$/.exec(t); if (a) return type(a[1], frag) + '[' + a[2] + ']';
  if (LOW[t]) return (frag ? 'mediump ' : '') + LOW[t]; return TYPES[t] || t;
}
// Replaces fn(a, b, ...) calls, arguments may be nested
function calls(src, name, fn) {
  const re = new RegExp('\\b' + name + '\\s*\\(', 'g'); let out = '', i = 0, m;
  while ((m = re.exec(src))) { let d = 1, j = re.lastIndex; while (d && j < src.length) { if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; } const args = split(calls(src.slice(re.lastIndex, j - 1), name, fn)); out += src.slice(i, m.index) + fn(args); i = re.lastIndex = j; }
  return out + src.slice(i);
}
const field = s => { const m = /^((?:@\w+(?:\([^)]*\))?\s*)*)(\w+)\s*:\s*([\s\S]+)$/.exec(s.trim()); if (!m) throw Error('field? ' + s); const loc = /@location\((\d+)\)/.exec(m[1]), bi = /@builtin\((\w+)\)/.exec(m[1]); return { name: m[2], type: m[3].trim(), loc: loc ? +loc[1] : -1, bi: bi && bi[1], flat: /interpolate\(flat\)/.test(m[1]) }; };

export function translate(wgsl, name) {
  let s = wgsl.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const structs = {}, binds = []; s = s.replace(/alias\s+\w+\s*=\s*[^;]+;/g, '');
  s = s.replace(/struct\s+(\w+)\s*\{([^}]*)\}\s*;?/g, (_, n, b) => { structs[n] = split(b).map(field); return ''; });
  s = s.replace(/@group\((\d+)\)\s*@binding\((\d+)\)\s*var(<uniform>)?\s+(\w+)\s*:\s*([^;]+);/g, (_, g, b, u, n, t) => { t = t.trim(); binds.push(u ? { b: +b, n, k: 'u', t } : { b: +b, n, k: TEX[t][0] + (n === 'tMat' ? 'u' : ''), t }); return ''; });
  // which sampler goes with which texture
  for (const m of s.matchAll(/textureSample\w*\(\s*(\w+)\s*,\s*(\w+)/g)) { const t = binds.find(q => q.n === m[1]); if (t.s && t.s !== m[2]) throw Error(name + ': two samplers on ' + m[1]); t.s = m[2]; }
  const cmp = new Set(binds.filter(q => q.s && binds.find(z => z.n === q.s).k === 'sc').map(q => q.n)), depth = new Set(binds.filter(q => q.k === 'td').map(q => q.n));
  // entry points and functions
  const fns = []; s = s.replace(/((?:@\w+(?:\([^)]*\))?\s*)*)fn\s+(\w+)\s*\(/g, (m, at, n) => `\u0001${at.trim()}\u0002${n}\u0003`);
  const parts = s.split('\u0001'), head = parts.shift();
  for (const q of parts) { const [at, rest] = q.split('\u0002'), [n, body] = rest.split('\u0003'); let d = 1, j = 0; while (d) { if (body[j] === '(') d++; if (body[j] === ')') d--; j++; } const params = split(body.slice(0, j - 1)).map(field), br = body.indexOf('{', j), ret = body.slice(j, br).replace('->', '').trim(); let e = br + 1; d = 1; while (d) { if (body[e] === '{') d++; if (body[e] === '}') d--; e++; } fns.push({ at, n, params, ret, code: body.slice(br, e), tail: body.slice(e) }); }
  const vs = fns.filter(f => /@vertex/.test(f.at)), fs = fns.filter(f => /@fragment/.test(f.at)), plain = fns.filter(f => !f.at);
  const conv = (c, frag) => {
    c = c.replace(/\b(let|var|const)\s+(\w+)\s*:\s*((?:array<[^>]+>)|\w+)\s*(=|;)/g, (_, k, n, t, e) => (k === 'const' ? 'const ' : '') + type(t, frag) + ' ' + n + ' ' + e);
    const bad = /\b(let|var|const)\s+\w+\s*=[^;]*/.exec(c); if (bad) throw Error(name + ': type missing: ' + bad[0]);
    c = c.replace(/\barray<\s*(\w+)\s*,\s*(\w+)\s*>/g, (_, t, n) => type(t) + '[' + n + ']');
    c = calls(c, 'textureSampleCompareLevel', a => `texture(${a[0]}, vec3(${a[2]}, ${a[3]}))`); c = calls(c, 'textureSampleLevel', a => `textureLod(${a[0]}, ${a[2]}, ${a[3]})` + (depth.has(a[0]) ? '.r' : '')); c = calls(c, 'textureSample', a => `texture(${a[0]}, ${a[2]})`); c = calls(c, 'textureLoad', a => `texelFetch(${a.join(', ')})` + (depth.has(a[0]) ? '.r' : ''));
    for (const t in LOW) c = c.replace(new RegExp('\\b' + t + '\\(', 'g'), LOW[t] + '('); for (const t in TYPES) c = c.replace(new RegExp('\\b' + t + '\\(', 'g'), TYPES[t] + '(');
    return c.replace(/\batan2\(/g, 'atan(').replace(/\bdpdx\(/g, 'dFdx(').replace(/\bdpdy\(/g, 'dFdy(').replace(/\binverseSqrt\(/g, 'inversesqrt(');
  };
  const used = (code, all) => { const got = new Set(); let more = [code]; while (more.length) { const q = more.pop(); for (const f of all) if (!got.has(f) && new RegExp('\\b' + f.n + '\\s*\\(').test(q)) { got.add(f); more.push(f.code); } } return all.filter(f => got.has(f)); };
  const pre = frag => `#version 300 es\n//DEFS\nprecision highp float; precision highp int;\n#define saturate(x) clamp(x, 0., 1.)\nfloat select(float a, float b, bool c) { return c ? b : a; }\nvec2 select(vec2 a, vec2 b, bool c) { return c ? b : a; }\nvec3 select(vec3 a, vec3 b, bool c) { return c ? b : a; }\nvec4 select(vec4 a, vec4 b, bool c) { return c ? b : a; }\n`;
  const glob = (code, frag) => { let o = ''; for (const b of binds) { if (!new RegExp('\\b' + b.n + '\\b').test(code)) continue; if (b.k === 'u') o += `layout(std140) uniform U_${b.n} {\n${structs[b.t].map(f => { const a = /^array<\s*(\w+)\s*,\s*(\w+)\s*>$/.exec(f.type); return a ? `  ${type(a[1])} ${f.name}[${a[2]}];` : `  ${type(f.type)} ${f.name};`; }).join('\n')}\n} ${b.n};\n`; else if (b.k[0] === 't') o += `uniform ${cmp.has(b.n) ? 'highp sampler2DShadow' : b.k === 't2u' ? 'highp sampler2D' : TEX[b.t][1]} ${b.n};\n`; } return o + conv(head, frag).trim() + '\n'; };
  const io = n => structs[n], str = (n, frag) => `struct ${n} {\n${io(n).map(f => `  ${type(f.type, frag)} ${f.name};`).join('\n')}\n};\n`;
  const body = (fl, frag) => fl.map(f => `${f.ret ? type(f.ret.replace(/@location\(\d+\)/, ''), frag) : 'void'} ${f.n}(${f.params.map(p => type(p.type, frag) + ' ' + p.name).join(', ')}) ${conv(f.code, frag)}\n`).join('');
  const extra = (code, frag) => Object.keys(structs).filter(n => !binds.some(b => b.t === n) && structs[n].every(q => q.loc < 0 && !q.bi) && new RegExp('\\b' + n + '\\b').test(code)).map(n => str(n, frag)).join('');
  const out = { binds, v: {}, f: {} };
  for (const f of vs) { const fl = [...used(f.code, plain), f], vo = f.ret; let a = '', args = []; for (const p of f.params) { if (p.bi === 'vertex_index') args.push('uint(gl_VertexID)'); else if (p.bi === 'instance_index') args.push('uint(gl_InstanceID)'); else { a += `layout(location = ${p.loc}) in ${type(p.type)} a_${p.name};\n`; args.push('a_' + p.name); } } const code = fl.map(q => q.code).join('\n') + head;
    out.v[f.n] = pre(0) + a + io(vo).filter(q => q.loc >= 0).map(q => `${q.flat ? 'flat ' : ''}out ${type(q.type, true)} v_${q.name};\n`).join('') + str(vo) + extra(code + fl.map(q => q.ret).join(' ')) + glob(code) + body(fl) + `void main() {\n  ${vo} o = ${f.n}(${args.join(', ')});\n  gl_Position = o.${io(vo).find(q => q.bi === 'position').name};\n  gl_Position.z = gl_Position.z * 2. - gl_Position.w;\n#ifdef FLIP\n  gl_Position.y = -gl_Position.y;\n#endif\n${io(vo).filter(q => q.loc >= 0).map(q => `  v_${q.name} = o.${q.name};\n`).join('')}}\n`; }
  for (const f of fs) { const fl = [...used(f.code, plain), f], vi = f.params[0].type, code = fl.map(q => q.code).join('\n') + head; out.f[f.n] = pre(1) + io(vi).filter(q => q.loc >= 0).map(q => `${q.flat ? 'flat ' : ''}in ${type(q.type, true)} v_${q.name};\n`).join('') + 'out vec4 outC;\nuniform float uH;\n' + str(vi, true) + extra(code + fl.map(q => q.ret).join(' '), true) + glob(code, true) + body(fl, true) + `void main() {\n  ${vi} i;\n${io(vi).map(q => (q.bi ? `  i.${q.name} = gl_FragCoord;\n#ifndef FLIP\n  i.${q.name}.y = uH - i.${q.name}.y;\n#endif\n` : `  i.${q.name} = v_${q.name};\n`)).join('')}  outC = ${f.n}(i);\n}\n`; }
  return out;
}
