// Materials synthesised on the GPU at load (`TextureSets.options.synth`; Chicago's default, its pages' ?synth=0 turns
// it off). A texture-array layer with no photo set is otherwise painted in JS at 256 px and nearest-tiled up to the
// array size: bricks half a metre long, concrete in visible squares. Here a fragment shader draws the layer at the
// array's own size from the tile's real size in metres (a modular brick is 203 x 68 mm whatever the tile), with the
// height it implies turned into the normal, and the texels are read back into the same arrays. Nothing is downloaded
// and a frame costs what it did: the layers are the same textures, only finer.
//
//   synthLayer(renderer, set, S, seed, A, N, o)   draw one layer into A / N at byte offset o
//       set: { role, proc, size (m per tile), tint }; A: sRGB albedo + AO, N: tangent normal xy + roughness (RGBA8,
//       row 0 at the bottom), as proceduralTexels + tileTexels fill them. Tintable sets are scaled to the photo sets'
//       neutral mean (sRGB 200), measured by a 128 px pass that keeps the full size's texel widths.
//   synthLayerLater(renderer, set, S, seed, A, N, o)   the same output, with asynchronous tint and array reads
//   synthMicro(renderer, S, layers)   the micro detail's layers (MicroDetail.js), [{ kind, size }] with kind 'grain'
//       (sand, aggregate and bug holes of concrete and stone), 'blades' (a lawn's blades from above), 'bark' (fibres,
//       fine cracks, flakes), 'wood' (grain and pores): one RGBA8 array, S x S a layer, texel = (tangent normal xy,
//       albedo factor / 2 around its layer's mean, 0.5 + the second value / 2: roughness around its mean, a lawn's dry
//       blades)
//   synthMicroLater(renderer, S, layers)   the same, as a promise: the main thread does not wait for the GPU
//   synthRelief(renderer, S, tile)   the road's relief layer (world/RoadRelief.js), kind 'ravel': aged asphalt at the
//       scale a driver sees it (stones standing proud, plucked pits, a net of alligator cracks, blocks that settled), one
//       RGBA8 layer, texel = (tangent normal xy, 0.5 + height / RELIEF_SPAN, the pothole field: where it is low a
//       pothole opens first)
//   synthReliefLater(renderer, S, tile)   the same pixels as a promise, like synthMicroLater
//   disposeSynth(renderer)   free the render targets once the arrays are built
import * as THREE from 'three';
import { readLater } from './readLater.js';

// a set's material by its role, else by its fallback painter's kind (proceduralPbr's names); 14 on: micro layers
const KINDS = {
  brick: 0, brick_painted: 1, brick_dark: 2, panel: 3, granite: 4, concrete: 5, roof_tar: 6, stucco: 7, siding: 8,
  corrugated: 9, slate: 10, grass: 11, plain: 12, fabric: 13, grain: 14, blades: 15, bark: 16, wood: 17, ravel: 18,
};
/** Metres of height the relief layer's third channel spans (0.5: the mean plane). */
export const RELIEF_SPAN = 0.032;

