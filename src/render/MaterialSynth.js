// Materials synthesised on the GPU at load (lab: `TextureSets.options.synth`, the city pages' ?synth=1). A texture
// array layer with no photo set (TextureSets.makeTextureArray) was painted in JS at 256 px and nearest-tiled up to the
// array size: bricks half a metre long, concrete in visible squares. Here a fragment shader draws the layer at the
// array's own size from the tile's real size in metres (a modular brick is 203 x 68 mm whatever the tile), with the
// height it implies turned into the normal, and the texels are read back into the same arrays. Nothing is downloaded
// and a frame costs what it did: the layers are the same textures, only finer.
//
//   synthLayer(renderer, set, S, seed, A, N, o) -> true when the layer was drawn into A / N at byte offset o
//       set: { role, proc, size (m per tile), tint }; A: sRGB albedo + AO, N: tangent normal xy + roughness (RGBA8,
//       row 0 at the bottom), as proceduralTexels + tileTexels fill them. Tintable sets are scaled to the photo sets'
//       neutral mean (sRGB 200) from a 64 px pass first.
//   SYNTH_KINDS: role or proc -> the shader's kind.
import * as THREE from 'three';

/** A set's material by its role, else by its fallback painter's kind (proceduralPbr's names). */
export const SYNTH_KINDS = {
  brick_red: 0, brick_painted: 1, brick_dark: 2, brick: 0, concrete_panel: 3, panel: 3, granite: 4, concrete: 5, roof_tar: 6,
  stucco: 7, siding: 8, corrugated: 9, slate: 10, grass: 11, plain: 12, fabric: 13,
};

