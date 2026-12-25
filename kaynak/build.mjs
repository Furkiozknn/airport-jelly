// Tek dosyalık index.html üretir.
// Kullanım: node build.mjs <node_modules klasörü> [--dev] [--out <dosya>]
//   Gereken: esbuild. Oyunun içinde hiçbir kütüphane yoktur.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { translate } from './wgsl2glsl.mjs';
const here = dirname(fileURLToPath(import.meta.url)), nm = resolve(process.argv[2] || join(here, 'node_modules')), dev = process.argv.includes('--dev'), oi = process.argv.indexOf('--out'), hedef = oi > 0 ? resolve(process.argv[oi + 1]) : join(here, '..', 'index.html');
const esbuild = createRequire(pathToFileURL(join(nm, 'x.js')))('esbuild'), r = f => readFileSync(join(here, f), 'utf8'), b64 = f => readFileSync(join(here, 'yazi', f)).toString('base64');
const ortak = { bundle: true, format: 'iife', minify: !dev, write: false, target: 'es2021', legalComments: 'none', logLevel: 'warning', charset: 'utf8' };
// Gölgelendiriciler WGSL ile yazılır; WebGPU olmayan tarayıcılar için burada GLSL'e çevrilir
export function golge() {
  const SH = {}, ince = s => s.replace(/\/\/(?!DEFS)[^\n]*/g, '').split('\n').map(l => l.trim()).filter(Boolean).join('\n');
  for (const n of ['solid', 'ground', 'shell', 'studio', 'fx', 'blit']) { const src = r(`shader/${n}.wgsl`), use = (/^\/\/@use (.+)$/m.exec(src)?.[1] || '').split(' ').filter(Boolean), tam = use.map(u => r(`shader/${u}.wgsl`)).join('\n') + '\n' + src, t = translate(tam, n); for (const k of ['v', 'f']) for (const e in t[k]) t[k][e] = ince(t[k][e]); SH[n] = { w: ince(tam), ...t }; }
  return SH;
}
// Ses üretimi ayrı bir işçide çalışır; kodu metin olarak ana dosyanın içine girer
export const sanal = { name: 'sanal', setup(b) { b.onResolve({ filter: /^virtual:/ }, a => ({ path: a.path, namespace: 's' })); b.onLoad({ filter: /.*/, namespace: 's' }, async a => ({ loader: 'js', contents: 'export default ' + JSON.stringify(a.path === 'virtual:synth' ? (await esbuild.build({ ...ortak, entryPoints: [join(here, 'synth-worker.js')] })).outputFiles[0].text : golge()) })); } };
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = await esbuild.build({ ...ortak, entryPoints: [join(here, 'main.js')], plugins: [sanal] });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), css = (await esbuild.transform(r('style.css'), { loader: 'css', minify: !dev })).code;
  const EXT = 'unicode-range:U+11E-11F,U+130,U+15E-15F', fonts = [['Head', 'head', 600, 'italic'], ['Body', 'body-600', 600, 'normal'], ['Body', 'body-700', 700, 'normal']].flatMap(([n, f, w, s]) => ['', '-ext'].map(e => `@font-face{font-family:${n};font-weight:${w};font-style:${s};font-display:block;src:url(data:font/woff2;base64,${b64(f + e + '.woff2')}) format('woff2')${e ? ';' + EXT : ''}}`)).join('\n');
  const lic = `Airport Jelly\nMaterial Studies, a living miniature by Furkiozkan.\nCode, shaders, models, paint, music and sounds were made for this game; everything is computed on this device.\n\n=== Fraunces (SIL OFL 1.1) ===\n${r('yazi/OFL-fraunces.txt')}\n=== Instrument Sans (SIL OFL 1.1) ===\n${r('yazi/OFL-instrument-sans.txt')}`.replace(/--+/g, m => '='.repeat(m.length));
  const html = `<!doctype html>
<html lang="en" translate="no"><head><meta charset="utf-8"><meta name="google" content="notranslate"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>Airport Jelly</title><meta name="description" content="A tiny airport inside a block of jelly. Draw the way home for every plane."><meta property="og:type" content="website"><meta property="og:title" content="Airport Jelly"><meta property="og:description" content="A tiny airport inside a block of jelly. Draw the way home for every plane."><meta property="og:url" content="https://furkiozknn.github.io/airport-jelly/"><meta property="og:image" content="https://furkiozknn.github.io/airport-jelly/yayin/gamejolt-kapak.jpg"><meta property="og:image:width" content="1920"><meta property="og:image:height" content="1080"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#f3ecdd"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%2319b9c4'/%3E%3Cpath d='M4 6q12-4 24 0v4H4z' fill='%23fff' opacity='.35'/%3E%3Cpath d='M27 14c0-1.600-1.300-2.500-3-2.500h-5L12.500 5h-2.800l3 6.500H8.500L6.300 9H4.400l1.200 5-1.200 5h1.900l2.200-2.500h4.200l-3 6.500h2.800L19 16.500h5c1.700 0 3-.900 3-2.500z' fill='%23fff'/%3E%3C/svg%3E">
<!--
${lic}
-->
<style>${fonts}
${css}</style></head>
<body><div id="stage"></div><div id="ui"></div><div id="boot"><small>MATERIAL STUDIES</small><b>Airport Jelly</b><i><u></u></i><p></p></div><noscript>Airport Jelly needs JavaScript.</noscript><script>${js}</script></body></html>
`;
  writeFileSync(hedef, html);
  console.log(hedef, (html.length / 1024).toFixed(0) + ' KB', /https?:\/\/(?!www\.w3\.org|scripts\.sil\.org|openfontlicense|github\.com)[^"'\s)]+/.exec(html.replace(/<!--[\s\S]*?-->/, ''))?.[0] || 'dış adres yok');
}