const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */`
precision highp float; precision highp int;
uniform float uTile, uPx, uSeed, uRes; // metres per tile, metres per texel of the layer, the layer's seed, texels drawn per tile
uniform int uKind, uOut;               // uOut 0: albedo + AO, 1: normal + roughness, 2: a micro texel (normal, luminance x AO, roughness),
                                       // 3: a relief texel (normal, height, the albedo slot's red)
uniform vec3 uNorm;                    // sRGB scale of the albedo (tintable sets: to the neutral mean)
out vec4 o;

struct M { vec3 a; float r, o, h; };   // linear albedo, roughness, AO, height (m)
float G, g1, cloud, aa;                // per sample (mat): the finest grain the layer holds (cells a tile), its noise,
                                       // a mottle three cells a tile, an edge's width (m)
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
`;
const LAYERS = /* glsl */`// metres to the nearest edge of a cell of size sz, from the point f inside it
float edge(vec2 f, vec2 sz) { return min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y)); }
// bug holes: air voids 2 to 7 mm across in a share of the cells of size s (m)
float voids(vec2 uv, float s, float share, float k) {
  float P = floor(uTile / s); vec2 c = cells(uv * P, vec2(P), k);
  float r = (0.001 + 0.0025 * fract(c.y * 7.31)) / s;
  return (1.0 - smoothstep(r, r + aa / s, c.x)) * step(1.0 - share, c.y);
}

M brick(vec2 uv) { // modular bricks 203 x 68 mm with 10 mm joints, running bond; uKind 0 red, 1 painted, 2 dark
  vec2 m = uv * uTile;
  float rows = 2.0 * floor(uTile / 0.1354 + 0.5), cols = floor(uTile / 0.2032 + 0.5), Hc = uTile / rows, L = uTile / cols;
  float row = floor(m.y / Hc), bx = m.x / L + 0.5 * mod(row, 2.0);
  vec2 id = vec2(mod(floor(bx), cols), row), f = vec2(fract(bx) * L, m.y - row * Hc), c = vec2(L, Hc) * 0.5;
  float k = hsh(id + 7.0), k2 = hsh(id + 131.0), W = floor(uTile / 0.02);
  vec2 q = abs(f - c) - (c - 0.008);                   // a rounded box: 5 mm half joint, 3 mm arris
  float d = 0.003 - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);   // metres inside the brick's face
  d += (vn(uv * W, vec2(W), 3.0) - 0.5) * 0.003 + (g1 - 0.5) * 0.001; // a worn, chipped edge
  float face = smoothstep(0.0, aa, d), streak = fbm(uv, vec2(cols * 2.0, rows * 3.0), 3, 4.0); // along the brick, as the wire cut it
  vec3 b, mo; float r;
  if (uKind == 0) {
    b = mix(vec3(0.36, 0.13, 0.085), vec3(0.56, 0.25, 0.16), k);
    b = mix(b, b * vec3(0.6, 0.57, 0.66), step(0.93, k2));     // clinkers: dark, a little purple
    b = mix(b, vec3(0.6, 0.4, 0.28), 0.6 * step(k2, 0.07));    // a pale, under-fired one now and then
    mo = vec3(0.52, 0.5, 0.46) * (0.82 + 0.3 * g1); r = 0.8 + 0.12 * k;
  } else if (uKind == 1) {
    b = vec3(0.58) * (0.94 + 0.1 * k); mo = vec3(0.58) * 0.84; r = 0.62 + 0.1 * k; // painted over, joints and all
  } else {
    b = mix(vec3(0.11, 0.075, 0.065), vec3(0.23, 0.15, 0.12), k);
    b = mix(b, b * 1.5, step(k2, 0.1));
    mo = vec3(0.19, 0.18, 0.17) * (0.85 + 0.3 * g1); r = 0.74 + 0.14 * k;
  }
  b *= (0.86 + 0.28 * streak) * (0.93 + 0.14 * g1) * (0.9 + 0.2 * cloud) * mix(0.8, 1.0, smoothstep(0.0, 0.012, d)); // soot at the arris
  // the joint is recessed: the sky reaches its lower lip, not the strip under the brick above (the cell's lower half)
  float sky = smoothstep(-0.002, 0.005, d);
  return M(mix(mo * (0.9 + 0.2 * cloud), b, face), mix(0.96, r, face), mix(f.y < c.y ? 0.45 : 0.75, 1.0, sky),
           face * (0.004 + (k2 - 0.5) * 0.0014 + (streak - 0.5) * 0.0009 + (g1 - 0.5) * 0.0005) + (1.0 - face) * g1 * 0.0007);
}
M panel(vec2 uv) { // a precast concrete panel a tile: reveals at its edges, four form-tie holes, a few bug holes
  vec2 sz = vec2(uTile), f = uv * sz;
  float joint = 1.0 - smoothstep(0.008, 0.008 + 2.0 * aa, edge(f, sz));
  float hole = 1.0 - smoothstep(0.011, 0.011 + aa, length(abs(f - sz * 0.5) - sz * 0.3)), pore = voids(uv, 0.05, 0.25, 5.0);
  float t = 0.58 * (0.86 + 0.28 * cloud) * (0.95 + 0.1 * g1);
  return M(vec3(t) * vec3(1.0, 0.99, 0.965) * (1.0 - 0.35 * pore) * (1.0 - 0.55 * hole) * (1.0 - 0.4 * joint), 0.78 + 0.12 * g1,
           (1.0 - 0.4 * joint) * (1.0 - 0.5 * hole) * (1.0 - 0.3 * pore),
           -0.008 * joint - 0.006 * hole - 0.0012 * pore + (g1 - 0.5) * 0.0003 + (cloud - 0.5) * 0.0008);
}
M granite(vec2 uv) { // honed granite: slabs a half by a third of the tile, tight joints; crystals of three minerals
  vec2 g = vec2(2.0, 3.0), sz = vec2(uTile) / g, f = fract(uv * g) * sz;
  float joint = 1.0 - smoothstep(0.0015, 0.0015 + aa, edge(f, sz));
  float S1 = floor(uTile / max(0.006, 3.0 * uPx)), x = cells(uv * S1, vec2(S1), 1.0).y;
  float t = x < 0.1 ? 0.15 : x < 0.45 ? 0.52 + 0.1 * x : 0.66 + 0.12 * x; // biotite specks, quartz grey, feldspar white
  t *= (0.96 + 0.08 * hsh(floor(uv * g) + 11.0)) * (0.94 + 0.12 * cloud);
  return M(vec3(t) * vec3(1.0, 0.98, 0.96) * (1.0 - 0.6 * joint), mix(0.55 + 0.15 * x, 0.9, joint), 1.0 - 0.5 * joint,
           -0.003 * joint + (x - 0.5) * 0.00012);
}
M poured(vec2 uv) { // cast concrete, board-formed: 15 cm boards printed faintly (their grain, a thin ridge at each joint)
  float nb = floor(uTile / 0.15 + 0.5), bi = floor(uv.y * nb), fy = fract(uv.y * nb) * uTile / nb;
  float fin = 1.0 - smoothstep(0.0015, 0.0015 + aa, min(fy, uTile / nb - fy));
  float grain = fbm(uv + vec2(hsh(vec2(bi, 5.0)), 0.0), vec2(4.0, nb * 2.0), 3, 7.0), blot = fbm(uv, vec2(6.0), 4, 9.0);
  float pore = voids(uv, 0.045, 0.35, 8.0);
  float t = 0.58 * (0.86 + 0.28 * cloud) * (0.9 + 0.2 * blot) * (0.98 + 0.04 * hsh(vec2(bi, 9.0))) * (0.97 + 0.06 * grain) * (0.95 + 0.1 * g1);
  return M(vec3(t) * vec3(1.0, 0.99, 0.96) * (1.0 - 0.35 * pore) * (1.0 - 0.08 * fin), 0.86 + 0.08 * g1, 1.0 - 0.3 * pore,
           0.0006 * fin - 0.0012 * pore + (grain - 0.5) * 0.0004 + (g1 - 0.5) * 0.0004 + (blot - 0.5) * 0.0006);
}
M felt(vec2 uv) { // a bitumen roof: felt rolls a metre wide, lapped, mineral grit, ponding stains
  float ry = fract(uv.y * floor(uTile + 0.5)) * uTile / floor(uTile + 0.5);
  float lap = 1.0 - smoothstep(0.0, 0.04, ry), pond = fbm(uv, vec2(4.0), 4, 10.0);
  return M(vec3(0.58) * (0.86 + 0.22 * g1) * (0.8 + 0.4 * pond) * (1.0 - 0.3 * lap), 0.9 - 0.25 * smoothstep(0.55, 0.75, pond),
           1.0 - 0.2 * lap, 0.003 * lap + (g1 - 0.5) * 0.001);
}
M stucco(vec2 uv) { // stucco: a sand finish, floated
  float P = floor(uTile / max(0.008, 3.0 * uPx)), lump = 1.0 - smoothstep(0.0, 0.7, cells(uv * P, vec2(P), 12.0).x);
  float trowel = fbm(uv, vec2(6.0, 14.0), 4, 13.0);
  return M(vec3(0.58) * (0.9 + 0.12 * cloud + 0.08 * trowel) * (0.9 + 0.12 * lump + 0.08 * g1), 0.9 + 0.06 * g1, 0.86 + 0.14 * lump,
           lump * 0.0012 + (trowel - 0.5) * 0.0015 + (g1 - 0.5) * 0.0004);
}
M siding(vec2 uv) { // painted lap siding: boards an eighth of the tile, a butt joint in two boards of five, a faint grain
  float nb = 8.0, bi = floor(uv.y * nb), fy = fract(uv.y * nb), bh = uTile / nb;
  float grain = fbm(uv + vec2(hsh(vec2(bi, 3.0)), 0.0), vec2(3.0, nb * 4.0), 3, 14.0);
  float butt = (1.0 - smoothstep(0.001, 0.001 + aa, abs(fract(uv.x + hsh(vec2(bi, 21.0))) - 0.5) * uTile)) * step(0.6, hsh(vec2(bi, 22.0)));
  float under = 1.0 - smoothstep(0.0, 0.012, fy * bh); // the shadow under the board above
  return M(vec3(0.58) * (0.97 + 0.06 * grain) * (0.97 + 0.06 * hsh(vec2(bi, 4.0))) * (1.0 - 0.45 * under) * (1.0 - 0.35 * butt),
           0.7 + 0.1 * grain, (1.0 - 0.4 * under) * (1.0 - 0.3 * butt), (1.0 - fy) * 0.011 - 0.002 * butt + (grain - 0.5) * 0.0003);
}
M sheet(vec2 uv) { // corrugated sheet: 14 waves a tile, 9 mm deep, weathered down the troughs
  float s = 0.5 + 0.5 * sin(uv.x * 6.2831853 * 14.0), run = fbm(uv, vec2(42.0, 2.0), 3, 15.0);
  return M(vec3(0.58) * (0.94 + 0.1 * s) * (0.88 + 0.24 * run) * (0.97 + 0.06 * g1), 0.4 + 0.25 * run, 0.8 + 0.2 * s, s * 0.009);
}
M slate(vec2 uv) { // slate: ten courses a tile, half-lapped, riven faces
  float rows = 10.0, row = floor(uv.y * rows), bx = uv.x * rows + 0.5 * mod(row, 2.0), fy = fract(uv.y * rows);
  float k = hsh(vec2(mod(floor(bx), rows), row) + 5.0), riven = fbm(uv + k, vec2(12.0, 40.0), 4, 16.0), fx = fract(bx) * uTile / rows;
  float gap = 1.0 - smoothstep(0.002, 0.002 + aa, min(fx, uTile / rows - fx)), lap = smoothstep(0.85, 1.0, fy);
  return M((0.3 + 0.1 * k) * (0.88 + 0.24 * riven) * (1.0 - 0.3 * lap) * (1.0 - 0.4 * gap) * vec3(0.95, 0.97, 1.0), 0.7 + 0.1 * riven,
           (1.0 - 0.3 * lap) * (1.0 - 0.4 * gap), fy * 0.006 - 0.004 * gap + (riven - 0.5) * 0.0015);
}
M grass(vec2 uv) { // grass, seen from above
  float n = fbm(uv, vec2(8.0), 5, 17.0), b = fbm(uv, vec2(G * 0.25, G * 0.5), 2, 18.0);
  return M(vec3(0.1 + 0.08 * n, 0.2 + 0.12 * n + 0.08 * b, 0.05 + 0.04 * n) * (0.7 + 0.6 * b), 0.95, 0.7 + 0.3 * b, b * 0.01);
}
M paint(vec2 uv) { return M(vec3(0.58) * (0.97 + 0.04 * cloud + 0.02 * g1), 0.55 + 0.06 * cloud, 1.0, (g1 - 0.5) * 0.0002); }
M fabric(vec2 uv) { // a plain weave, 160 threads a tile
  vec2 t = uv * 160.0; float over = mod(floor(t.x) + floor(t.y), 2.0);
  float th = mix(sin(fract(t.x) * 3.14159), sin(fract(t.y) * 3.14159), over);
  return M(vec3(0.58) * (0.82 + 0.26 * th) * (0.96 + 0.08 * cloud), 0.9, 0.8 + 0.2 * th, th * 0.0005);
}

// ---- micro layers (MicroDetail.js): a hand's width of a surface at about a millimetre a texel, albedo near 0.5 (it is
// read as a factor around the layer's mean)
M grain(vec2 uv) { // concrete and stone: sand grains, exposed aggregate (pale quartz, dark basalt), bug holes, a mottle
  float P1 = floor(uTile / 0.0025), P2 = floor(uTile / 0.009);
  vec2 s = cells(uv * P1, vec2(P1), 21.0), c = cells(uv * P2, vec2(P2), 22.0);
  float sand = (1.0 - smoothstep(0.2, 0.8, s.x)) * (0.4 + 0.6 * s.y), rs = 0.24 + 0.14 * fract(c.y * 5.3);
  float stone = (1.0 - smoothstep(rs, rs + 0.06, c.x)) * step(0.7, c.y);
  float pit = voids(uv, 0.02, 0.1, 23.0), mot = fbm(uv, vec2(32.0), 2, 24.0); // (a fine mottle: nothing coarse to repeat)
  float a = (0.95 + 0.1 * mot) * (0.9 + 0.2 * s.y) * mix(1.0, fract(c.y * 13.7) < 0.4 ? 0.74 : 1.18, 0.85 * stone);
  return M(vec3(0.5 * a), 0.86 - 0.18 * stone + 0.1 * pit, 1.0 - 0.55 * pit,
           sand * 0.0003 + stone * 0.0005 - pit * 0.001 + (mot - 0.5) * 0.0006);
}
M blades(vec2 uv) { // a mown lawn from above: six blades a 2.5 cm cell, 2 to 4 mm wide, 1.5 to 3.5 cm long, leaning every
  // way, the highest on top, thatch in the gaps; the roughness slot carries 1 on a dry blade
  float C = floor(uTile / 0.025 + 0.5), top = -1.0, tone = 0.0, dry = 0.0, along = 0.0;
  vec2 p = uv * C, i = floor(p);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = i + vec2(float(x), float(y)), c = mod(g, vec2(C));
    for (int b = 0; b < 6; b++) {
      float kb = 64.0 * float(b);
      vec2 q = p - g - vec2(hsh(c + vec2(kb, 64.0)), hsh(c + vec2(kb, 128.0)));
      float an = hsh(c + vec2(kb, 192.0)) * 6.2831853, len = 0.6 + 0.8 * hsh(c + vec2(kb, 256.0));
      vec2 d = vec2(cos(an), sin(an)) * len;
      float t = clamp(dot(q, d) / (len * len), 0.0, 1.0), dist = length(q - d * t) * uTile / C;
      float w = (0.0011 + 0.0009 * hsh(c + vec2(kb, 320.0))) * (1.0 - 0.8 * t * t);
      float h = 0.002 + 0.008 * hsh(c + vec2(kb, 384.0)) + 0.005 * t + 0.0008 * (1.0 - dist / w);
      if (dist < w && h > top) { top = h; tone = hsh(c + vec2(kb, 448.0)); dry = step(0.88, hsh(c + vec2(kb, 512.0))); along = t; }
    }
  }
  if (top < 0.0) return M(vec3(0.24 + 0.08 * g1), 0.0, 0.7, 0.0);
  return M(vec3(0.45 + 0.25 * tone) * (0.8 + 0.3 * along), dry, 0.75 + 0.25 * smoothstep(0.002, 0.014, top), top);
}
M bark(vec2 uv) { // bark close up, under the texture's own plates and furrows: fibres along the trunk, fine cracks
  // between them, flakes lifting at their edges (x: a fifth of the way round a trunk, y: uTile along it)
  float fib = fbm(uv, vec2(96.0, 8.0), 4, 31.0);
  float cx = uv.x * 28.0 + 3.0 * fbm(uv, vec2(8.0, 4.0), 3, 32.0); // (lines along the trunk that wander and break off)
  float crack = (1.0 - smoothstep(0.02, 0.14, abs(fract(cx) - 0.5))) * smoothstep(0.4, 0.7, vn(uv * vec2(28.0, 7.0), vec2(28.0, 7.0), 34.0));
  float flake = smoothstep(0.62, 0.8, fbm(uv, vec2(16.0, 4.0), 3, 33.0));
  float a = (0.86 + 0.28 * fib) * (1.0 - 0.25 * crack) * (1.0 + 0.18 * flake * (1.0 - crack));
  return M(vec3(0.5 * a), 0.88 + 0.08 * crack, 1.0 - 0.3 * crack,
           (fib - 0.5) * 0.0012 - crack * 0.0012 + flake * 0.0006);
}
M wood(vec2 uv) { // timber: the grain along x (late-wood lines that wander), pores in short dashes along it
  float wv = fbm(uv, vec2(2.0, 4.0), 3, 41.0), late = smoothstep(0.55, 0.95, abs(fract(uv.y * 24.0 + wv * 4.0) - 0.5) * 2.0);
  float P = floor(uTile / 0.004), Q = floor(uTile / 0.0015);
  float pore = smoothstep(0.75, 0.9, vn(uv * vec2(P, Q), vec2(P, Q), 42.0));
  float a = (1.0 - 0.18 * late - 0.3 * pore) * (0.94 + 0.12 * fbm(uv, vec2(3.0, 12.0), 3, 43.0));
  return M(vec3(0.5 * a), 0.7 + 0.15 * pore - 0.08 * late, 1.0 - 0.3 * pore, -0.0003 * late - 0.0004 * pore + (wv - 0.5) * 0.0004);
}
`;
const RAVEL = /* glsl */`
M ravel(vec2 uv) { // aged asphalt as a driver sees it (a 2 m tile): stones 2 cm across standing proud where the binder
  // has gone, pits where one was plucked out, alligator cracks round blocks a hand and a half wide, each block settled
  // by its own millimetre or two; the albedo slot carries the pothole field (smooth, a ragged edge on it)
  float P = floor(uTile / 0.022), Q = floor(uTile / 0.15);
  vec2 st = cells(uv * P, vec2(P), 51.0);
  float stone = (1.0 - smoothstep(0.22, 0.62, st.x)) * (0.4 + 0.6 * st.y), pit = (1.0 - smoothstep(0.25, 0.55, st.x)) * step(0.9, st.y);
  vec2 q = uv * Q + (vec2(fbm(uv, vec2(16.0), 2, 52.0), fbm(uv, vec2(16.0), 2, 53.0)) - 0.5) * 0.9; // the cracks wander
  vec2 i = floor(q), f = fract(q), s = vec2(54.0 * 37.0, 54.0 * 113.0); float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, vec2(Q)) + s;
    float e = length(g + vec2(hsh(c), hsh(c + 911.0)) - f);
    if (e < d1) { d2 = d1; d1 = e; id = hsh(c + 1733.0); } else if (e < d2) d2 = e;
  }
  float cw = 0.003 + 0.006 * vn(uv * 9.0, vec2(9.0), 55.0), ce = (d2 - d1) * 0.5 * uTile / Q;
  float crack = 1.0 - smoothstep(cw, cw + 2.0 * aa, ce), lump = fbm(uv, vec2(5.0), 3, 56.0);
  float hole = fbm(uv, vec2(3.0), 2, 57.0) + 0.12 * (fbm(uv, vec2(20.0), 3, 58.0) - 0.5);
  return M(vec3(hole), 0.9, 1.0, stone * 0.0028 - pit * 0.005 - crack * 0.009 + (lump - 0.5) * 0.004 + (id - 0.5) * 0.003 * (1.0 - crack));
}
`;
const MATERIALS = COMMON + LAYERS + RAVEL + /* glsl */`
M mat(vec2 uv) { // the material at uv (0..1 over the tile)
  G = floor(uTile / max(0.004, 2.0 * uPx)); g1 = vn(uv * G, vec2(G), 1.0); cloud = fbm(uv, vec2(3.0), 5, 2.0); aa = max(0.0015, 1.5 * uPx);
  if (uKind == 14) return grain(uv);
  if (uKind == 15) return blades(uv);
  if (uKind == 16) return bark(uv);
  if (uKind == 17) return wood(uv);
  if (uKind == 18) return ravel(uv);
  if (uKind <= 2) return brick(uv);
  if (uKind == 3) return panel(uv);
  if (uKind == 4) return granite(uv);
  if (uKind == 5) return poured(uv);
  if (uKind == 6) return felt(uv);
  if (uKind == 7) return stucco(uv);
  if (uKind == 8) return siding(uv);
  if (uKind == 9) return sheet(uv);
  if (uKind == 10) return slate(uv);
  if (uKind == 11) return grass(uv);
  if (uKind == 12) return paint(uv);
  return fabric(uv);
}
`;
const ALBEDO = /* glsl */`if (uOut == 0) { o = vec4(pow(max(m.a, 0.0), vec3(1.0 / 2.2)) * uNorm, m.o); return; }`;
const OUTPUT = /* glsl */`o = uOut == 1 ? vec4(n, m.r, 1.0) : uOut == 3 ? vec4(n, clamp(0.5 + m.h / ${RELIEF_SPAN.toFixed(3)}, 0.0, 1.0), clamp(m.a.r, 0.0, 1.0)) : vec4(n, dot(m.a, vec3(0.2126, 0.7152, 0.0722)) * m.o, clamp(m.r, 0.0, 1.0));`;
const FRAG = MATERIALS + /* glsl */`
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  M m = mat(uv);
  ${ALBEDO}
  vec2 e = vec2(0.75 / uRes, 0.0);
  vec2 n = normalize(vec3(mat(uv - e.xy).h - mat(uv + e.xy).h, mat(uv - e.yx).h - mat(uv + e.yx).h, 1.5 * uPx)).xy * 0.5 + 0.5;
  ${OUTPUT}
}`;