const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */`
precision highp float; precision highp int;
uniform float uTile, uPx, uSeed, uRes; // metres per tile, metres per texel, the layer's seed, texels per tile
uniform int uKind, uOut;               // uOut 0: albedo + AO, 1: normal + roughness
uniform vec3 uNorm;                    // sRGB scale of the albedo (tintable sets: to the neutral mean)
out vec4 o;

float hsh(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p + 0.5)) + 32768) * uvec2(374761393u, 668265263u);
  uint h = q.x + q.y + uint(uSeed) * 2654435761u;
  h = (h ^ (h >> 13u)) * 1274126177u; h ^= h >> 16u;
  return float(h) / 4294967296.0;
}
// value noise that repeats every 'per' lattice cells (so the tile has no seam); k: a salt per use
float vn(vec2 p, vec2 per, float k) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 s = vec2(k * 131.0, k * 71.0);
  return mix(mix(hsh(mod(i, per) + s), hsh(mod(i + vec2(1.0, 0.0), per) + s), f.x),
             mix(hsh(mod(i + vec2(0.0, 1.0), per) + s), hsh(mod(i + vec2(1.0, 1.0), per) + s), f.x), f.y);
}
// fBm over the tile: f lattice cells per tile in the first octave (whole numbers), each octave twice as fine
float fbm(vec2 uv, vec2 f, int oct, float k) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < oct; i++) { s += a * vn(uv * f, f, k + float(i)); n += a; a *= 0.5; f *= 2.0; }
  return s / n;
}
// nearest scattered point of a repeating grid: (distance in cells, the point's own random number)
vec2 cells(vec2 p, vec2 per, float k) {
  vec2 i = floor(p), f = fract(p), s = vec2(k * 37.0, k * 113.0); float d = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per) + s;
    vec2 r = g + vec2(hsh(c), hsh(c + 911.0)) - f; float q = dot(r, r);
    if (q < d) { d = q; id = hsh(c + 1733.0); }
  }
  return vec2(sqrt(d), id);
}
// metres to the nearest edge of a cell of size sz, from the point f inside it
float edge(vec2 f, vec2 sz) { return min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y)); }

// the material at uv (0..1 over the tile): linear albedo, roughness, AO; returns the height in metres
float mat(vec2 uv, out vec3 alb, out float rgh, out float ao) {
  vec2 m = uv * uTile;
  float G = floor(uTile / max(0.004, 2.0 * uPx));       // the finest grain the layer can hold: 4 mm or two texels
  float g1 = vn(uv * G, vec2(G), 1.0), cloud = fbm(uv, vec2(3.0), 5, 2.0);
  float aa = max(0.0015, 1.5 * uPx), h = 0.0;
  ao = 1.0; rgh = 0.85; alb = vec3(0.58);
  if (uKind <= 2) { // ---- brick: modular bricks 203 x 68 mm with 10 mm joints, running bond
    float rows = 2.0 * floor(uTile / 0.1354 + 0.5), cols = floor(uTile / 0.2032 + 0.5), Hc = uTile / rows, L = uTile / cols;
    float row = floor(m.y / Hc), bx = m.x / L + 0.5 * mod(row, 2.0);
    vec2 id = vec2(mod(floor(bx), cols), row), f = vec2(fract(bx) * L, m.y - row * Hc), c = vec2(L, Hc) * 0.5;
    float k = hsh(id + 7.0), k2 = hsh(id + 131.0), W = floor(uTile / 0.02);
    vec2 q = abs(f - c) - (c - 0.008);                   // a rounded box: 5 mm half joint, 3 mm arris
    float d = 0.003 - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);   // metres inside the brick's face
    d += (vn(uv * W, vec2(W), 3.0) - 0.5) * 0.003 + (g1 - 0.5) * 0.001; // a worn, chipped edge
    float face = smoothstep(0.0, aa, d);
    float streak = fbm(uv, vec2(cols * 2.0, rows * 3.0), 3, 4.0);       // drawn along the brick, as the wire cut it
    vec3 base, mortar;
    if (uKind == 0) {
      base = mix(vec3(0.36, 0.13, 0.085), vec3(0.56, 0.25, 0.16), k);
      base = mix(base, base * vec3(0.6, 0.57, 0.66), step(0.93, k2));    // clinkers: dark, a little purple
      base = mix(base, vec3(0.6, 0.4, 0.28), 0.6 * step(k2, 0.07));     // a pale, under-fired one now and then
      mortar = vec3(0.52, 0.5, 0.46) * (0.82 + 0.3 * g1);
      rgh = 0.8 + 0.12 * k;
    } else if (uKind == 1) {
      base = vec3(0.58) * (0.94 + 0.1 * k); mortar = vec3(0.58) * 0.84;  // painted over, joints and all
      rgh = 0.62 + 0.1 * k;
    } else {
      base = mix(vec3(0.11, 0.075, 0.065), vec3(0.23, 0.15, 0.12), k);
      base = mix(base, base * 1.5, step(k2, 0.1));
      mortar = vec3(0.19, 0.18, 0.17) * (0.85 + 0.3 * g1);
      rgh = 0.74 + 0.14 * k;
    }
    base *= (0.86 + 0.28 * streak) * (0.93 + 0.14 * g1) * (0.9 + 0.2 * cloud);
    base *= mix(0.8, 1.0, smoothstep(0.0, 0.012, d));    // soot gathers at the arris
    alb = mix(mortar * (0.9 + 0.2 * cloud), base, face);
    h = face * (0.004 + (k2 - 0.5) * 0.0014 + (streak - 0.5) * 0.0009 + (g1 - 0.5) * 0.0005) + (1.0 - face) * g1 * 0.0007;
    rgh = mix(0.96, rgh, face);
    ao = mix(0.7, 1.0, smoothstep(-0.002, 0.005, d));
  } else if (uKind == 3) { // ---- precast concrete panels, a quarter of the tile each: reveals, form-tie holes, bug holes
    vec2 g = vec2(2.0), sz = vec2(uTile) / g, pid = floor(uv * g), f = fract(uv * g) * sz;
    float joint = 1.0 - smoothstep(0.008, 0.008 + 2.0 * aa, edge(f, sz));
    float hole = 1.0 - smoothstep(0.011, 0.011 + aa, length(abs(f - sz * 0.5) - sz * 0.3));
    float P = floor(uTile / 0.03); vec2 cw = cells(uv * P, vec2(P), 5.0);
    float pore = (1.0 - smoothstep(0.05, 0.05 + aa / 0.03, cw.x)) * step(0.5, cw.y);
    float run = fbm(uv, vec2(28.0, 2.0), 3, 6.0);        // rain runs down the face
    float tone = 0.58 * (0.84 + 0.3 * cloud) * (0.96 + 0.08 * hsh(pid + 3.0)) * (0.92 + 0.16 * run) * (0.95 + 0.1 * g1);
    alb = vec3(tone) * vec3(1.0, 0.99, 0.965) * (1.0 - 0.5 * pore) * (1.0 - 0.55 * hole) * (1.0 - 0.4 * joint);
    h = -0.008 * joint - 0.006 * hole - 0.0015 * pore + (g1 - 0.5) * 0.0003 + (cloud - 0.5) * 0.0008;
    rgh = 0.76 + 0.14 * g1; ao = (1.0 - 0.4 * joint) * (1.0 - 0.5 * hole) * (1.0 - 0.3 * pore);
  } else if (uKind == 4) { // ---- granite: slabs a half by a third of the tile, tight joints, three minerals
    vec2 g = vec2(2.0, 3.0), sz = vec2(uTile) / g, pid = floor(uv * g), f = fract(uv * g) * sz;
    float joint = 1.0 - smoothstep(0.0015, 0.0015 + aa, edge(f, sz));
    float S1 = floor(uTile / max(0.006, 3.0 * uPx)); vec2 c1 = cells(uv * S1, vec2(S1), 1.0), c2 = cells(uv * S1 * 0.5, vec2(S1 * 0.5), 2.0);
    float tone = 0.58 * (0.8 + 0.4 * c1.y) * mix(1.0, 0.45, step(0.8, c2.y) * (1.0 - smoothstep(0.2, 0.45, c2.x)));
    tone *= mix(1.0, 1.22, step(c1.y, 0.2)) * (0.96 + 0.08 * hsh(pid + 11.0)) * (0.94 + 0.12 * cloud);
    alb = vec3(tone) * vec3(1.0, 0.98, 0.96) * (1.0 - 0.6 * joint);
    h = -0.003 * joint + (c1.y - 0.5) * 0.00012;
    rgh = mix(0.42 + 0.2 * c1.y, 0.9, joint); ao = 1.0 - 0.5 * joint;
  } else if (uKind == 5) { // ---- board-formed concrete: 15 cm boards, their grain and the fins between them
    float nb = floor(uTile / 0.15 + 0.5), by = uv.y * nb, bi = floor(by), fy = fract(by) * uTile / nb;
    float fin = 1.0 - smoothstep(0.002, 0.002 + aa, min(fy, uTile / nb - fy));
    float grain = fbm(uv + vec2(hsh(vec2(bi, 5.0)), 0.0), vec2(3.0, nb * 6.0), 4, 7.0);
    float P = floor(uTile / 0.035); vec2 cw = cells(uv * P, vec2(P), 8.0);
    float pore = (1.0 - smoothstep(0.045, 0.045 + aa / 0.035, cw.x)) * step(0.4, cw.y);
    float run = fbm(uv, vec2(22.0, 2.0), 3, 9.0);
    float tone = 0.58 * (0.82 + 0.3 * cloud) * (0.95 + 0.1 * hsh(vec2(bi, 9.0))) * (0.94 + 0.12 * grain) * (0.92 + 0.16 * run) * (0.95 + 0.1 * g1);
    alb = vec3(tone) * vec3(1.0, 0.99, 0.96) * (1.0 - 0.5 * pore) * (1.0 - 0.25 * fin);
    h = 0.0015 * fin - 0.0015 * pore + (grain - 0.5) * 0.0012 + (g1 - 0.5) * 0.0004 + (hsh(vec2(bi, 13.0)) - 0.5) * 0.001;
    rgh = 0.84 + 0.1 * g1; ao = (1.0 - 0.3 * pore) * (0.9 + 0.1 * grain);
  } else if (uKind == 6) { // ---- a bitumen roof: felt rolls a metre wide, lapped, mineral grit, ponding stains
    float nr = floor(uTile + 0.5), ry = fract(uv.y * nr) * uTile / nr;
    float lap = 1.0 - smoothstep(0.0, 0.04, ry), pond = fbm(uv, vec2(4.0), 4, 10.0);
    alb = vec3(0.58) * (0.86 + 0.22 * g1) * (0.8 + 0.4 * pond) * (1.0 - 0.3 * lap);
    h = 0.003 * lap + (g1 - 0.5) * 0.001; rgh = 0.9 - 0.25 * smoothstep(0.55, 0.75, pond); ao = 1.0 - 0.2 * lap;
  } else if (uKind == 7) { // ---- stucco: a sand finish, floated
    float P = floor(uTile / max(0.008, 3.0 * uPx)); vec2 c1 = cells(uv * P, vec2(P), 12.0);
    float lump = 1.0 - smoothstep(0.0, 0.7, c1.x), trowel = fbm(uv, vec2(6.0, 14.0), 4, 13.0);
    alb = vec3(0.58) * (0.9 + 0.12 * cloud + 0.08 * trowel) * (0.9 + 0.12 * lump + 0.08 * g1);
    h = lump * 0.0012 + (trowel - 0.5) * 0.0015 + (g1 - 0.5) * 0.0004; rgh = 0.9 + 0.06 * g1; ao = 0.86 + 0.14 * lump;
  } else if (uKind == 8) { // ---- lap siding: boards an eighth of the tile, a butt joint in each, the grain along them
    float nb = 8.0, by = uv.y * nb, bi = floor(by), fy = fract(by), bh = uTile / nb;
    float grain = fbm(uv + vec2(hsh(vec2(bi, 3.0)), 0.0), vec2(4.0, nb * 12.0), 4, 14.0);
    float butt = 1.0 - smoothstep(0.001, 0.001 + aa, abs(fract(uv.x + hsh(vec2(bi, 21.0))) - 0.5) * uTile);
    float under = 1.0 - smoothstep(0.0, 0.012, fy * bh);  // the shadow under the board above
    alb = vec3(0.58) * (0.93 + 0.14 * grain) * (0.96 + 0.08 * hsh(vec2(bi, 4.0))) * (1.0 - 0.45 * under) * (1.0 - 0.5 * butt);
    h = (1.0 - fy) * 0.011 - 0.002 * butt + (grain - 0.5) * 0.0006; rgh = 0.66 + 0.12 * grain; ao = (1.0 - 0.4 * under) * (1.0 - 0.3 * butt);
  } else if (uKind == 9) { // ---- corrugated sheet: 14 waves a tile, 9 mm deep, weathered down the troughs
    float s = 0.5 + 0.5 * sin(uv.x * 6.2831853 * 14.0), run = fbm(uv, vec2(42.0, 2.0), 3, 15.0);
    alb = vec3(0.58) * (0.94 + 0.1 * s) * (0.88 + 0.24 * run) * (0.97 + 0.06 * g1);
    h = s * 0.009; rgh = 0.4 + 0.25 * run; ao = 0.8 + 0.2 * s;
  } else if (uKind == 10) { // ---- slate: ten courses a tile, half-lapped, riven faces
    float rows = 10.0, row = floor(uv.y * rows), bx = uv.x * rows + 0.5 * mod(row, 2.0);
    vec2 id = vec2(mod(floor(bx), rows), row), f = vec2(fract(bx), fract(uv.y * rows)) * uTile / rows;
    float k = hsh(id + 5.0), riven = fbm(uv + k, vec2(12.0, 40.0), 4, 16.0);
    float gap = 1.0 - smoothstep(0.002, 0.002 + aa, min(f.x, uTile / rows - f.x)), lap = smoothstep(0.85, 1.0, fract(uv.y * rows));
    float a = (0.3 + 0.1 * k) * (0.88 + 0.24 * riven) * (1.0 - 0.3 * lap) * (1.0 - 0.4 * gap);
    alb = a * vec3(0.95, 0.97, 1.0);
    h = fract(uv.y * rows) * 0.006 - 0.004 * gap + (riven - 0.5) * 0.0015; rgh = 0.7 + 0.1 * riven; ao = (1.0 - 0.3 * lap) * (1.0 - 0.4 * gap);
  } else if (uKind == 11) { // ---- grass, seen from above
    float n = fbm(uv, vec2(8.0), 5, 17.0), b = fbm(uv, vec2(G * 0.25, G * 0.5), 2, 18.0);
    alb = vec3(0.1 + 0.08 * n, 0.2 + 0.12 * n + 0.08 * b, 0.05 + 0.04 * n) * (0.7 + 0.6 * b);
    h = b * 0.01; rgh = 0.95; ao = 0.7 + 0.3 * b;
  } else if (uKind == 12) { // ---- plain: paint
    alb = vec3(0.58) * (0.97 + 0.04 * cloud + 0.02 * g1); h = (g1 - 0.5) * 0.0002; rgh = 0.55 + 0.06 * cloud;
  } else { // ---- fabric: a plain weave, 160 threads a tile
    vec2 t = uv * 160.0; float over = mod(floor(t.x) + floor(t.y), 2.0);
    float th = mix(sin(fract(t.x) * 3.14159), sin(fract(t.y) * 3.14159), over);
    alb = vec3(0.58) * (0.82 + 0.26 * th) * (0.96 + 0.08 * cloud); h = th * 0.0005; rgh = 0.9; ao = 0.8 + 0.2 * th;
  }
  return h;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 alb; float rgh, ao, h = mat(uv, alb, rgh, ao);
  if (uOut == 0) { o = vec4(min(pow(max(alb, 0.0), vec3(1.0 / 2.2)) * uNorm, 1.0), ao); return; }
  vec3 a2; float r2, o2; vec2 e = vec2(0.75 / uRes, 0.0);
  float dx = mat(uv + e.xy, a2, r2, o2) - mat(uv - e.xy, a2, r2, o2), dy = mat(uv + e.yx, a2, r2, o2) - mat(uv - e.yx, a2, r2, o2);
  vec3 n = normalize(vec3(-dx, -dy, 1.5 * uPx));
  o = vec4(n.xy * 0.5 + 0.5, rgh, 1.0);
}`;

