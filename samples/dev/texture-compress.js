// The GPU block encoder (src/render/TextureCompress.js) on known 256 px images, every kind, each family this browser
// exposes (?family=bc|etc to pick one): window.__tc = { ready, exposed, results }, one result per (image, kind,
// family) with the GPU-decoded PSNR, the mip levels' byte lengths and, base64, the source pixels and level 0's blocks
// (test/browser/texture-compress.mjs decodes them in its reference decoders and compares). window.__tc.synth: two
// layers drawn by the material synthesiser (render/MaterialSynth.js), a brick and a tintable concrete, per layer where
// it was made ('gpu'), the albedo's mean and spread and the normal map's spread.
import * as THREE from 'three';
import { compressTexture, compressFormats, makeTextureArray, TextureSets } from '@vibe/engine/render';

const S = 256;
const renderer = new THREE.WebGLRenderer();
renderer.setSize(64, 64);
const hash = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
function noise(x, y, f, s) { // value noise, tiling at S
  const X = x * f / S, Y = y * f / S, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, w = (t) => t * t * (3 - 2 * t);
  const g = (i, j) => hash(((i % f) + f) % f, ((j % f) + f) % f, s);
  const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * w(fx), b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * w(fx);
  return a + (b - a) * w(fy);
}
const fbm = (x, y, s) => (noise(x, y, 4, s) * 0.5 + noise(x, y, 16, s + 1) * 0.3 + noise(x, y, 64, s + 2) * 0.2);
function image(fn) { const d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d.set(fn(x, y), (y * S + x) * 4); return d; }
function canvasImage(draw) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }); draw(g);
  return new Uint8Array(g.getImageData(0, 0, S, S).data.buffer);
}
const IMAGES = {
  gradient: () => image((x, y) => [x, y, (x + y) >> 1, 255]),
  noise: () => image((x, y) => [40 + 180 * fbm(x, y, 1), 60 + 150 * fbm(x, y, 7), 30 + 120 * fbm(x, y, 13), 255]),
  text: () => canvasImage((g) => {
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, S, S / 2); g.fillStyle = '#f2f2ec'; g.fillRect(0, S / 2, S, S / 2);
    g.font = 'bold 34px Helvetica, Arial'; g.fillStyle = '#ffffff'; g.fillText('PETAL & STEM', 8, 48); g.font = '15px Helvetica'; g.fillText('Flowers delivered · 404-555-0172', 8, 84);
    g.fillStyle = '#103a6b'; g.font = 'bold 26px Helvetica'; g.fillText('STOP 25 MPH', 10, 170); g.font = '11px Helvetica'; g.fillText('Peachtree St NE · Edgewood Ave', 10, 200);
    g.strokeStyle = '#000'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(140 + i * 18, 210); g.lineTo(150 + i * 18, 250); g.stroke(); }
  }),
  alpha: () => image((x, y) => { const d = Math.hypot(x % 64 - 32, y % 64 - 32); return [60 + 140 * fbm(x, y, 3), 90 + 120 * fbm(x, y, 5), 40 + 60 * fbm(x, y, 9), x < 128 ? (d < 22 ? 255 : 0) : Math.min(255, y)]; }),
  normal: () => image((x, y) => {
    const h = (u, v) => fbm(u, v, 21) * 9, dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1), l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255];
  }),
  photo: async () => {
    const bmp = await createImageBitmap(await (await fetch(`${import.meta.env.BASE_URL}nyc/textures/brick_wall_006/diff.jpg`)).blob());
    return canvasImage((g) => g.drawImage(bmp, 0, 0, S, S));
  },
  photoNormal: async () => {
    const bmp = await createImageBitmap(await (await fetch(`${import.meta.env.BASE_URL}nyc/textures/brick_wall_006/nor_gl.jpg`)).blob());
    return canvasImage((g) => g.drawImage(bmp, 0, 0, S, S));
  },
};
// [image, kind, sRGB]
const CASES = [
  ['gradient', 'rgb', true], ['noise', 'rgb', true], ['text', 'rgb', true], ['photo', 'rgb', true], ['normal', 'rgb', false],
  ['photoNormal', 'rgb', false], ['alpha', 'rgba', true], ['noise', 'rgba', false], ['normal', 'rg', false], ['photoNormal', 'rg', false],
  ['noise', 'r', false], ['gradient', 'r', false],
];
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