// During a background load put the same five samples in a loop. The driver
// can compile one copy of the material code instead of inlining it five
// times. Albedo and tint still need just the centre.
const LAYER_FRAG = MATERIALS + /* glsl */`
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, e = vec2(0.75 / uRes, 0.0);
  vec2 taps[5] = vec2[5](vec2(0.0), -e.xy, e.xy, -e.yx, e.yx);
  float h[5]; M centre;
  for (int i = 0; i < 5; i++) {
    M m = mat(uv + taps[i]);
    if (i == 0) {
      centre = m;
      ${ALBEDO}
    }
    h[i] = m.h;
  }
  M m = centre;
  vec2 n = normalize(vec3(h[1] - h[2], h[3] - h[4], 1.5 * uPx)).xy * 0.5 + 0.5;
  ${OUTPUT}
}`;

// With the road alone, omit the other materials entirely.
const ROAD_FRAG = COMMON + RAVEL + /* glsl */`
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, e = vec2(0.75 / uRes, 0.0);
  vec2 taps[5] = vec2[5](vec2(0.0), -e.xy, e.xy, -e.yx, e.yx);
  aa = max(0.0015, 1.5 * uPx);
  float h[5], hole = 0.0;
  for (int i = 0; i < 5; i++) {
    M m = ravel(uv + taps[i]);
    h[i] = m.h;
    if (i == 0) hole = m.a.r;
  }
  vec2 n = normalize(vec3(h[1] - h[2], h[3] - h[4], 1.5 * uPx)).xy * 0.5 + 0.5;
  o = vec4(n, clamp(0.5 + h[0] / ${RELIEF_SPAN.toFixed(3)}, 0.0, 1.0), clamp(hole, 0.0, 1.0));
}`;