const kits = new WeakMap();
function kit(renderer) {
  let k = kits.get(renderer);
  if (k) return k;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: { uTile: { value: 1 }, uPx: { value: 1 }, uSeed: { value: 0 }, uRes: { value: 1 }, uKind: { value: 0 }, uOut: { value: 0 }, uNorm: { value: new THREE.Vector3(1, 1, 1) } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  k = { scene, camera: new THREE.Camera(), u: mat.uniforms, targets: new Map() };
  kits.set(renderer, k);
  return k;
}

/**
 * Draw one array layer on the GPU and read it into A (sRGB albedo + AO) and N (normal xy + roughness) at byte offset o.
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ role?: string, proc?: string, size?: number, tint?: boolean }} set
 * @param {number} S  the layer's edge in texels
 * @param {number} seed
 * @returns {boolean} false when the set has no synthesised material (the caller paints it as before)
 */
export function synthLayer(renderer, set, S, seed, A, N, o) {
  const kind = SYNTH_KINDS[set.role] ?? SYNTH_KINDS[set.proc] ?? SYNTH_KINDS.concrete;
  const k = kit(renderer), u = k.u, tile = set.size || 2;
  const target = (n) => {
    if (!k.targets.has(n)) k.targets.set(n, new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.NoColorSpace }));
    return k.targets.get(n);
  };
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.autoClear;
  renderer.autoClear = false;
  const draw = (n, out, into) => {
    u.uRes.value = n; u.uPx.value = tile / n; u.uOut.value = out;
    renderer.setRenderTarget(target(n));
    renderer.render(k.scene, k.camera);
    renderer.readRenderTargetPixels(target(n), 0, 0, n, n, into);
  };
  u.uTile.value = tile; u.uSeed.value = seed; u.uKind.value = kind; u.uNorm.value.set(1, 1, 1);
  if (set.tint) { // the photo sets' neutral mean: sRGB 200 in every channel
    const P = 64, px = new Uint8Array(P * P * 4), m = [0, 0, 0];
    draw(P, 0, px);
    for (let i = 0; i < px.length; i += 4) { m[0] += px[i]; m[1] += px[i + 1]; m[2] += px[i + 2]; }
    u.uNorm.value.set(...m.map((v) => 200 / Math.max(8, v / (P * P))));
  }
  draw(S, 0, A.subarray(o, o + S * S * 4));
  draw(S, 1, N.subarray(o, o + S * S * 4));
  renderer.setRenderTarget(prevTarget); renderer.autoClear = prevClear;
  return true;
}

/** Free the synthesiser's render targets (after the arrays are built). */
export function disposeSynth(renderer) {
  const k = kits.get(renderer);
  if (!k) return;
  for (const t of k.targets.values()) t.dispose();
  k.targets.clear();
}