async function run() {
  const params = new URLSearchParams(location.search), out = [], pix = {};
  for (const k of Object.keys(IMAGES)) pix[k] = await IMAGES[k]();
  const fams = (params.get('family') || 'bc,etc').split(',').filter((f) => compressFormats(renderer, /** @type {any} */ (f)).family);
  for (const family of fams) {
    for (const [img, kind, srgb] of CASES) {
      const tex = new THREE.DataTexture(pix[img].slice(), S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
      Object.assign(tex, { colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, name: `${img}.${kind}`, needsUpdate: true });
      const r = await compressTexture(renderer, tex, kind, { family, keep: true, measure: true });
      out.push(typeof r === 'string' ? { img, kind, family, srgb, error: r }
        : { img, kind, family, srgb, layers: 1, format: r.format, psnr: r.psnr, ms: r.ms, levels: tex.mipmaps.map((m) => m.data.length), src: b64(pix[img]), blocks: b64(tex.mipmaps[0].data) });
      tex.dispose();
    }
    // the array path: two layers through the scratch texture
    const two = new Uint8Array(S * S * 8); two.set(pix.noise, 0); two.set(pix.photo, S * S * 4);
    const arr = new THREE.DataArrayTexture(two, S, S, 2);
    Object.assign(arr, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, name: 'array.rgba', needsUpdate: true });
    const r = await compressTexture(renderer, arr, 'rgba', { family, keep: true, measure: true });
    out.push(typeof r === 'string' ? { img: 'array', kind: 'rgba', family, error: r }
      : { img: 'array', kind: 'rgba', family, srgb: true, layers: 2, format: r.format, psnr: r.psnr, ms: r.ms, levels: arr.mipmaps.map((m) => m.data.length), src: b64(two), blocks: b64(arr.mipmaps[0].data) });
    // drawn: a compressed texture is sampled by a material without a GL error
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: arr.isCompressedArrayTexture ? null : arr }));
    const sc = new THREE.Scene(); sc.add(mesh); renderer.render(sc, new THREE.Camera());
  }
  TextureSets.configure({ synth: true });
  const sets = [{ role: 'brick_red', size: 2.5, proc: 'brick' }, { role: 'concrete_rough', size: 2.71, tint: true, proc: 'concrete' }];
  const syn = await makeTextureArray(renderer, sets, { size: S, manifest: null, free: false });
  const { width, height, depth } = syn.albedo.image, layer = (d, l) => d.subarray(l * S * S * 4, (l + 1) * S * S * 4);
  const spread = (d, c) => { let m = 0, q = 0; for (let i = c; i < d.length; i += 4) { m += d[i]; q += d[i] * d[i]; } m /= d.length / 4; return [Math.round(m), Math.round(Math.sqrt(q / (d.length / 4) - m * m))]; };
  const synth = { size: [width, height, depth], layers: [0, 1].map((l) => { const a = layer(syn.albedo.image.data, l), n = layer(syn.normal.image.data, l); return { by: TextureSets.stats.sets[`array:(${sets[l].role})`].procIn, mean: [0, 1, 2].map((c) => spread(a, c)[0]), sd: spread(a, 1)[1], nsd: spread(n, 0)[1] }; }) };
  const gl = renderer.getContext();
  window.__tc = { ready: true, exposed: compressFormats(renderer).exposed, families: fams, glError: gl.getError(), renderer: gl.getParameter(gl.RENDERER), results: out, synth };
  document.getElementById('out').textContent = out.map((r) => `${r.family} ${r.img}.${r.kind} ${r.format || ''} ${r.error || `${r.psnr} dB ${r.ms} ms`}`).join('\n');
}
run().catch((e) => { window.__tc = { ready: true, fatal: String(e && e.stack || e) }; document.getElementById('out').textContent = String(e && e.stack || e); });