const kits = new WeakMap();
function kit(renderer, { roadOnly = false, background = false } = {}) {
  const general = background ? LAYER_FRAG : FRAG;
  let k = kits.get(renderer);
  if (k) {
    // Reuse a general program if one is already in use. A later request
    // for another layer upgrades a road-only kit once.
    if (!roadOnly && k.roadOnly) {
      k.roadOnly = false;
      k.mat.fragmentShader = general;
      k.mat.needsUpdate = true;
    }
    return k;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: roadOnly ? ROAD_FRAG : general, depthTest: false, depthWrite: false,
    uniforms: { uTile: { value: 1 }, uPx: { value: 1 }, uSeed: { value: 0 }, uRes: { value: 1 }, uKind: { value: 0 }, uOut: { value: 0 }, uNorm: { value: new THREE.Vector3(1, 1, 1) } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  k = { scene, camera: new THREE.Camera(), mat, roadOnly, u: mat.uniforms, targets: new Map() };
  kits.set(renderer, k);
  return k;
}

const layerKind = set => KINDS[set.role] ?? KINDS[set.proc] ?? KINDS.concrete;
const P = 128; // measure the neutral tint at this resolution
function tint(u, px) {
  const m = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) { m[0] += px[i]; m[1] += px[i + 1]; m[2] += px[i + 2]; }
  u.uNorm.value.set(...m.map((v) => 200 / Math.max(8, v / (P * P))));
}

/**
 * Draw one array layer on the GPU and read it into A (sRGB albedo + AO) and N (normal xy + roughness) at byte offset o.
 * @param {THREE.WebGLRenderer} renderer
 * @param {{ role?: string, proc?: string, size?: number, tint?: boolean }} set
 * @param {number} S  the layer's edge in texels
 * @param {number} seed
 * @param {Uint8Array} A
 * @param {Uint8Array} N
 * @param {number} o
 */
export function synthLayer(renderer, set, S, seed, A, N, o) {
  synthDraw(renderer, set.size || 2, S, seed, layerKind(set), (draw, u) => {
    if (set.tint) { // the photo sets' neutral mean: sRGB 200 in every channel
      const px = new Uint8Array(P * P * 4);
      draw(P, 0, px);
      tint(u, px);
    }
    draw(S, 0, A.subarray(o, o + S * S * 4));
    draw(S, 1, N.subarray(o, o + S * S * 4));
  });
}

// Release the target during each wait. Another pass (e.g. the road)
// may reuse it and change the uniforms while the tint is being read.
export async function synthLayerLater(renderer, set, S, seed, A, N, o) {
  const pass = fn => synthDraw(renderer, set.size || 2, S, seed, layerKind(set), fn, { background: true });
  const px = set.tint && new Uint8Array(P * P * 4);
  if (px) await pass(draw => draw(P, 0, px, true));
  await pass((draw, u) => {
    if (px) tint(u, px);
    return Promise.all([draw(S, 0, A.subarray(o, o + S * S * 4), true), draw(S, 1, N.subarray(o, o + S * S * 4), true)]);
  });
}

/**
 * The micro detail's layers (MicroDetail.js), drawn on the GPU: one RGBA8 array of S x S texels a layer, texel =
 * (tangent normal xy, albedo factor / 2, 0.5 + half the second value), the factor and the second value (roughness, a
 * lawn's dry blades) around the layer's (local) mean, so the detail darkens and lightens without shifting a surface's tone.
 * @param {THREE.WebGLRenderer} renderer
 * @param {number} S
 * @param {{ kind: 'grain'|'blades'|'bark'|'wood', size: number }[]} layers  size: metres a tile
 * @returns {Uint8Array}
 */
export function synthMicro(renderer, S, layers) {
  const n = S * S * 4, D = new Uint8Array(n * layers.length);
  layers.forEach((L, l) => synthDraw(renderer, L.size, S, 300 + l, KINDS[L.kind], (draw) => draw(S, 2, D.subarray(l * n, (l + 1) * n))));
  return levelMicro(D, S);
}

/** synthMicro without the wait for the GPU (render/readLater.js): the same texels, later. @returns {Promise<Uint8Array>} */
export async function synthMicroLater(renderer, S, layers) {
  const n = S * S * 4, D = new Uint8Array(n * layers.length), reads = [];
  layers.forEach((L, l) => synthDraw(renderer, L.size, S, 300 + l, KINDS[L.kind], (draw) => { reads.push(draw(S, 2, D.subarray(l * n, (l + 1) * n), true)); }));
  await Promise.all(reads);
  return levelMicro(D, S);
}

function levelMicro(D, S) {
  const n = S * S * 4;
  for (let l = 0; l < D.length / n; l++) {
    const d = D.subarray(l * n, (l + 1) * n);
    // the albedo around its local mean (a 16 x 16 grid of means, interpolated): no darker clump left to show the repeat
    const G = 16, c = S / G, mean = new Float32Array(G * G);
    let a = 0;
    for (let i = 0; i < n / 4; i++) { mean[Math.floor(i / S / c) * G + Math.floor((i % S) / c)] += d[i * 4 + 2] / (c * c); a += d[i * 4 + 3] / (S * S); }
    const at = (x, y) => Math.max(1, mean[((y + G) % G) * G + (x + G) % G]);
    for (let i = 0; i < n / 4; i++) {
      const x = ((i % S) + 0.5) / c - 0.5, y = (Math.floor(i / S) + 0.5) / c - 0.5, X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
      const b = (at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - v) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * v;
      d[i * 4 + 2] = Math.min(255, Math.round(d[i * 4 + 2] * 127.5 / b));
      d[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(127.5 + (d[i * 4 + 3] - a) / 2)));
    }
  }
  return D;
}

/**
 * The road's relief layer (world/RoadRelief.js), drawn on the GPU: S x S RGBA8 texels over `tile` m, texel = (tangent
 * normal xy, 0.5 + height / RELIEF_SPAN, the pothole field).
 * @param {THREE.WebGLRenderer} renderer
 * @param {number} S
 * @param {number} tile
 * @returns {Uint8Array}
 */
export function synthRelief(renderer, S, tile) {
  const D = new Uint8Array(S * S * 4);
  synthDraw(renderer, tile, S, 500, KINDS.ravel, (draw) => draw(S, 3, D));
  return D;
}

/** The road texture without blocking on a readback. @returns {Promise<Uint8Array>} */
export function synthReliefLater(renderer, S, tile) {
  const D = new Uint8Array(S * S * 4);
  return synthDraw(renderer, tile, S, 500, KINDS.ravel, (draw) => draw(S, 3, D, true), { roadOnly: true });
}

/** Bind the synthesiser for one layer (tile metres, S texels, seed, kind) and run fn(draw, uniforms) on it. */
function synthDraw(renderer, tile, S, seed, kind, fn, options) {
  const k = kit(renderer, options), u = k.u;
  const target = (n) => {
    if (!k.targets.has(n)) k.targets.set(n, new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.NoColorSpace }));
    return k.targets.get(n);
  };
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.autoClear;
  renderer.autoClear = false;
  const draw = (n, out, into, later = false) => {
    u.uRes.value = n; u.uOut.value = out;
    renderer.setRenderTarget(target(n));
    renderer.render(k.scene, k.camera);
    if (later) { const gl = renderer.getContext(); return readLater(gl, n, n, gl.RGBA, gl.UNSIGNED_BYTE, into); }
    renderer.readRenderTargetPixels(target(n), 0, 0, n, n, into);
  };
  u.uTile.value = tile; u.uPx.value = tile / S; u.uSeed.value = seed; u.uNorm.value.set(1, 1, 1); u.uKind.value = kind;
  try { return fn(draw, u); }
  finally { renderer.setRenderTarget(prevTarget); renderer.autoClear = prevClear; }
}

/** Free the synthesiser's render targets (after the arrays are built). */
export function disposeSynth(renderer) {
  const k = kits.get(renderer);
  if (!k) return;
  for (const t of k.targets.values()) t.dispose();
  k.targets.clear();
}
